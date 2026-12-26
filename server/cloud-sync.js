'use strict';
/**
 * Cloud copy of the server's saved data (Supabase Storage).
 *
 * The server keeps saving its data as files under STORAGE_DIR (data/ and uploads/), exactly as before.
 * Render's free plan wipes that disk on every deploy, restart and sleep, so this module keeps a copy
 * of those files in a private Supabase Storage bucket:
 *   - before the server starts, the data files (data/*.json, keys) are downloaded from the bucket;
 *   - shortly after every change, changed files are uploaded and deleted files are removed;
 *   - uploaded images, admission documents and resumes are downloaded only when someone opens them,
 *     so a restart does not pull every file again (Supabase's free plan limits downloads).
 *
 * Without SUPABASE_URL and SUPABASE_SECRET_KEY nothing here runs and the server works as before.
 */
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const ROOTS = ['data', 'uploads'];
// Fetched only when opened; everything else under data/ is restored before the server starts
const LAZY_PREFIXES = ['uploads/', 'data/admission-docs/', 'data/career-resumes/'];
const MIME = {
  '.json': 'application/json',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

const isLazy = (rel) => LAZY_PREFIXES.some((p) => rel.startsWith(p));
const remoteKeyFor = (rel) => (isLazy(rel) ? rel : `${rel}.gz`);
function relFromRemoteKey(key) {
  if (!isLazy(key) && key.endsWith('.gz')) return key.slice(0, -3);
  return key;
}
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
// Half-written temp files and set-aside corrupt copies are never copied
const skipName = (name) => name.endsWith('.tmp') || name.includes('.corrupt-');

async function writeAtomic(full, buf) {
  await fsp.mkdir(path.dirname(full), { recursive: true });
  const tmp = `${full}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  await fsp.writeFile(tmp, buf);
  await fsp.rename(tmp, full);
}

async function mapLimit(items, limit, fn) {
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const item = items[i++];
      await fn(item);
    }
  });
  await Promise.all(workers);
}

function createCloudSync({
  storageDir,
  adapter,
  log = console,
  debounceMs = 1000,
  intervalMs = 30000,
  catchUpMs = 3 * 60 * 1000,
  catchUpEveryMs = 15000,
}) {
  const root = path.resolve(storageDir);
  const remoteIndex = new Map(); // rel -> { key, size, updated }
  const localState = new Map(); // rel -> { mtimeMs, size, sha }
  const downloads = new Map(); // rel -> Promise<boolean>
  let ready = false;
  let chain = Promise.resolve(); // uploads and deletions run one at a time, in order
  let reconcileQueued = null;
  let timer = null;
  let interval = null;
  let lastError = '';
  let lastSyncAt = null;
  let catchUpTimer = null;

  function toRel(full) {
    const rel = path.relative(root, path.resolve(full)).split(path.sep).join('/');
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
    if (!ROOTS.some((r) => rel === r || rel.startsWith(`${r}/`))) return null;
    return rel;
  }
  const toFull = (rel) => path.join(root, ...rel.split('/'));

  function enqueue(task) {
    const run = chain.then(task, task);
    chain = run.catch(() => {});
    return run;
  }

  async function record(rel, buf) {
    const st = await fsp.stat(toFull(rel));
    localState.set(rel, { mtimeMs: st.mtimeMs, size: st.size, sha: sha256(buf) });
  }

  /** Download the bucket's data files before the server starts. Throws if anything fails. */
  async function restore() {
    await adapter.ensureBucket();
    const objects = await adapter.listAll();
    remoteIndex.clear();
    for (const o of objects) {
      const rel = relFromRemoteKey(o.key);
      if (!ROOTS.some((r) => rel.startsWith(`${r}/`))) continue;
      remoteIndex.set(rel, { key: o.key, size: o.size || 0, updated: o.updated || null });
    }
    const eager = [...remoteIndex.keys()].filter((rel) => !isLazy(rel));
    await mapLimit(eager, 4, async (rel) => {
      const { key } = remoteIndex.get(rel);
      let buf = await adapter.download(key);
      if (key.endsWith('.gz')) buf = zlib.gunzipSync(buf);
      await writeAtomic(toFull(rel), buf);
      await record(rel, buf);
    });
    ready = true;
    log.log(
      remoteIndex.size
        ? `[cloud] Restored ${eager.length} data files from Supabase (${remoteIndex.size - eager.length} uploaded files fetched when opened).`
        : '[cloud] Supabase bucket is empty: the current data will be copied to it.'
    );
    return { files: remoteIndex.size, restored: eager.length };
  }

  async function walk(dirRel, out) {
    let entries;
    try {
      entries = await fsp.readdir(toFull(dirRel), { withFileTypes: true });
    } catch (err) {
      if (err.code === 'ENOENT') return false;
      throw err;
    }
    for (const e of entries) {
      const rel = `${dirRel}/${e.name}`;
      if (e.isDirectory()) await walk(rel, out);
      else if (e.isFile() && !skipName(e.name)) out.set(rel, await fsp.stat(toFull(rel)));
    }
    return true;
  }

  async function upload(rel, buf) {
    const key = remoteKeyFor(rel);
    const body = isLazy(rel) ? buf : zlib.gzipSync(buf);
    const type = isLazy(rel) ? MIME[path.extname(rel).toLowerCase()] || 'application/octet-stream' : 'application/gzip';
    await adapter.upload(key, body, type);
    // The bucket's new timestamp is not known until the next listing
    remoteIndex.set(rel, { key, size: body.length, updated: null });
  }

  const sameStat = (rel, st) => {
    const known = localState.get(rel);
    return !!known && !!st && known.mtimeMs === st.mtimeMs && known.size === st.size;
  };
  const statOrNull = (rel) => {
    try {
      return fs.statSync(toFull(rel));
    } catch {
      return null;
    }
  };

  /**
   * During a deploy Render keeps the previous server running for a short while after this one has
   * restored the data, and copies anything saved there to the bucket when it stops. For the first
   * minutes after starting, take those newer copies, so changes made on the previous server in that
   * window are not lost when this server next saves the same file.
   * A file this server has already changed is kept as it is (its own change wins).
   */
  async function pullRemoteChanges() {
    const objects = await adapter.listAll();
    let taken = 0;
    for (const o of objects) {
      const rel = relFromRemoteKey(o.key);
      if (!ROOTS.some((r) => rel.startsWith(`${r}/`))) continue;
      const known = remoteIndex.get(rel);
      if (known && known.updated && o.updated && known.updated === o.updated) continue;
      if (isLazy(rel)) {
        remoteIndex.set(rel, { key: o.key, size: o.size || 0, updated: o.updated || null });
        continue;
      }
      const before = statOrNull(rel);
      if (before && !sameStat(rel, before)) continue; // changed here since the last copy: keep ours
      let buf = await adapter.download(o.key);
      if (o.key.endsWith('.gz')) buf = zlib.gunzipSync(buf);
      const sha = sha256(buf);
      const mine = localState.get(rel);
      if (!(mine && mine.sha === sha)) {
        const full = toFull(rel);
        await fsp.mkdir(path.dirname(full), { recursive: true });
        const tmp = `${full}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
        await fsp.writeFile(tmp, buf);
        // Check and replace in one step, so a save made by the server meanwhile is never overwritten
        const now = statOrNull(rel);
        if ((before && !sameStat(rel, now)) || (!before && now)) {
          await fsp.rm(tmp, { force: true });
          continue;
        }
        fs.renameSync(tmp, full);
        const st = fs.statSync(full);
        localState.set(rel, { mtimeMs: st.mtimeMs, size: st.size, sha });
        taken++;
        log.log(`[cloud] Took the newer copy of ${rel} saved by the previous server.`);
      }
      remoteIndex.set(rel, { key: o.key, size: o.size || 0, updated: o.updated || null });
    }
    return taken;
  }

  async function reconcileOnce() {
    const seen = new Map();
    const missingRoots = new Set();
    for (const r of ROOTS) {
      if (!(await walk(r, seen))) missingRoots.add(r);
    }
    let failures = 0;
    for (const [rel, st] of seen) {
      const known = localState.get(rel);
      if (known && known.mtimeMs === st.mtimeMs && known.size === st.size) continue;
      let buf;
      try {
        buf = await fsp.readFile(toFull(rel));
      } catch (err) {
        if (err.code === 'ENOENT') continue; // removed while we looked
        throw err;
      }
      const sha = sha256(buf);
      if (known && known.sha === sha && remoteIndex.has(rel)) {
        localState.set(rel, { mtimeMs: st.mtimeMs, size: st.size, sha });
        continue;
      }
      try {
        await upload(rel, buf);
        localState.set(rel, { mtimeMs: st.mtimeMs, size: st.size, sha });
      } catch (err) {
        failures++;
        lastError = `upload ${rel}: ${err.message}`;
        log.warn(`[cloud] Could not copy ${rel} to Supabase (will retry): ${err.message}`);
      }
    }
    // Files that were here and are now gone were deleted by the server: remove the cloud copy
    const gone = [...localState.keys()].filter(
      (rel) => !seen.has(rel) && !missingRoots.has(rel.split('/')[0])
    );
    const goneData = gone.filter((rel) => !isLazy(rel));
    if (goneData.length > 5) {
      // The server never deletes many data files at once: refuse rather than wipe the cloud copy
      failures++;
      lastError = `refused to delete ${goneData.length} data files`;
      log.error(`[cloud] ${goneData.length} data files disappeared at once; not deleting their cloud copies.`);
      for (const rel of goneData) localState.delete(rel);
      gone.splice(0, gone.length, ...gone.filter((rel) => isLazy(rel)));
    }
    if (gone.length) {
      try {
        await adapter.remove(gone.map(remoteKeyFor));
        for (const rel of gone) {
          localState.delete(rel);
          remoteIndex.delete(rel);
        }
      } catch (err) {
        failures++;
        lastError = `delete: ${err.message}`;
        log.warn(`[cloud] Could not remove deleted files from Supabase (will retry): ${err.message}`);
      }
    }
    if (!failures) {
      lastError = '';
      lastSyncAt = new Date().toISOString();
    }
    return failures;
  }

  /** Copy every change since the last run. Calls made while one runs share the next run. */
  function reconcile() {
    if (!ready) return Promise.resolve(0);
    if (reconcileQueued) return reconcileQueued;
    reconcileQueued = enqueue(async () => {
      reconcileQueued = null;
      return reconcileOnce();
    });
    return reconcileQueued;
  }

  function schedule() {
    if (!ready) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      reconcile().catch((err) => log.warn('[cloud] Sync failed:', err.message));
    }, debounceMs);
    if (timer.unref) timer.unref();
  }

  /** Make sure a lazily kept file is on disk, downloading it if needed. Never throws. */
  async function ensureLocal(full) {
    const rel = toRel(full);
    if (!rel) return false;
    if (fs.existsSync(toFull(rel))) return true;
    if (!ready || !remoteIndex.has(rel)) return false;
    if (downloads.has(rel)) return downloads.get(rel);
    const p = (async () => {
      try {
        let buf = await adapter.download(remoteIndex.get(rel).key);
        if (remoteIndex.get(rel).key.endsWith('.gz')) buf = zlib.gunzipSync(buf);
        await writeAtomic(toFull(rel), buf);
        await record(rel, buf);
        return true;
      } catch (err) {
        log.warn(`[cloud] Could not fetch ${rel} from Supabase: ${err.message}`);
        return false;
      } finally {
        downloads.delete(rel);
      }
    })();
    downloads.set(rel, p);
    return p;
  }

  /** Download every file kept only in Supabase (used by the full backup). Throws if one fails. */
  async function ensureAllLocal() {
    if (!ready) return;
    const missing = [...remoteIndex.keys()].filter((rel) => !fs.existsSync(toFull(rel)));
    let failed = 0;
    await mapLimit(missing, 4, async (rel) => {
      if (!(await ensureLocal(toFull(rel)))) failed++;
    });
    if (failed) throw new Error(`${failed} file(s) could not be fetched from Supabase.`);
  }

  /**
   * Remove a file or folder's cloud copy. Used where the server deletes files that may never have
   * been downloaded since the last restart (old applications' documents, replaced images).
   */
  function forget(full) {
    const rel = toRel(full);
    if (!rel || !ready) return Promise.resolve();
    return enqueue(async () => {
      const rels = [...new Set([...remoteIndex.keys(), ...localState.keys()])].filter(
        (k) => k === rel || k.startsWith(`${rel}/`)
      );
      if (!rels.length) return;
      try {
        await adapter.remove(rels.map(remoteKeyFor));
        for (const k of rels) {
          remoteIndex.delete(k);
          localState.delete(k);
        }
      } catch (err) {
        lastError = `delete: ${err.message}`;
        log.warn(`[cloud] Could not remove ${rel} from Supabase: ${err.message}`);
      }
    });
  }

  function start() {
    if (interval) return;
    interval = setInterval(() => {
      reconcile().catch((err) => log.warn('[cloud] Sync failed:', err.message));
    }, intervalMs);
    if (interval.unref) interval.unref();
    schedule();
    if (catchUpMs > 0) {
      const until = Date.now() + catchUpMs;
      catchUpTimer = setInterval(() => {
        if (Date.now() >= until) {
          clearInterval(catchUpTimer);
          catchUpTimer = null;
          return;
        }
        enqueue(pullRemoteChanges).catch((err) => log.warn('[cloud] Could not check for newer copies:', err.message));
      }, catchUpEveryMs);
      if (catchUpTimer.unref) catchUpTimer.unref();
    }
  }

  async function flush() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    await reconcile();
    await chain;
  }

  function stop() {
    if (interval) clearInterval(interval);
    interval = null;
    if (catchUpTimer) clearInterval(catchUpTimer);
    catchUpTimer = null;
    if (timer) clearTimeout(timer);
    timer = null;
  }

  /** Express middleware: after any request that may have changed data, copy the changes soon. */
  function middleware() {
    return (req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
        res.on('finish', schedule);
      }
      next();
    };
  }

  return {
    enabled: true,
    restore,
    reconcile,
    pullRemoteChanges,
    schedule,
    ensureLocal,
    ensureAllLocal,
    forget,
    start,
    stop,
    flush,
    middleware,
    status: () => ({ enabled: true, ready, files: remoteIndex.size, lastSyncAt, lastError }),
  };
}

/** Stand-in used when Supabase is not configured: the server behaves exactly as before. */
const disabled = {
  enabled: false,
  ensureLocal: async (full) => fs.existsSync(full),
  forget: () => Promise.resolve(),
  schedule: () => {},
  middleware: () => (_req, _res, next) => next(),
  status: () => ({ enabled: false }),
};
let active = disabled;
const getCloudSync = () => active;
const setCloudSync = (instance) => {
  active = instance || disabled;
};

/** Supabase Storage, private bucket, signed in with the project's secret (service) key. */
function createSupabaseAdapter({ url, key, bucket }) {
  const { createClient } = require('@supabase/supabase-js');
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const files = () => client.storage.from(bucket);
  const fail = (what, error) => {
    throw new Error(`${what}: ${error.message || error.error || error}`);
  };
  return {
    async ensureBucket() {
      const { data, error } = await client.storage.getBucket(bucket);
      if (data) {
        if (data.public) throw new Error(`Supabase bucket "${bucket}" is public; it must be private.`);
        return;
      }
      const created = await client.storage.createBucket(bucket, { public: false });
      if (created.error && !/exist/i.test(created.error.message || '')) {
        fail(`Supabase bucket "${bucket}" could not be read or created (${error ? error.message : ''})`, created.error);
      }
    },
    async listAll() {
      const out = [];
      const walkDir = async (prefix) => {
        for (let offset = 0; ; offset += 1000) {
          const { data, error } = await files().list(prefix, {
            limit: 1000,
            offset,
            sortBy: { column: 'name', order: 'asc' },
          });
          if (error) fail('list', error);
          for (const item of data || []) {
            if (item.name === '.emptyFolderPlaceholder') continue;
            const k = prefix ? `${prefix}/${item.name}` : item.name;
            if (item.id === null || item.id === undefined) await walkDir(k);
            else
              out.push({
                key: k,
                size: (item.metadata && item.metadata.size) || 0,
                updated: item.updated_at || (item.metadata && item.metadata.lastModified) || null,
              });
          }
          if (!data || data.length < 1000) break;
        }
      };
      await walkDir('');
      return out;
    },
    async download(k) {
      const { data, error } = await files().download(k);
      if (error) fail(`download ${k}`, error);
      return Buffer.from(await data.arrayBuffer());
    },
    async upload(k, body, contentType) {
      const { error } = await files().upload(k, body, { upsert: true, contentType, cacheControl: '0' });
      if (error) fail(`upload ${k}`, error);
    },
    async remove(keys) {
      for (let i = 0; i < keys.length; i += 100) {
        const { error } = await files().remove(keys.slice(i, i + 100));
        if (error) fail('remove', error);
      }
    },
  };
}

/** A folder standing in for the bucket (tests and local trials). */
function createFolderAdapter(dir) {
  const full = (k) => path.join(dir, ...k.split('/'));
  return {
    async ensureBucket() {
      await fsp.mkdir(dir, { recursive: true });
    },
    async listAll() {
      const out = [];
      const walkDir = async (prefix) => {
        const entries = await fsp.readdir(prefix ? full(prefix) : dir, { withFileTypes: true });
        for (const e of entries) {
          const k = prefix ? `${prefix}/${e.name}` : e.name;
          if (e.isDirectory()) await walkDir(k);
          else {
            const st = await fsp.stat(full(k));
            out.push({ key: k, size: st.size, updated: String(st.mtimeMs) });
          }
        }
      };
      await walkDir('');
      return out;
    },
    download: (k) => fsp.readFile(full(k)),
    async upload(k, body) {
      await fsp.mkdir(path.dirname(full(k)), { recursive: true });
      await fsp.writeFile(full(k), body);
    },
    async remove(keys) {
      for (const k of keys) await fsp.rm(full(k), { force: true });
    },
  };
}

module.exports = {
  createCloudSync,
  createSupabaseAdapter,
  createFolderAdapter,
  getCloudSync,
  setCloudSync,
  isLazy,
};
