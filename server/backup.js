'use strict';
/**
 * Full backup for the Super Admin: one .zip with everything the server saves (data/ and uploads/),
 * including uploaded files that are kept only in Supabase since the last restart.
 * Written with Node's zlib only (standard ZIP, opens on Windows, macOS and phones).
 */
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const zlib = require('zlib');
const os = require('os');
const crypto = require('crypto');

const ROOTS = ['data', 'uploads'];
const skipName = (name) => name.endsWith('.tmp') || name.includes('.corrupt-');

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const deflateRaw = require('util').promisify(zlib.deflateRaw);

function crc32(buf) {
  if (typeof zlib.crc32 === 'function') return zlib.crc32(buf) >>> 0; // Node 22.2+, native
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function dosDateTime(d) {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time, date };
}

async function listFiles(storageDir) {
  const out = [];
  const walk = async (rel) => {
    let entries;
    try {
      entries = await fsp.readdir(path.join(storageDir, rel), { withFileTypes: true });
    } catch (err) {
      if (err.code === 'ENOENT') return;
      throw err;
    }
    for (const e of entries) {
      const child = `${rel}/${e.name}`;
      if (e.isDirectory()) await walk(child);
      else if (e.isFile() && !skipName(e.name)) out.push(child);
    }
  };
  for (const r of ROOTS) await walk(r);
  return out.sort();
}

const README = (when, count) => `Christ Mission School website backup
Made: ${when}
Files: ${count}

data/     Saved website data: admissions, payments, job applications, messages,
          staff accounts, settings, news and pages (JSON files), plus private
          admission documents and resumes, and the server's own keys.
uploads/  Images and videos uploaded through the admin panel.

KEEP THIS FILE PRIVATE. It contains parents' and staff members' personal
details, password hashes and the keys that protect saved payment settings.

To restore: put the data/ and uploads/ folders back into the server's storage
folder (STORAGE_DIR), or upload them to the Supabase bucket "cms-storage"
(data files there are stored gzip-compressed with a .gz ending), then restart
the server.
`;

/**
 * Builds the zip in a temp file and returns { file, name, count, bytes }. The caller deletes the file.
 * Each file is read one at a time, so memory use stays at the size of the largest file.
 */
async function createBackupZip({ storageDir, cloudSync, now = new Date() }) {
  if (cloudSync && cloudSync.enabled && cloudSync.ensureAllLocal) await cloudSync.ensureAllLocal();
  const files = await listFiles(storageDir);
  const stamp = now.toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
  const name = `cms-backup-${stamp}.zip`;
  const file = path.join(os.tmpdir(), `cms-backup-${crypto.randomBytes(6).toString('hex')}.zip`);
  const fd = await fsp.open(file, 'w', 0o600);
  const central = [];
  let offset = 0;
  const write = async (buf) => {
    await fd.write(buf);
    offset += buf.length;
  };
  try {
    const entries = [{ name: 'README.txt', data: Buffer.from(README(now.toISOString(), files.length)), mtime: now }];
    const addEntry = async (entryName, data, mtime) => {
      const nameBuf = Buffer.from(entryName, 'utf8');
      const crc = crc32(data);
      let method = 8;
      // Compressed on zlib's worker threads, so the website keeps answering while a backup is made
      let body = await deflateRaw(data, { level: 6 });
      if (body.length >= data.length) {
        method = 0; // already compressed (images, videos, PDFs): store as is
        body = data;
      }
      if (offset + body.length > 0xfffffff0 || central.length >= 0xfff0) {
        throw new Error('The backup is too large for a single zip file.');
      }
      const { time, date } = dosDateTime(mtime);
      const local = Buffer.alloc(30);
      local.writeUInt32LE(0x04034b50, 0);
      local.writeUInt16LE(20, 4);
      local.writeUInt16LE(0x0800, 6); // file names are UTF-8
      local.writeUInt16LE(method, 8);
      local.writeUInt16LE(time, 10);
      local.writeUInt16LE(date, 12);
      local.writeUInt32LE(crc, 14);
      local.writeUInt32LE(body.length, 18);
      local.writeUInt32LE(data.length, 22);
      local.writeUInt16LE(nameBuf.length, 26);
      local.writeUInt16LE(0, 28);
      const headerOffset = offset;
      await write(local);
      await write(nameBuf);
      await write(body);
      central.push({ nameBuf, crc, method, time, date, csize: body.length, usize: data.length, headerOffset });
    };
    for (const e of entries) await addEntry(e.name, e.data, e.mtime);
    let bytes = 0;
    for (const rel of files) {
      const full = path.join(storageDir, ...rel.split('/'));
      let data;
      let st;
      try {
        data = await fsp.readFile(full);
        st = await fsp.stat(full);
      } catch (err) {
        if (err.code === 'ENOENT') continue; // deleted while the backup ran
        throw err;
      }
      bytes += data.length;
      await addEntry(rel, data, st.mtime);
    }
    const cdStart = offset;
    for (const c of central) {
      const h = Buffer.alloc(46);
      h.writeUInt32LE(0x02014b50, 0);
      h.writeUInt16LE(20, 4);
      h.writeUInt16LE(20, 6);
      h.writeUInt16LE(0x0800, 8);
      h.writeUInt16LE(c.method, 10);
      h.writeUInt16LE(c.time, 12);
      h.writeUInt16LE(c.date, 14);
      h.writeUInt32LE(c.crc, 16);
      h.writeUInt32LE(c.csize, 20);
      h.writeUInt32LE(c.usize, 24);
      h.writeUInt16LE(c.nameBuf.length, 28);
      h.writeUInt32LE(c.headerOffset, 42);
      await write(h);
      await write(c.nameBuf);
    }
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(central.length, 8);
    end.writeUInt16LE(central.length, 10);
    end.writeUInt32LE(offset - cdStart, 12);
    end.writeUInt32LE(cdStart, 16);
    await write(end);
    await fd.close();
    return { file, name, count: files.length, bytes };
  } catch (err) {
    await fd.close().catch(() => {});
    await fsp.rm(file, { force: true });
    throw err;
  }
}

module.exports = { createBackupZip, crc32 };
