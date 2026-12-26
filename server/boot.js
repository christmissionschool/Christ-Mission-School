'use strict';
/**
 * Production entry point (npm start). When Supabase is configured, the saved data is downloaded from
 * Supabase first and the server starts only after that worked, so a failed download can never start
 * the site with empty data (which would then overwrite the good cloud copy).
 */
require('dotenv').config({ quiet: true });
const path = require('path');
const { createCloudSync, createSupabaseAdapter, setCloudSync } = require('./cloud-sync');

const STORAGE_DIR = process.env.STORAGE_DIR || path.join(__dirname, '..');
const url = String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const key = String(process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const bucket = String(process.env.SUPABASE_BUCKET || 'cms-storage').trim();
const isProd = String(process.env.NODE_ENV || '').toLowerCase() === 'production';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  if (!url || !key) {
    if (isProd) {
      console.warn(
        '[cloud] SUPABASE_URL / SUPABASE_SECRET_KEY are not set: data is saved only on this server\'s disk and is lost on every deploy or restart.'
      );
    }
    require('../server.js');
    return;
  }

  if (key.startsWith('sb_publishable_')) {
    console.error('[cloud] SUPABASE_SECRET_KEY holds the publishable key. Use the project\'s secret key (sb_secret_...).');
    process.exit(1);
  }
  if (!key.startsWith('sb_secret_') && !key.startsWith('eyJ')) {
    console.warn(
      '[cloud] SUPABASE_SECRET_KEY does not look like a Supabase secret key (expected sb_secret_... or a service_role key starting eyJ).'
    );
  }

  const sync = createCloudSync({ storageDir: STORAGE_DIR, adapter: createSupabaseAdapter({ url, key, bucket }) });
  const attempts = 5;
  for (let i = 1; ; i++) {
    try {
      await sync.restore();
      break;
    } catch (err) {
      console.error(`[cloud] Could not load the saved data from Supabase (attempt ${i}/${attempts}): ${err.message}`);
      if (i >= attempts) {
        console.error('[cloud] Not starting, so that empty data never replaces the copy in Supabase.');
        process.exit(1);
      }
      await sleep(2000 * i);
    }
  }

  setCloudSync(sync);
  require('../server.js');
  sync.start();

  // Render stops the server with SIGTERM on deploys and sleep: copy the last changes first
  let stopping = false;
  const shutdown = async (signal) => {
    if (stopping) return;
    stopping = true;
    console.log(`[cloud] ${signal}: copying the last changes to Supabase before stopping...`);
    sync.stop();
    await Promise.race([sync.flush().catch((e) => console.error('[cloud] Final copy failed:', e.message)), sleep(20000)]);
    process.exit(0);
  };
  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  console.error('[cloud] Startup failed:', err && err.stack ? err.stack : err);
  process.exit(1);
});
