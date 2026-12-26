'use strict';
/**
 * Dynamic Payment Gateway Engine & Adapter Factory — Christ Mission School ERP
 *
 * Architecture:
 *  - Persists PaymentGatewayConfig records in data/payment-gateways.json
 *  - Maintains separate AES-256-GCM encrypted credential & webhook secret vaults for Test and Live modes
 *  - Uses a short-term in-memory cache (30s TTL) invalidated immediately on any update
 *  - Never exposes raw decrypted secrets in admin GET views, error logs, or audit logs
 *  - Routes transactions via Dynamic Adapter Factory with optional automatic Fallback Gateway
 *  - Tracks 24-hour per-gateway health, last transaction, last webhook, event checklist, and error logs
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const https = require('https');

const CONFIG_FILE = 'payment-gateways.json';
const HEALTH_FILE = 'gateway-transactions.json';
const LOCAL_KEY_FILE = '.payment-master-key';
const CACHE_TTL_MS = 30 * 1000;

const SUPPORTED_CURRENCIES = ['INR', 'USD', 'EUR', 'GBP'];

/* ============================================================================
 * BUILT-IN GATEWAY CATALOG & FIELD DEFINITIONS
 * ========================================================================== */

const GATEWAY_CATALOG = {
  razorpay: {
    id: 'gw-razorpay',
    providerName: 'razorpay',
    displayName: 'Razorpay',
    tagline: 'UPI, Cards, NetBanking & Wallets for Indian schools',
    brandColor: '#072654',
    accentColor: '#3395FF',
    supportsAutoApi: true,
    apiHost: 'api.razorpay.com',
    webhookSignatureHeader: 'x-razorpay-signature',
    webhookEvents: [
      { key: 'payment.captured', label: 'Payment Captured', required: true },
      { key: 'payment.failed', label: 'Payment Failed', required: true },
      { key: 'order.paid', label: 'Order Paid', required: false },
      { key: 'refund.processed', label: 'Refund Processed', required: false },
    ],
    webhookInstructions:
      'In Razorpay Dashboard → Account & Settings → Webhooks → Add New Webhook. Paste the URL above, enter your Webhook Secret, and subscribe to payment.captured, payment.failed, and order.paid.',
    fields: [
      {
        key: 'apiKey',
        label: 'Key ID',
        placeholder: 'rzp_test_xxxxxxxxxxxxxx',
        livePlaceholder: 'rzp_live_xxxxxxxxxxxxxx',
        secret: false,
        required: true,
        hint: 'Starts with rzp_test_ in Sandbox Mode or rzp_live_ in Live Mode.',
      },
      {
        key: 'apiSecret',
        label: 'Key Secret',
        placeholder: 'Enter Razorpay Key Secret',
        secret: true,
        required: true,
        hint: 'Generated alongside Key ID in Razorpay Settings → API Keys.',
      },
    ],
  },
  cashfree: {
    id: 'gw-cashfree',
    providerName: 'cashfree',
    displayName: 'Cashfree Payments',
    tagline: 'Instant settlements, UPI AutoPay & low MDR fee checkout',
    brandColor: '#2B1460',
    accentColor: '#6933D3',
    supportsAutoApi: true,
    apiHost: 'sandbox.cashfree.com',
    liveApiHost: 'api.cashfree.com',
    webhookSignatureHeader: 'x-webhook-signature',
    webhookEvents: [
      { key: 'PAYMENT_SUCCESS_WEBHOOK', label: 'Payment Success', required: true },
      { key: 'PAYMENT_FAILED_WEBHOOK', label: 'Payment Failed', required: true },
      { key: 'REFUND_STATUS_WEBHOOK', label: 'Refund Status', required: false },
    ],
    webhookInstructions:
      'In Cashfree Merchant Dashboard → Developers → Webhooks → Add Webhook Endpoint. Paste the URL above and copy the webhook signing secret here.',
    fields: [
      {
        key: 'apiKey',
        label: 'App ID / Client ID',
        placeholder: 'TEST10000000000000000000',
        livePlaceholder: 'PROD10000000000000000000',
        secret: false,
        required: true,
        hint: 'Found in Cashfree Developers → API Keys.',
      },
      {
        key: 'apiSecret',
        label: 'Client Secret Key',
        placeholder: 'cfsk_ma_test_xxxxxxxxxxxxxxxx',
        livePlaceholder: 'cfsk_ma_prod_xxxxxxxxxxxxxxxx',
        secret: true,
        required: true,
        hint: 'Never shared with browsers — AES-256 encrypted on the server.',
      },
    ],
  },
  phonepe: {
    id: 'gw-phonepe',
    providerName: 'phonepe',
    displayName: 'PhonePe Payment Gateway',
    tagline: 'Direct UPI Intent, QR & BharatPe-compatible checkout',
    brandColor: '#5F259F',
    accentColor: '#8B5CF6',
    supportsAutoApi: true,
    apiHost: 'api-preprod.phonepe.com',
    liveApiHost: 'api.phonepe.com',
    webhookSignatureHeader: 'x-verify',
    webhookEvents: [
      { key: 'PAYMENT_SUCCESS', label: 'Payment Success', required: true },
      { key: 'PAYMENT_ERROR', label: 'Payment Error / Failed', required: true },
      { key: 'PAYMENT_DECLINED', label: 'Payment Declined', required: false },
    ],
    webhookInstructions:
      'In PhonePe Business Dashboard → Developer Settings → Webhook Configuration. Add this callback URL and enter the Salt Key / Webhook Secret below.',
    fields: [
      {
        key: 'apiKey',
        label: 'Merchant ID',
        placeholder: 'PGTESTPAYUAT',
        livePlaceholder: 'CMSPURNEAONLINE',
        secret: false,
        required: true,
        hint: 'Merchant ID issued by PhonePe PG onboarding.',
      },
      {
        key: 'apiSecret',
        label: 'Salt Key',
        placeholder: 'Enter PhonePe Salt Key',
        secret: true,
        required: true,
        hint: 'Used to compute X-VERIFY SHA-256 request & callback signatures.',
      },
      {
        key: 'saltIndex',
        label: 'Salt Index',
        placeholder: '1',
        secret: false,
        required: true,
        hint: 'Usually 1 unless rotated by PhonePe.',
      },
    ],
  },
  payu: {
    id: 'gw-payu',
    providerName: 'payu',
    displayName: 'PayU India',
    tagline: 'Enterprise school fee collection via Cards, UPI & EMI',
    brandColor: '#0E4D2D',
    accentColor: '#1EB980',
    supportsAutoApi: true,
    apiHost: 'test.payu.in',
    liveApiHost: 'secure.payu.in',
    webhookSignatureHeader: 'x-payu-signature',
    webhookEvents: [
      { key: 'payment_success', label: 'Payment Successful', required: true },
      { key: 'payment_failed', label: 'Payment Failed', required: true },
      { key: 'refund_success', label: 'Refund Successful', required: false },
    ],
    webhookInstructions:
      'In PayU Merchant Dashboard → Settings → Webhooks → Payment Successful / Failed. Paste the callback URL above and configure the Webhook Secret.',
    fields: [
      {
        key: 'apiKey',
        label: 'Merchant Key',
        placeholder: 'Enter PayU Merchant Key',
        secret: false,
        required: true,
        hint: 'Available in PayU Dashboard → Account Settings → Key & Salt.',
      },
      {
        key: 'apiSecret',
        label: 'Merchant Salt (v1 / v2)',
        placeholder: 'Enter PayU Salt Key',
        secret: true,
        required: true,
        hint: 'Used for SHA-512 hash signing of checkout requests.',
      },
    ],
  },
  stripe: {
    id: 'gw-stripe',
    providerName: 'stripe',
    displayName: 'Stripe',
    tagline: 'Global cards, Apple Pay & NRI parent fee payments',
    brandColor: '#1A1F36',
    accentColor: '#635BFF',
    supportsAutoApi: true,
    apiHost: 'api.stripe.com',
    webhookSignatureHeader: 'stripe-signature',
    webhookEvents: [
      { key: 'checkout.session.completed', label: 'Checkout Session Completed', required: true },
      { key: 'payment_intent.succeeded', label: 'Payment Intent Succeeded', required: true },
      { key: 'payment_intent.payment_failed', label: 'Payment Intent Failed', required: true },
      { key: 'charge.refunded', label: 'Charge Refunded', required: false },
    ],
    webhookInstructions:
      'In Stripe Dashboard → Developers → Webhooks → Add endpoint. Paste the URL above, select checkout.session.completed & payment_intent.succeeded, then copy the whsec_ signing secret here.',
    fields: [
      {
        key: 'publishableKey',
        label: 'Publishable Key',
        placeholder: 'pk_test_xxxxxxxxxxxxxx',
        livePlaceholder: 'pk_live_xxxxxxxxxxxxxx',
        secret: false,
        required: true,
        hint: 'Public key starting with pk_test_ in Sandbox or pk_live_ in Live Mode.',
      },
      {
        key: 'apiSecret',
        label: 'Secret Key',
        placeholder: 'sk_test_xxxxxxxxxxxxxx',
        livePlaceholder: 'sk_live_xxxxxxxxxxxxxx',
        secret: true,
        required: true,
        hint: 'Private API key starting with sk_test_ in Sandbox or sk_live_ in Live Mode.',
      },
    ],
  },
  manual_upi: {
    id: 'gw-manual-upi',
    providerName: 'manual_upi',
    displayName: 'Manual UPI & School QR',
    tagline: 'Zero-MDR direct bank UPI QR with UTR verification',
    brandColor: '#1E3A5F',
    accentColor: '#D4AF37',
    supportsAutoApi: false,
    apiHost: '',
    webhookSignatureHeader: '',
    webhookEvents: [],
    webhookInstructions:
      'Manual UPI does not require an external webhook. Parents scan the school UPI QR or pay to the UPI ID and submit their 12-digit UTR / Transaction Reference for office verification.',
    fields: [],
  },
};

/* ============================================================================
 * AES-256-GCM ENCRYPTION / DECRYPTION UTILITY
 * ========================================================================== */

function createCryptoHelper(dataDir) {
  let cachedKey = null;
  let cachedSource = 'env';

  let warnedShortKey = false;
  function getKeyWarning() {
    const envRaw = String(process.env.PAYMENT_CONFIG_KEY || '').trim();
    if (envRaw && envRaw.length < 32) {
      return 'PAYMENT_CONFIG_KEY is set but shorter than 32 characters, so it is ignored and a key file in the data folder is used instead. Set a key of at least 32 random characters.';
    }
    if (!envRaw) {
      return 'PAYMENT_CONFIG_KEY is not set: saved gateway keys are encrypted with a key file stored next to them in the data folder. Set PAYMENT_CONFIG_KEY (32+ random characters) in the server environment for stronger protection.';
    }
    return '';
  }

  function getMasterKey() {
    const envRaw = String(process.env.PAYMENT_CONFIG_KEY || '').trim();
    if (envRaw.length >= 32) {
      cachedSource = 'env';
      return crypto.createHash('sha256').update(envRaw).digest();
    }
    if (envRaw && !warnedShortKey) {
      warnedShortKey = true;
      console.warn('[payment-gateway] PAYMENT_CONFIG_KEY is shorter than 32 characters and is ignored; using the local key file.');
    }
    if (cachedKey) return cachedKey;

    const keyPath = path.join(dataDir, LOCAL_KEY_FILE);
    let localSecret = '';
    try {
      if (fs.existsSync(keyPath)) {
        localSecret = fs.readFileSync(keyPath, 'utf8').trim();
      }
    } catch {
      localSecret = '';
    }
    if (localSecret.length < 32) {
      localSecret = crypto.randomBytes(48).toString('hex');
      try {
        if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
        fs.writeFileSync(keyPath, localSecret, { encoding: 'utf8', mode: 0o600 });
      } catch (err) {
        console.warn('Could not persist local payment master key:', err.message);
      }
    }
    cachedSource = 'local-keystore';
    cachedKey = crypto.createHash('sha256').update(localSecret).digest();
    return cachedKey;
  }

  function getEncryptionSource() {
    getMasterKey();
    return cachedSource;
  }

  function encryptText(plainText) {
    const value = String(plainText == null ? '' : plainText);
    if (!value) return '';
    const key = getMasterKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `v1:${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
  }

  function decryptText(cipherText) {
    if (!cipherText || typeof cipherText !== 'string') return '';
    const parts = cipherText.split(':');
    if (parts.length !== 4 || parts[0] !== 'v1') return '';
    try {
      const key = getMasterKey();
      const iv = Buffer.from(parts[1], 'base64');
      const authTag = Buffer.from(parts[2], 'base64');
      const data = Buffer.from(parts[3], 'base64');
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(authTag);
      return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    } catch {
      return '';
    }
  }

  function encryptJson(obj) {
    if (!obj || typeof obj !== 'object') return '';
    return encryptText(JSON.stringify(obj));
  }

  function decryptJson(cipherText) {
    const raw = decryptText(cipherText);
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  return {
    getEncryptionSource,
    getKeyWarning,
    encryptText,
    decryptText,
    encryptJson,
    decryptJson,
  };
}

/** QR pictures are shown on the public payment page: allow only https:// links and this site's own uploads. */
function isSafeImageUrl(url) {
  return /^https:\/\/[^\s"'<>]+$/i.test(url) || /^\/uploads\/[\w.\-/]+$/.test(url);
}

function maskSecret(plain) {
  const s = String(plain || '').trim();
  if (!s) return '';
  // Short secrets are fully hidden: their last 4 characters would give away too much of them
  if (s.length < 12) return '••••••••';
  return `••••••••${s.slice(-4)}`;
}

/* ============================================================================
 * STRICT PAYLOAD SCHEMA VALIDATION (no extra dependency)
 * Rejects wrong types (e.g. "false" as a string, objects in place of keys) and control characters
 * before anything is stored or encrypted.
 * ========================================================================== */

const BAD_CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const PUBLIC_KEY_CHARS = /^[\x21-\x7e]*$/; // printable ASCII, no spaces
const SECRET_KEY_CHARS = /^[\x20-\x7e]*$/; // printable ASCII

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function checkString(value, label, max, { allowNewlines = false } = {}) {
  if (value === undefined) return null;
  if (typeof value !== 'string') return `${label} must be text.`;
  if (value.length > max) return `${label} is too long (max ${max} characters).`;
  if (BAD_CONTROL_CHARS.test(value) || (!allowNewlines && /[\r\n]/.test(value))) return `${label} contains characters that are not allowed.`;
  return null;
}

function checkBoolean(value, label) {
  if (value === undefined) return null;
  return typeof value === 'boolean' ? null : `${label} must be true or false.`;
}

function checkNumber(value, label) {
  if (value === undefined) return null;
  if (typeof value === 'number' && Number.isFinite(value)) return null;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return null;
  return `${label} must be a number.`;
}

function checkEnum(value, label, allowed) {
  if (value === undefined) return null;
  return allowed.includes(value) ? null : `${label} must be one of: ${allowed.join(', ')}.`;
}

function checkCredentialMap(creds, label) {
  if (creds === undefined) return null;
  if (!isPlainObject(creds)) return `${label} must be an object.`;
  for (const [k, v] of Object.entries(creds)) {
    if (!/^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(k)) return `${label} contains an unknown field.`;
    if (v === null) continue;
    if (typeof v !== 'string') return `${label}: "${k}" must be text.`;
    if (v.length > 300) return `${label}: "${k}" is too long.`;
    if (!SECRET_KEY_CHARS.test(v.trim())) return `${label}: "${k}" contains characters that are not allowed.`;
  }
  return null;
}

function checkCustomMeta(meta, label = 'UPI settings') {
  if (meta === undefined) return null;
  if (!isPlainObject(meta)) return `${label} must be an object.`;
  return (
    checkString(meta.upiId, 'UPI ID', 100) ||
    checkString(meta.payeeName, 'Payee name', 120) ||
    checkString(meta.qrImageUrl, 'QR image URL', 500) ||
    checkString(meta.instructions, 'Payment instructions', 600, { allowNewlines: true }) ||
    checkBoolean(meta.requireUtr, 'Require UTR')
  );
}

function checkFeeFields(body) {
  return (
    checkEnum(body.convenienceFeeBearer, 'Fee bearer', ['SCHOOL', 'USER']) ||
    checkEnum(body.convenienceFeeType, 'Fee type', ['PERCENT', 'FLAT']) ||
    checkNumber(body.convenienceFeePercent, 'Convenience fee percentage') ||
    checkNumber(body.convenienceFeeFlat, 'Flat convenience fee')
  );
}

/** Validates a gateway update / connection-test body. Returns an error message or null. */
function validateGatewayUpdateBody(body) {
  if (!isPlainObject(body)) return 'Invalid request body.';
  const err =
    checkString(body.displayName, 'Display name', 60) ||
    checkBoolean(body.isTestMode, 'Test mode') ||
    checkBoolean(body.isActive, 'Active') ||
    checkBoolean(body.isFallback, 'Fallback') ||
    checkBoolean(body.autoGenerateReceipt, 'Auto receipt') ||
    checkString(body.currency, 'Currency', 8) ||
    checkEnum(body.credentialMode, 'Credential mode', ['test', 'live']) ||
    checkCredentialMap(body.credentials, 'Credentials') ||
    checkString(body.webhookSecret, 'Webhook secret', 300) ||
    checkCustomMeta(body.customMeta) ||
    checkFeeFields(body);
  if (err) return err;
  if (body.environments !== undefined) {
    if (!isPlainObject(body.environments)) return 'Environments must be an object.';
    for (const [modeName, envPatch] of Object.entries(body.environments)) {
      if (modeName !== 'test' && modeName !== 'live') return 'Environments may only contain "test" and "live".';
      if (envPatch === undefined || envPatch === null) continue;
      if (!isPlainObject(envPatch)) return `The ${modeName} environment must be an object.`;
      const envErr =
        checkCredentialMap(envPatch.credentials, `${modeName === 'test' ? 'Test' : 'Live'} credentials`) ||
        checkString(envPatch.webhookSecret, `${modeName === 'test' ? 'Test' : 'Live'} webhook secret`, 300);
      if (envErr) return envErr;
    }
  }
  return null;
}

function validateCustomUpiBody(body) {
  if (!isPlainObject(body)) return 'Invalid request body.';
  return (
    checkString(body.displayName, 'Display name', 60) ||
    checkString(body.upiId, 'UPI ID', 100) ||
    checkString(body.payeeName, 'Payee name', 120) ||
    checkString(body.qrImageUrl, 'QR image URL', 500) ||
    checkString(body.instructions, 'Payment instructions', 600, { allowNewlines: true }) ||
    checkString(body.currency, 'Currency', 8) ||
    checkBoolean(body.requireUtr, 'Require UTR') ||
    checkBoolean(body.autoGenerateReceipt, 'Auto receipt') ||
    checkBoolean(body.setAsActive, 'Set as active') ||
    checkBoolean(body.setAsFallback, 'Set as fallback') ||
    checkFeeFields(body)
  );
}

function validateWebhookTestBody(body) {
  if (!isPlainObject(body)) return 'Invalid request body.';
  return (
    checkEnum(body.action, 'Action', ['simulate', 'verify']) ||
    checkBoolean(body.isTestMode, 'Test mode') ||
    checkString(body.draftWebhookSecret, 'Webhook secret', 300) ||
    checkString(body.draftSaltKey, 'Salt key', 300) ||
    checkString(body.draftSaltIndex, 'Salt index', 10) ||
    checkString(body.rawPayload, 'Webhook payload', 100000, { allowNewlines: true }) ||
    checkString(body.signatureHeader, 'Signature header', 1000) ||
    checkString(body.timestampHeader, 'Timestamp header', 40)
  );
}

function emptyModeSlot() {
  return {
    credentials: '',
    webhookSecret: '',
    lastTestAt: null,
    lastTestOk: null,
    lastTestMessage: '',
  };
}

/**
 * Ensures every gateway record has cleanly separated `modeConfigs.test` and `modeConfigs.live`
 * encrypted vaults, migrating legacy single-slot credentials without losing data.
 */
function normalizeGatewayRecord(raw) {
  const cfg = { ...raw };
  const activeSlotName = cfg.isTestMode ? 'test' : 'live';
  const existingModes = cfg.modeConfigs && typeof cfg.modeConfigs === 'object' ? cfg.modeConfigs : null;

  const testSlot = {
    ...emptyModeSlot(),
    ...(existingModes && existingModes.test ? existingModes.test : {}),
  };
  const liveSlot = {
    ...emptyModeSlot(),
    ...(existingModes && existingModes.live ? existingModes.live : {}),
  };

  // Backwards-compatible migration from legacy top-level credentials/webhookSecret
  if (!existingModes) {
    const target = activeSlotName === 'test' ? testSlot : liveSlot;
    if (cfg.credentials) target.credentials = cfg.credentials;
    if (cfg.webhookSecret) target.webhookSecret = cfg.webhookSecret;
    if (cfg.lastTestAt !== undefined) target.lastTestAt = cfg.lastTestAt;
    if (cfg.lastTestOk !== undefined) target.lastTestOk = cfg.lastTestOk;
    if (cfg.lastTestMessage !== undefined) target.lastTestMessage = cfg.lastTestMessage;
  }

  cfg.modeConfigs = { test: testSlot, live: liveSlot };
  const activeSlot = cfg.modeConfigs[activeSlotName];
  cfg.credentials = activeSlot.credentials || '';
  cfg.webhookSecret = activeSlot.webhookSecret || '';
  cfg.lastTestAt = activeSlot.lastTestAt ?? cfg.lastTestAt ?? null;
  cfg.lastTestOk = activeSlot.lastTestOk ?? cfg.lastTestOk ?? null;
  cfg.lastTestMessage = activeSlot.lastTestMessage || cfg.lastTestMessage || '';
  cfg.currency = SUPPORTED_CURRENCIES.includes(cfg.currency) ? cfg.currency : 'INR';
  cfg.autoGenerateReceipt = cfg.autoGenerateReceipt !== false;
  cfg.webhookEventsReceived =
    cfg.webhookEventsReceived && typeof cfg.webhookEventsReceived === 'object'
      ? { ...cfg.webhookEventsReceived }
      : {};
  return cfg;
}

/* ============================================================================
 * DYNAMIC GATEWAY ADAPTER FACTORY
 * ========================================================================== */

function probeHttpsHost(host, timeoutMs = 4500) {
  return new Promise((resolve) => {
    if (!host) {
      resolve({ ok: true, detail: 'Local / manual mode (no external API host required).' });
      return;
    }
    const start = Date.now();
    const req = https.request(
      { method: 'HEAD', host, path: '/', timeout: timeoutMs },
      (res) => {
        res.resume();
        const ms = Date.now() - start;
        resolve({
          ok: true,
          latencyMs: ms,
          detail: `${host} reachable (HTTP ${res.statusCode} in ${ms}ms). No charge was made.`,
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error('Connection timed out')));
    req.on('error', (err) => {
      resolve({
        ok: false,
        latencyMs: Date.now() - start,
        detail: `Could not reach ${host} (${err.message}).`,
      });
    });
    req.end();
  });
}

/**
 * Authenticated, read-only request to the provider (never creates a charge). Resolves with the HTTP status,
 * or with { error } when the provider could not be reached.
 */
function providerGet({ host, path: reqPath, headers }, timeoutMs = 6000) {
  return new Promise((resolve) => {
    const start = Date.now();
    const req = https.request({ method: 'GET', host, path: reqPath, headers, timeout: timeoutMs }, (res) => {
      res.resume();
      resolve({ status: res.statusCode, latencyMs: Date.now() - start });
    });
    req.on('timeout', () => req.destroy(new Error('Connection timed out')));
    req.on('error', (err) => resolve({ error: err.message, latencyMs: Date.now() - start }));
    req.end();
  });
}

/** JSON request to a provider API. Resolves with { status, json } or { error }. Never throws. */
function httpsJson({ method, host, path: reqPath, headers = {}, body }, timeoutMs = 10000) {
  return new Promise((resolve) => {
    const payload = body === undefined ? null : Buffer.from(JSON.stringify(body));
    const req = https.request(
      {
        method,
        host,
        path: reqPath,
        timeout: timeoutMs,
        headers: {
          Accept: 'application/json',
          ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': payload.length } : {}),
          ...headers,
        },
      },
      (res) => {
        const chunks = [];
        let size = 0;
        res.on('data', (c) => {
          size += c.length;
          if (size <= 1024 * 1024) chunks.push(c);
        });
        res.on('end', () => {
          let json = null;
          try {
            json = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          } catch {
            json = null;
          }
          resolve({ status: res.statusCode, json });
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error('Connection timed out')));
    req.on('error', (err) => resolve({ error: err.message }));
    if (payload) req.write(payload);
    req.end();
  });
}

/**
 * Real key check for providers with a simple read-only API. Returns null for providers where only a
 * format + reachability check is possible (PhonePe, PayU).
 */
async function verifyProviderCredentials(provider, isTest, creds, requester = providerGet) {
  const key = String(creds.apiKey || creds.publishableKey || '').trim();
  const secret = String(creds.apiSecret || '').trim();
  let request;
  let okStatuses;
  let label;
  if (provider === 'razorpay') {
    label = 'Razorpay API Authentication';
    request = {
      host: 'api.razorpay.com',
      path: '/v1/payments?count=1',
      headers: { Authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString('base64')}` },
    };
    okStatuses = [200];
  } else if (provider === 'stripe') {
    label = 'Stripe API Authentication';
    request = { host: 'api.stripe.com', path: '/v1/balance', headers: { Authorization: `Bearer ${secret}` } };
    okStatuses = [200, 403]; // 403: valid restricted key without balance permission
  } else if (provider === 'cashfree') {
    label = 'Cashfree API Authentication';
    request = {
      host: isTest ? 'sandbox.cashfree.com' : 'api.cashfree.com',
      path: `/pg/orders/cms-key-check-${crypto.randomBytes(4).toString('hex')}`,
      headers: { 'x-client-id': key, 'x-client-secret': secret, 'x-api-version': '2023-08-01', Accept: 'application/json' },
    };
    okStatuses = [200, 404]; // 404 "order not found" means the keys were accepted
  } else {
    return null;
  }
  const res = await requester(request);
  if (res.error) {
    return { label, ok: false, verified: false, detail: `Could not reach ${request.host} (${res.error}). Keys were not checked.` };
  }
  if (okStatuses.includes(res.status)) {
    return { label, ok: true, verified: true, detail: `${request.host} accepted the keys (HTTP ${res.status}, ${res.latencyMs}ms). No charge was made.` };
  }
  if (res.status === 401 || (res.status === 403 && provider !== 'stripe')) {
    return { label, ok: false, verified: false, invalidCredentials: true, detail: `${request.host} rejected the keys (HTTP ${res.status}). Check that you copied the ${isTest ? 'Test' : 'Live'} keys exactly.` };
  }
  return { label, ok: false, verified: false, detail: `${request.host} answered HTTP ${res.status}; the keys could not be confirmed. Try again in a minute.` };
}

function calculateConvenienceFee(baseAmount, config) {
  const base = Math.max(0, Number(baseAmount) || 0);
  if (!config || config.convenienceFeeBearer !== 'USER') {
    return { baseAmount: base, convenienceFee: 0, totalAmount: base, bearer: 'SCHOOL' };
  }
  const type = config.convenienceFeeType === 'FLAT' ? 'FLAT' : 'PERCENT';
  const fee =
    type === 'FLAT'
      ? Math.max(0, Number(config.convenienceFeeFlat) || 0)
      : Math.round(((base * Math.max(0, Number(config.convenienceFeePercent) || 0)) / 100) * 100) / 100;
  const totalAmount = Math.round((base + fee) * 100) / 100;
  return {
    baseAmount: base,
    convenienceFee: fee,
    totalAmount,
    bearer: 'USER',
    feeType: type,
    feeValue: type === 'FLAT' ? Number(config.convenienceFeeFlat || 0) : Number(config.convenienceFeePercent || 0),
  };
}

function getProviderMeta(providerName, config) {
  if (GATEWAY_CATALOG[providerName]) return GATEWAY_CATALOG[providerName];
  return {
    ...GATEWAY_CATALOG.manual_upi,
    id: config?.id || `gw-${providerName}`,
    providerName,
    displayName: config?.displayName || 'Custom Manual UPI',
  };
}

function safeTimingEqual(x, y) {
  const a = Buffer.from(String(x || ''));
  const b = Buffer.from(String(y || ''));
  return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

function createGatewayAdapter(config, decryptedCreds, decryptedWebhookSecret, options = {}) {
  const provider = config.providerName;
  const meta = getProviderMeta(provider, config);
  const isTest = Boolean(config.isTestMode);
  const currency = SUPPORTED_CURRENCIES.includes(config.currency) ? config.currency : 'INR';

  async function testConnection() {
    const checks = [];

    if (provider === 'manual_upi' || config.isCustom) {
      const upiId = String(config.customMeta?.upiId || '').trim();
      const upiOk = /^[\w.\-]{2,}@[A-Za-z0-9.\-]{2,}$/.test(upiId);
      checks.push({
        label: 'UPI VPA Format',
        ok: upiOk,
        detail: upiOk
          ? `Valid UPI ID (${upiId}) ready for QR & VPA checkout.`
          : 'Enter a valid UPI ID (e.g., schoolname@bank).',
      });
      const qrUrl = String(config.customMeta?.qrImageUrl || '').trim();
      if (qrUrl) {
        const qrOk = isSafeImageUrl(qrUrl);
        checks.push({
          label: 'QR Image URL',
          ok: qrOk,
          detail: qrOk
            ? 'Valid secure QR image URL configured.'
            : 'QR image must be an https:// link or a /uploads/… file.',
        });
      }
      checks.push({
        label: 'UTR Verification Rule',
        ok: true,
        detail:
          config.customMeta?.requireUtr !== false
            ? 'Parents must enter their 12-digit UTR / Transaction ID.'
            : 'UTR entry is optional on checkout.',
      });
      checks.push({
        label: 'Fee & Receipt Policy',
        ok: true,
        detail: `${
          config.convenienceFeeBearer === 'USER'
            ? `Parent bears fee (${config.convenienceFeeType === 'FLAT' ? `${currency} ${config.convenienceFeeFlat}` : `${config.convenienceFeePercent}%`})`
            : 'School bears transaction fee'
        } · Auto-Receipt ${config.autoGenerateReceipt !== false ? 'ON' : 'OFF'}.`,
      });
      const ok = checks.every((c) => c.ok);
      return {
        ok,
        summary: ok
          ? `${config.displayName} UPI configuration verified and ready.`
          : 'Please fix the highlighted UPI configuration fields.',
        checks,
      };
    }

    const keyVal = String(decryptedCreds.apiKey || decryptedCreds.publishableKey || '').trim();
    const secretVal = String(decryptedCreds.apiSecret || '').trim();

    if (provider === 'razorpay') {
      const prefixOk = isTest ? keyVal.startsWith('rzp_test_') : keyVal.startsWith('rzp_live_');
      checks.push({
        label: 'Razorpay Key ID',
        ok: Boolean(keyVal) && prefixOk,
        detail: !keyVal
          ? 'Key ID is missing.'
          : prefixOk
            ? `Matches ${isTest ? 'Test (rzp_test_)' : 'Live (rzp_live_)'} environment.`
            : `Expected ${isTest ? 'rzp_test_*' : 'rzp_live_*'} prefix for ${isTest ? 'Sandbox' : 'Live'} mode.`,
      });
      checks.push({
        label: 'Razorpay Key Secret',
        ok: secretVal.length >= 10,
        detail:
          secretVal.length >= 10
            ? 'Present & AES-256 encrypted at rest.'
            : 'Key Secret is missing or too short (min 10 chars).',
      });
    } else if (provider === 'stripe') {
      const pkOk = isTest ? keyVal.startsWith('pk_test_') : keyVal.startsWith('pk_live_');
      const skOk = isTest
        ? secretVal.startsWith('sk_test_') || secretVal.startsWith('rk_test_')
        : secretVal.startsWith('sk_live_') || secretVal.startsWith('rk_live_');
      checks.push({
        label: 'Stripe Publishable Key',
        ok: pkOk,
        detail: pkOk
          ? `Valid ${isTest ? 'pk_test_' : 'pk_live_'} key format.`
          : `Publishable key must start with ${isTest ? 'pk_test_' : 'pk_live_'}.`,
      });
      checks.push({
        label: 'Stripe Secret Key',
        ok: skOk,
        detail: skOk
          ? `Valid ${isTest ? 'sk_test_' : 'sk_live_'} secret key.`
          : `Secret key must start with ${isTest ? 'sk_test_' : 'sk_live_'}.`,
      });
    } else if (provider === 'cashfree') {
      checks.push({
        label: 'Cashfree App ID',
        ok: keyVal.length >= 6,
        detail: keyVal.length >= 6 ? 'App ID present.' : 'App ID is missing or too short.',
      });
      checks.push({
        label: 'Cashfree Secret Key',
        ok: secretVal.length >= 10,
        detail:
          secretVal.length >= 10
            ? 'Secret key present & encrypted.'
            : 'Client Secret is missing or too short.',
      });
    } else if (provider === 'phonepe') {
      const saltIdx = String(decryptedCreds.saltIndex || '').trim();
      checks.push({
        label: 'PhonePe Merchant ID',
        ok: keyVal.length >= 4,
        detail: keyVal.length >= 4 ? `Merchant ID "${keyVal}" present.` : 'Merchant ID is missing.',
      });
      checks.push({
        label: 'PhonePe Salt Key & Index',
        ok: secretVal.length >= 8 && /^\d+$/.test(saltIdx),
        detail:
          secretVal.length >= 8 && /^\d+$/.test(saltIdx)
            ? `Salt Key verified with Salt Index ${saltIdx}.`
            : 'Provide both a valid Salt Key (min 8 chars) and numeric Salt Index (e.g. 1).',
      });
    } else if (provider === 'payu') {
      checks.push({
        label: 'PayU Merchant Key',
        ok: keyVal.length >= 4,
        detail: keyVal.length >= 4 ? 'Merchant Key present.' : 'Merchant Key is missing.',
      });
      checks.push({
        label: 'PayU Merchant Salt',
        ok: secretVal.length >= 8,
        detail:
          secretVal.length >= 8
            ? 'Merchant Salt present & encrypted.'
            : 'Merchant Salt is missing or too short.',
      });
    }

    // PhonePe signs callbacks with its Salt Key, so a separate webhook secret is optional there
    const hasWebhookSigning = Boolean(decryptedWebhookSecret) || (provider === 'phonepe' && secretVal.length >= 8);
    checks.push({
      label: 'Webhook Signature Secret',
      ok: hasWebhookSigning,
      detail: hasWebhookSigning
        ? 'Webhook signing is configured (signature verification active).'
        : 'Not set: payment notifications from the provider will be REJECTED until you save the Webhook Signing Secret.',
    });

    const formatOk = checks.every((c) => c.ok);
    let verifiedWithProvider = false;
    let invalidCredentials = false;
    // Only call the provider when the keys look right; a malformed key would only produce a confusing 401
    const authCheck = formatOk || (keyVal && secretVal)
      ? await verifyProviderCredentials(provider, isTest, decryptedCreds, options.requester)
      : null;
    if (authCheck) {
      verifiedWithProvider = authCheck.verified;
      invalidCredentials = Boolean(authCheck.invalidCredentials);
      checks.push({ label: authCheck.label, ok: authCheck.ok, detail: authCheck.detail });
    } else {
      const host = isTest ? meta.apiHost : meta.liveApiHost || meta.apiHost;
      const netCheck = await probeHttpsHost(host);
      checks.push({
        label: `${meta.displayName} API Endpoint`,
        ok: netCheck.ok,
        detail: netCheck.detail,
      });
    }

    const allOk = checks.every((c) => c.ok);
    const envLabel = isTest ? 'Sandbox / Test' : 'Live / Production';
    return {
      ok: allOk,
      verifiedWithProvider,
      invalidCredentials,
      summary: allOk
        ? verifiedWithProvider
          ? `${meta.displayName} (${envLabel}): the provider accepted these keys.`
          : `${meta.displayName} (${envLabel}): key format and server reachability OK. ${meta.displayName} has no read-only key check, so the keys are confirmed only when the first payment goes through.`
        : invalidCredentials
          ? `${meta.displayName} (${envLabel}): the provider rejected these keys.`
          : `${meta.displayName} verification failed — review the checks below.`,
      checks,
    };
  }

  async function createOrder(txInput) {
    const start = Date.now();
    const feeBreakdown = calculateConvenienceFee(txInput.amount, config);
    const orderId = txInput.orderId || `CMS${Date.now()}${Math.floor(Math.random() * 90 + 10)}`;

    if (provider === 'manual_upi' || config.isCustom) {
      const upiId = String(config.customMeta?.upiId || '').trim();
      if (!upiId) throw new Error('Manual UPI ID is not configured.');
      const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(
        config.customMeta?.payeeName || 'Christ Mission School'
      )}&am=${feeBreakdown.totalAmount.toFixed(2)}&cu=${encodeURIComponent(currency)}&tn=${encodeURIComponent(
        `Admission Fee ${txInput.applicationId || orderId}`
      )}`;
      return {
        providerName: provider,
        displayName: config.displayName,
        mode: isTest ? 'test' : 'live',
        currency,
        autoGenerateReceipt: config.autoGenerateReceipt !== false,
        orderId,
        feeBreakdown,
        latencyMs: Date.now() - start,
        checkoutType: 'manual_upi',
        payload: {
          upiId,
          payeeName: config.customMeta?.payeeName || 'Christ Mission School, Purnea',
          qrImageUrl: config.customMeta?.qrImageUrl || '',
          upiUri,
          requireUtr: config.customMeta?.requireUtr !== false,
          instructions: config.customMeta?.instructions || '',
        },
      };
    }

    const keyVal = String(decryptedCreds.apiKey || decryptedCreds.publishableKey || '').trim();
    const secretVal = String(decryptedCreds.apiSecret || '').trim();
    if (!keyVal || !secretVal) {
      throw new Error(`${config.displayName} API credentials for ${isTest ? 'Test' : 'Live'} mode are incomplete.`);
    }

    const gatewayUrls = {
      razorpay: 'https://checkout.razorpay.com/v1/checkout.js',
      cashfree: isTest ? 'https://sandbox.cashfree.com/pg/orders' : 'https://api.cashfree.com/pg/orders',
      phonepe: isTest
        ? 'https://api-preprod.phonepe.com/apis/pg-sandbox/pg/v1/pay'
        : 'https://api.phonepe.com/apis/hermes/pg/v1/pay',
      payu: isTest ? 'https://test.payu.in/_payment' : 'https://secure.payu.in/_payment',
      stripe: 'https://checkout.stripe.com/pay',
    };

    return {
      providerName: provider,
      displayName: config.displayName,
      mode: isTest ? 'test' : 'live',
      currency,
      autoGenerateReceipt: config.autoGenerateReceipt !== false,
      orderId,
      feeBreakdown,
      latencyMs: Date.now() - start,
      gatewayUrl: gatewayUrls[provider] || '',
      checkoutType: 'gateway_sdk',
      payload: {
        order_id: orderId,
        public_key: keyVal,
        amount_paise: Math.round(feeBreakdown.totalAmount * 100),
        amount: feeBreakdown.totalAmount,
        currency,
        mode: isTest ? 'test' : 'live',
        customer_name: txInput.customerName || '',
        customer_email: txInput.customerEmail || '',
      },
    };
  }

  /**
   * Provider-accurate webhook signature verification over exact request bytes:
   * - Razorpay / PayU / generic: hex HMAC-SHA256 of raw body using webhookSecret
   * - Stripe: "t=<ts>,v1=<hex>" HMAC-SHA256 over "t.rawBody" (5-minute replay tolerance)
   * - Cashfree: base64 HMAC-SHA256 over "x-webhook-timestamp + rawBody"
   * - PhonePe: X-VERIFY = "<SHA256(base64Response + saltKey)>###<saltIndex>" (or HMAC-SHA256 fallback)
   */
  function verifyWebhookSignature(rawBody, signatureHeader, headers = {}) {
    const sig = String(signatureHeader || '').trim();
    const body = typeof rawBody === 'string' ? rawBody : JSON.stringify(rawBody || {});
    const hmac = (secret, data, enc) => crypto.createHmac('sha256', secret).update(data).digest(enc);

    // PhonePe supports native X-VERIFY using Salt Key + Salt Index even when webhookSecret is blank
    if (provider === 'phonepe') {
      const saltKey = String(decryptedCreds.apiSecret || decryptedWebhookSecret || '').trim();
      const saltIndex = String(decryptedCreds.saltIndex || '1').trim();
      if (!saltKey && !decryptedWebhookSecret) {
        return { ok: true, reason: 'No webhook secret configured' };
      }
      if (!sig) return { ok: false, reason: 'Missing X-VERIFY webhook signature header' };

      if (sig.includes('###') && saltKey) {
        let base64Payload = '';
        try {
          const parsed = JSON.parse(body);
          if (parsed && typeof parsed.response === 'string') base64Payload = parsed.response;
        } catch {
          base64Payload = '';
        }
        const targetData = base64Payload || body;
        const expected = `${crypto.createHash('sha256').update(`${targetData}${saltKey}`).digest('hex')}###${saltIndex}`;
        if (safeTimingEqual(sig, expected)) {
          return { ok: true, reason: 'PhonePe X-VERIFY SHA-256 signature verified' };
        }
        return { ok: false, reason: 'Invalid PhonePe X-VERIFY signature' };
      }
      if (decryptedWebhookSecret && safeTimingEqual(sig, hmac(decryptedWebhookSecret, body, 'hex'))) {
        return { ok: true, reason: 'PhonePe HMAC-SHA256 signature verified' };
      }
      return { ok: false, reason: 'Invalid PhonePe webhook signature' };
    }

    // PayU posts its response as form fields signed with a reverse SHA-512 hash of the Merchant Salt
    if (provider === 'payu') {
      let fields = null;
      try {
        const parsed = JSON.parse(body);
        if (parsed && typeof parsed === 'object') fields = parsed;
      } catch {
        fields = Object.fromEntries(new URLSearchParams(body));
      }
      if (fields && typeof fields.hash === 'string' && fields.hash) {
        const salt = String(decryptedCreds.apiSecret || '').trim();
        const merchantKey = String(decryptedCreds.apiKey || '').trim();
        if (!salt || !merchantKey) return { ok: false, reason: 'PayU Merchant Key and Salt are required to verify PayU responses' };
        if (String(fields.key || '') !== merchantKey) return { ok: false, reason: 'PayU response is for a different Merchant Key' };
        const f = (k) => String(fields[k] == null ? '' : fields[k]);
        const seq = [salt, f('status'), '', '', '', '', '', f('udf5'), f('udf4'), f('udf3'), f('udf2'), f('udf1'), f('email'), f('firstname'), f('productinfo'), f('amount'), f('txnid'), merchantKey].join('|');
        const withCharges = f('additionalCharges') ? `${f('additionalCharges')}|${seq}` : seq;
        const expected = crypto.createHash('sha512').update(withCharges).digest('hex');
        return safeTimingEqual(f('hash').toLowerCase(), expected)
          ? { ok: true, reason: 'PayU reverse hash verified' }
          : { ok: false, reason: 'Invalid PayU reverse hash' };
      }
    }

    if (!decryptedWebhookSecret) return { ok: true, reason: 'No webhook secret configured' };
    if (!sig) return { ok: false, reason: 'Missing webhook signature header' };

    if (provider === 'stripe') {
      const parts = {};
      const v1List = [];
      for (const kv of sig.split(',')) {
        const i = kv.indexOf('=');
        if (i === -1) continue;
        const k = kv.slice(0, i).trim();
        const v = kv.slice(i + 1).trim();
        if (k === 'v1') v1List.push(v);
        else parts[k] = v;
      }
      const t = Number(parts.t);
      if (!t || Math.abs(Date.now() / 1000 - t) > 300) {
        return { ok: false, reason: 'Stale or missing Stripe webhook timestamp (>5 min)' };
      }
      const expected = hmac(decryptedWebhookSecret, `${parts.t}.${body}`, 'hex');
      const matched = v1List.some((candidate) => safeTimingEqual(candidate, expected));
      return matched
        ? { ok: true, reason: 'Stripe webhook signature verified' }
        : { ok: false, reason: 'Invalid Stripe webhook signature' };
    }

    if (provider === 'cashfree') {
      const ts = String(headers['x-webhook-timestamp'] || headers['X-Webhook-Timestamp'] || '').trim();
      if (!ts) return { ok: false, reason: 'Missing x-webhook-timestamp header for Cashfree webhook' };
      const tsNum = Number(ts);
      const tsMs = tsNum > 1e12 ? tsNum : tsNum * 1000;
      if (!Number.isFinite(tsMs) || Math.abs(Date.now() - tsMs) > 5 * 60 * 1000) {
        return { ok: false, reason: 'Stale or invalid Cashfree x-webhook-timestamp (>5 min)' };
      }
      const expected = hmac(decryptedWebhookSecret, `${ts}${body}`, 'base64');
      return safeTimingEqual(sig, expected)
        ? { ok: true, reason: 'Cashfree webhook signature verified' }
        : { ok: false, reason: 'Invalid Cashfree webhook signature' };
    }

    return safeTimingEqual(sig, hmac(decryptedWebhookSecret, body, 'hex'))
      ? { ok: true, reason: 'HMAC-SHA256 webhook signature verified' }
      : { ok: false, reason: 'Invalid HMAC-SHA256 webhook signature' };
  }

  /**
   * Generates a properly signed synthetic webhook envelope for the Admin "Test Webhook" utility
   * without ever returning the raw signing secret.
   */
  function buildTestWebhookEnvelope() {
    const nowSec = Math.floor(Date.now() / 1000);
    const sampleEvent = (meta.webhookEvents && meta.webhookEvents[0] && meta.webhookEvents[0].key) || 'payment.captured';

    if (provider === 'phonepe') {
      const saltKey = String(decryptedCreds.apiSecret || decryptedWebhookSecret || '').trim();
      const saltIndex = String(decryptedCreds.saltIndex || '1').trim();
      if (!saltKey) return { error: 'Enter a Salt Key or Webhook Secret to test PhonePe signatures.' };
      const inner = Buffer.from(
        JSON.stringify({ code: 'PAYMENT_SUCCESS', data: { merchantTransactionId: `TEST-${nowSec}`, amount: 15000 } })
      ).toString('base64');
      const rawBody = JSON.stringify({ response: inner });
      const sig = `${crypto.createHash('sha256').update(`${inner}${saltKey}`).digest('hex')}###${saltIndex}`;
      return { rawBody, signatureHeader: sig, headerName: 'x-verify', headers: { 'x-verify': sig }, eventName: sampleEvent };
    }

    if (!decryptedWebhookSecret) {
      return { error: 'Enter and save a Webhook Signing Secret first to test signature verification.' };
    }

    if (provider === 'stripe') {
      const rawBody = JSON.stringify({
        id: `evt_test_${nowSec}`,
        type: sampleEvent,
        data: { object: { id: `cs_test_${nowSec}`, amount_total: 15000, currency: currency.toLowerCase() } },
      });
      const v1 = crypto.createHmac('sha256', decryptedWebhookSecret).update(`${nowSec}.${rawBody}`).digest('hex');
      const sig = `t=${nowSec},v1=${v1}`;
      return { rawBody, signatureHeader: sig, headerName: 'stripe-signature', headers: { 'stripe-signature': sig }, eventName: sampleEvent };
    }

    if (provider === 'cashfree') {
      const ts = String(Date.now());
      const rawBody = JSON.stringify({
        type: sampleEvent,
        data: { order: { order_id: `TEST-${nowSec}` }, payment: { payment_status: 'SUCCESS', payment_amount: 150 } },
      });
      const sig = crypto.createHmac('sha256', decryptedWebhookSecret).update(`${ts}${rawBody}`).digest('base64');
      return {
        rawBody,
        signatureHeader: sig,
        headerName: 'x-webhook-signature',
        headers: { 'x-webhook-signature': sig, 'x-webhook-timestamp': ts },
        eventName: sampleEvent,
      };
    }

    const rawBody = JSON.stringify({
      event: sampleEvent,
      payload: { payment: { entity: { id: `pay_test_${nowSec}`, amount: 15000, currency, status: 'captured' } } },
    });
    const sig = crypto.createHmac('sha256', decryptedWebhookSecret).update(rawBody).digest('hex');
    const headerName = meta.webhookSignatureHeader || 'x-webhook-signature';
    return { rawBody, signatureHeader: sig, headerName, headers: { [headerName]: sig }, eventName: sampleEvent };
  }

  return { testConnection, createOrder, verifyWebhookSignature, buildTestWebhookEnvelope };
}

/* ============================================================================
 * GATEWAY STORE, IN-MEMORY CACHE & HEALTH/ERROR TELEMETRY
 * ========================================================================== */

function createSeedGateways() {
  const now = new Date().toISOString();
  // SECURITY: Never seed hardcoded API keys or webhook secrets in source code.
  // Built-in online gateways start unconfigured until the Super Admin enters real keys.
  return [
    normalizeGatewayRecord({
      id: 'gw-razorpay',
      providerName: 'razorpay',
      displayName: 'Razorpay',
      isCustom: false,
      isActive: false,
      isFallback: false,
      isTestMode: true,
      currency: 'INR',
      autoGenerateReceipt: true,
      modeConfigs: {
        test: emptyModeSlot(),
        live: emptyModeSlot(),
      },
      convenienceFeeBearer: 'SCHOOL',
      convenienceFeeType: 'PERCENT',
      convenienceFeePercent: 2.0,
      convenienceFeeFlat: 0,
      customMeta: null,
      updatedBy: '',
      updatedAt: null,
    }),
    normalizeGatewayRecord({
      id: 'gw-cashfree',
      providerName: 'cashfree',
      displayName: 'Cashfree Payments',
      isCustom: false,
      isActive: false,
      isFallback: false,
      isTestMode: true,
      currency: 'INR',
      autoGenerateReceipt: true,
      convenienceFeeBearer: 'SCHOOL',
      convenienceFeeType: 'PERCENT',
      convenienceFeePercent: 1.75,
      convenienceFeeFlat: 0,
      customMeta: null,
      updatedBy: '',
      updatedAt: null,
    }),
    normalizeGatewayRecord({
      id: 'gw-phonepe',
      providerName: 'phonepe',
      displayName: 'PhonePe Payment Gateway',
      isCustom: false,
      isActive: false,
      isFallback: false,
      isTestMode: true,
      currency: 'INR',
      autoGenerateReceipt: true,
      convenienceFeeBearer: 'SCHOOL',
      convenienceFeeType: 'PERCENT',
      convenienceFeePercent: 0,
      convenienceFeeFlat: 0,
      customMeta: null,
      updatedBy: '',
      updatedAt: null,
    }),
    normalizeGatewayRecord({
      id: 'gw-payu',
      providerName: 'payu',
      displayName: 'PayU India',
      isCustom: false,
      isActive: false,
      isFallback: false,
      isTestMode: true,
      currency: 'INR',
      autoGenerateReceipt: true,
      convenienceFeeBearer: 'SCHOOL',
      convenienceFeeType: 'PERCENT',
      convenienceFeePercent: 2.0,
      convenienceFeeFlat: 0,
      customMeta: null,
      updatedBy: '',
      updatedAt: null,
    }),
    normalizeGatewayRecord({
      id: 'gw-stripe',
      providerName: 'stripe',
      displayName: 'Stripe',
      isCustom: false,
      isActive: false,
      isFallback: false,
      isTestMode: true,
      currency: 'INR',
      autoGenerateReceipt: true,
      convenienceFeeBearer: 'USER',
      convenienceFeeType: 'PERCENT',
      convenienceFeePercent: 2.9,
      convenienceFeeFlat: 0,
      customMeta: null,
      updatedBy: '',
      updatedAt: null,
    }),
    normalizeGatewayRecord({
      id: 'gw-manual-upi',
      providerName: 'manual_upi',
      displayName: 'Manual UPI & School QR',
      isCustom: true,
      isActive: false,
      isFallback: true,
      isTestMode: false,
      currency: 'INR',
      autoGenerateReceipt: true,
      convenienceFeeBearer: 'SCHOOL',
      convenienceFeeType: 'FLAT',
      convenienceFeePercent: 0,
      convenienceFeeFlat: 0,
      customMeta: {
        upiId: '',
        payeeName: 'Christ Mission School, Purnea',
        qrImageUrl: '',
        requireUtr: true,
        instructions: 'Scan the official school UPI QR or pay to the school UPI ID and submit your 12-digit UTR number.',
      },
      lastTestAt: null,
      lastTestOk: null,
      lastTestMessage: '',
      updatedBy: 'System Seed',
      updatedAt: now,
    }),
  ];
}

/** A new install starts with an empty history: the dashboard must only show real transactions. */
function createSeedHealthEvents() {
  return [];
}

function createGatewayEngine(dataDir, engineOptions = {}) {
  const configPath = path.join(dataDir, CONFIG_FILE);
  const healthPath = path.join(dataDir, HEALTH_FILE);
  const cryptoHelper = createCryptoHelper(dataDir);

  let memoryCache = null;
  let cacheExpiresAt = 0;

  function invalidateCache() {
    memoryCache = null;
    cacheExpiresAt = 0;
  }

  function readConfigs() {
    if (memoryCache && Date.now() < cacheExpiresAt) {
      return memoryCache;
    }
    let raw;
    try {
      raw = fs.readFileSync(configPath, 'utf8');
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        const seeded = createSeedGateways();
        writeConfigs(seeded);
        memoryCache = seeded;
        cacheExpiresAt = Date.now() + CACHE_TTL_MS;
        return seeded;
      }
      console.error('[payment-gateway] Transient I/O error reading payment-gateways.json (preserved):', err.message);
      throw Object.assign(new Error('Unable to read payment gateway configuration. Please retry.'), { status: 503 });
    }
    let list;
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) throw new Error('Empty gateway config array');
      list = parsed.map(normalizeGatewayRecord);
    } catch (err) {
      console.error('[payment-gateway] Corrupt payment-gateways.json (preserved, NOT overwritten):', err.message);
      throw Object.assign(new Error('Payment gateway configuration file could not be parsed.'), { status: 500 });
    }
    memoryCache = list;
    cacheExpiresAt = Date.now() + CACHE_TTL_MS;
    return list;
  }

  function writeConfigs(list) {
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
    const normalized = list.map(normalizeGatewayRecord);
    const tmp = `${configPath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    try {
      fs.writeFileSync(tmp, JSON.stringify(normalized, null, 2), 'utf8');
      fs.renameSync(tmp, configPath);
    } catch (err) {
      try {
        if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
      } catch {
        /* ignore */
      }
      throw err;
    }
    invalidateCache();
  }

  function readHealthEvents() {
    try {
      const raw = fs.readFileSync(healthPath, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    } catch (err) {
      if (!err || err.code !== 'ENOENT') {
        console.warn('[payment-gateway] Could not read gateway-transactions.json:', err.message);
        // Keep a copy of the unreadable file so the next write does not silently erase the history
        if (err instanceof SyntaxError) {
          try {
            fs.renameSync(healthPath, `${healthPath}.corrupt-${Date.now()}`);
          } catch {
            /* the file may already be gone */
          }
        }
        return [];
      }
    }
    const seed = createSeedHealthEvents();
    writeHealthEvents(seed);
    return seed;
  }

  function writeHealthEvents(events) {
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
    const trimmed = events.slice(0, 2000);
    const tmp = `${healthPath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    try {
      fs.writeFileSync(tmp, JSON.stringify(trimmed, null, 2), 'utf8');
      fs.renameSync(tmp, healthPath);
    } catch (err) {
      try {
        if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
      } catch {
        /* ignore */
      }
      throw err;
    }
  }

  function recordTransactionEvent({
    providerName,
    status,
    kind = 'checkout',
    eventName = '',
    amount = 0,
    latencyMs = 0,
    usedFallback = false,
    orderId = '',
    applicationId = '',
    errorCode = '',
    errorMessage = '',
    actionableHint = '',
    retryable = false,
  }) {
    const events = readHealthEvents();
    const record = {
      id: `txh-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      kind: kind === 'webhook' ? 'webhook' : kind === 'test' ? 'test' : 'checkout',
      providerName: String(providerName || 'unknown'),
      status: status === 'failed' ? 'failed' : status === 'pending' ? 'pending' : 'success',
      amount: Number(amount) || 0,
      latencyMs: Math.max(0, Math.round(Number(latencyMs) || 0)),
      usedFallback: Boolean(usedFallback),
      orderId: String(orderId || '').slice(0, 80),
      applicationId: String(applicationId || '').slice(0, 60),
      eventName: String(eventName || '').slice(0, 80),
      errorCode: String(errorCode || '').slice(0, 60),
      errorMessage: String(errorMessage || '').slice(0, 300),
      actionableHint: String(actionableHint || '').slice(0, 300),
      retryable: Boolean(retryable),
      resolved: false,
      timestamp: new Date().toISOString(),
    };
    events.unshift(record);
    writeHealthEvents(events);
    return record;
  }

  function recordWebhookEventReceived(providerName, eventName) {
    if (!providerName || !eventName) return;
    const cleanKey = String(eventName).trim().slice(0, 80);
    if (!cleanKey || cleanKey === '__proto__' || cleanKey === 'constructor' || cleanKey === 'prototype') return;
    const configs = readConfigs().map((c) => ({ ...c }));
    const idx = configs.findIndex((c) => c.providerName === providerName);
    if (idx === -1) return;
    const prevMap = Object.assign(Object.create(null), configs[idx].webhookEventsReceived || {});
    const existing = Object.prototype.hasOwnProperty.call(prevMap, cleanKey) ? prevMap[cleanKey] : { count: 0, lastAt: null };
    prevMap[cleanKey] = { count: (Number(existing.count) || 0) + 1, lastAt: new Date().toISOString() };
    configs[idx].webhookEventsReceived = prevMap;
    writeConfigs(configs);
  }

  function isSlotConfigured(cfg, modeName) {
    if (cfg.providerName === 'manual_upi' || cfg.isCustom) {
      return Boolean(cfg.customMeta && String(cfg.customMeta.upiId || '').trim());
    }
    const slot = (cfg.modeConfigs && cfg.modeConfigs[modeName]) || emptyModeSlot();
    const meta = getProviderMeta(cfg.providerName, cfg);
    const decrypted = cryptoHelper.decryptJson(slot.credentials);
    return meta.fields.every((f) => !f.required || Boolean(String(decrypted[f.key] || '').trim()));
  }

  function isGatewayConfigured(cfg, modeOverride) {
    const modeName = modeOverride || (cfg.isTestMode ? 'test' : 'live');
    return isSlotConfigured(cfg, modeName);
  }

  function buildModeEnvView(cfg, modeName) {
    const meta = getProviderMeta(cfg.providerName, cfg);
    const slot = (cfg.modeConfigs && cfg.modeConfigs[modeName]) || emptyModeSlot();
    const decryptedCreds = cryptoHelper.decryptJson(slot.credentials);
    const decryptedWh = cryptoHelper.decryptText(slot.webhookSecret);
    // Stored ciphertext that no longer decrypts means the master key changed: the keys are lost, not "unset"
    const credentialsUnreadable =
      (Boolean(slot.credentials) && Object.keys(decryptedCreds).length === 0) ||
      (Boolean(slot.webhookSecret) && !decryptedWh);

    const credentialFields = meta.fields.map((f) => {
      const rawVal = String(decryptedCreds[f.key] || '');
      return {
        key: f.key,
        label: f.label,
        placeholder: modeName === 'live' && f.livePlaceholder ? f.livePlaceholder : f.placeholder,
        secret: f.secret,
        required: f.required,
        hint: f.hint || '',
        // SECURITY: Secret values are NEVER sent back in plain text
        value: f.secret ? '' : rawVal,
        maskedValue: f.secret ? maskSecret(rawVal) : '',
        isSet: Boolean(rawVal),
      };
    });

    return {
      mode: modeName,
      configured: isSlotConfigured(cfg, modeName),
      credentialFields,
      hasWebhookSecret: Boolean(decryptedWh),
      maskedWebhookSecret: maskSecret(decryptedWh),
      credentialsUnreadable,
      lastTestAt: slot.lastTestAt || null,
      lastTestOk: slot.lastTestOk ?? null,
      lastTestMessage: slot.lastTestMessage || '',
    };
  }

  function computeTelemetry(configs) {
    const allEvents = readHealthEvents();
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    const recent24h = allEvents.filter((e) => {
      const ts = new Date(e.timestamp).getTime();
      return !Number.isNaN(ts) && ts >= cutoff;
    });

    const lastSuccessEvent = allEvents.find((e) => e.status === 'success' && e.kind !== 'test') || null;
    const lastWebhookEvent = allEvents.find((e) => e.kind === 'webhook' && e.status === 'success') || null;

    const health24h = configs.map((cfg) => {
      const rows24h = recent24h.filter((e) => e.providerName === cfg.providerName);
      const rowsAll = allEvents.filter((e) => e.providerName === cfg.providerName);
      const total = rows24h.length;
      const succeeded = rows24h.filter((e) => e.status === 'success').length;
      const failed = rows24h.filter((e) => e.status === 'failed').length;
      const fallbackTriggered = rows24h.filter((e) => e.usedFallback).length;
      const avgLatencyMs = total
        ? Math.round(rows24h.reduce((sum, r) => sum + (Number(r.latencyMs) || 0), 0) / total)
        : 0;
      const successRate = total > 0 ? Math.round((succeeded / total) * 1000) / 10 : null;
      const healthStatus =
        total === 0
          ? 'idle'
          : successRate >= 95
            ? 'healthy'
            : successRate >= 80
              ? 'degraded'
              : 'down';

      const lastSuccess = rowsAll.find((e) => e.status === 'success' && e.kind !== 'test') || null;
      const lastWebhook = rowsAll.find((e) => e.kind === 'webhook' && e.status === 'success') || null;
      const lastError = rowsAll.find((e) => e.status === 'failed' && !e.resolved) || null;

      return {
        gatewayId: cfg.id,
        providerName: cfg.providerName,
        displayName: cfg.displayName,
        isActive: Boolean(cfg.isActive),
        isFallback: Boolean(cfg.isFallback),
        total24h: total,
        succeeded24h: succeeded,
        failed24h: failed,
        fallbackTriggered,
        avgLatencyMs,
        successRate,
        healthStatus,
        lastSuccessAt: lastSuccess ? lastSuccess.timestamp : null,
        lastWebhookAt: lastWebhook ? lastWebhook.timestamp : null,
        lastErrorAt: lastError ? lastError.timestamp : null,
        lastErrorMessage: lastError ? lastError.errorMessage || 'Recent transaction failed.' : '',
      };
    });

    const recentErrors = allEvents
      .filter((e) => e.status === 'failed')
      .slice(0, 30)
      .map((e) => {
        const gw = configs.find((c) => c.providerName === e.providerName);
        return {
          id: e.id,
          kind: e.kind === 'webhook' ? 'webhook' : 'checkout',
          gatewayId: gw ? gw.id : '',
          providerName: e.providerName,
          displayName: gw ? gw.displayName : e.providerName,
          eventName: e.eventName || '',
          orderId: e.orderId || '',
          applicationId: e.applicationId || '',
          amount: Number(e.amount) || 0,
          errorCode: e.errorCode || (e.kind === 'webhook' ? 'WEBHOOK_ERROR' : 'CHECKOUT_ERROR'),
          errorMessage:
            e.errorMessage ||
            (e.kind === 'webhook'
              ? 'Webhook signature verification or payload processing failed.'
              : 'Payment initiation or transaction failed at gateway.'),
          actionableHint:
            e.actionableHint ||
            (e.kind === 'webhook'
              ? 'Verify that the Webhook Signing Secret in this portal matches your provider dashboard.'
              : 'Run Test Connection to check API credentials and ensure a Secondary Fallback gateway is enabled.'),
          retryable: e.retryable !== false,
          resolved: Boolean(e.resolved),
          retriedAt: e.retriedAt || null,
          timestamp: e.timestamp,
        };
      });

    return {
      health24h,
      recentErrors,
      unresolvedErrorCount: recentErrors.filter((e) => !e.resolved).length,
      lastSuccessTransaction: lastSuccessEvent
        ? {
            timestamp: lastSuccessEvent.timestamp,
            providerName: lastSuccessEvent.providerName,
            amount: Number(lastSuccessEvent.amount) || 0,
          }
        : null,
      lastWebhookReceived: lastWebhookEvent
        ? {
            timestamp: lastWebhookEvent.timestamp,
            providerName: lastWebhookEvent.providerName,
            eventName: lastWebhookEvent.eventName || 'verified',
          }
        : null,
    };
  }

  /** Safe admin representation: NEVER includes decrypted secrets. */
  function toAdminCard(cfg, baseUrl, healthRow) {
    const norm = normalizeGatewayRecord(cfg);
    const meta = getProviderMeta(norm.providerName, norm);
    const activeModeName = norm.isTestMode ? 'test' : 'live';
    const testEnv = buildModeEnvView(norm, 'test');
    const liveEnv = buildModeEnvView(norm, 'live');
    const activeEnv = activeModeName === 'test' ? testEnv : liveEnv;

    const configured = activeEnv.configured;
    const status = norm.isActive ? 'Active' : configured ? 'Configured' : 'Not Configured';

    // Smart connection status badge: Connected | Error | Disconnected
    let connectionStatus = 'Disconnected';
    if (activeEnv.credentialsUnreadable) {
      connectionStatus = 'Error';
    } else if (!configured) {
      connectionStatus = 'Disconnected';
    } else if (activeEnv.lastTestOk === false || (healthRow && healthRow.healthStatus === 'down')) {
      connectionStatus = 'Error';
    } else if (activeEnv.lastTestOk === true) {
      connectionStatus = 'Connected';
    }

    const receivedMap = norm.webhookEventsReceived || {};
    const webhookEventChecklist = (meta.webhookEvents || []).map((ev) => {
      const hit = receivedMap[ev.key] || null;
      return {
        key: ev.key,
        label: ev.label,
        required: Boolean(ev.required),
        receivedCount: hit ? Number(hit.count) || 0 : 0,
        lastReceivedAt: hit ? hit.lastAt || null : null,
      };
    });

    const cleanBase = String(baseUrl || process.env.BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
    return {
      id: norm.id,
      providerName: norm.providerName,
      displayName: norm.displayName,
      tagline: meta.tagline,
      brandColor: meta.brandColor,
      accentColor: meta.accentColor,
      isCustom: Boolean(norm.isCustom),
      isActive: Boolean(norm.isActive),
      isFallback: Boolean(norm.isFallback),
      isTestMode: Boolean(norm.isTestMode),
      status,
      connectionStatus,
      configured,
      currency: norm.currency,
      autoGenerateReceipt: Boolean(norm.autoGenerateReceipt),
      credentialFields: activeEnv.credentialFields,
      hasWebhookSecret: activeEnv.hasWebhookSecret,
      maskedWebhookSecret: activeEnv.maskedWebhookSecret,
      credentialsUnreadable: activeEnv.credentialsUnreadable,
      // The public payment page collects money through Manual UPI and Razorpay; the other API gateways have no checkout there yet
      publicCheckoutConnected: Boolean(norm.isCustom || norm.providerName === 'manual_upi' || norm.providerName === 'razorpay'),
      environments: {
        test: testEnv,
        live: liveEnv,
      },
      webhookUrl: `${cleanBase}/api/webhooks/${encodeURIComponent(norm.providerName)}`,
      webhookSignatureHeader: meta.webhookSignatureHeader || 'x-webhook-signature',
      webhookInstructions: meta.webhookInstructions,
      webhookEventChecklist,
      convenienceFeeBearer: norm.convenienceFeeBearer === 'USER' ? 'USER' : 'SCHOOL',
      convenienceFeeType: norm.convenienceFeeType === 'FLAT' ? 'FLAT' : 'PERCENT',
      convenienceFeePercent: Number(norm.convenienceFeePercent || 0),
      convenienceFeeFlat: Number(norm.convenienceFeeFlat || 0),
      customMeta: norm.customMeta || null,
      lastTestAt: activeEnv.lastTestAt,
      lastTestOk: activeEnv.lastTestOk,
      lastTestMessage: activeEnv.lastTestMessage,
      lastSuccessAt: healthRow ? healthRow.lastSuccessAt : null,
      lastWebhookAt: healthRow ? healthRow.lastWebhookAt : null,
      lastErrorMessage: healthRow ? healthRow.lastErrorMessage : '',
      updatedBy: norm.updatedBy || '',
      updatedAt: norm.updatedAt || null,
    };
  }

  function getAdminDashboard(baseUrl) {
    const configs = readConfigs();
    const telemetry = computeTelemetry(configs);
    const gateways = configs.map((c) => {
      const h = telemetry.health24h.find((row) => row.gatewayId === c.id);
      return toAdminCard(c, baseUrl, h);
    });
    const active = gateways.find((g) => g.isActive) || null;
    const fallback = gateways.find((g) => g.isFallback) || null;
    return {
      activeGatewayId: active ? active.id : null,
      fallbackGatewayId: fallback ? fallback.id : null,
      encryptionAlgorithm: 'AES-256-GCM',
      encryptionKeySource: cryptoHelper.getEncryptionSource(),
      encryptionKeyWarning: cryptoHelper.getKeyWarning(),
      cacheTtlSeconds: Math.round(CACHE_TTL_MS / 1000),
      supportedCurrencies: SUPPORTED_CURRENCIES,
      gateways,
      health24h: telemetry.health24h,
      recentErrors: telemetry.recentErrors,
      unresolvedErrorCount: telemetry.unresolvedErrorCount,
      lastSuccessTransaction: telemetry.lastSuccessTransaction,
      lastWebhookReceived: telemetry.lastWebhookReceived,
    };
  }

  /** Save gateway configuration (encrypting Test and Live secrets separately with AES-256-GCM). */
  function updateGateway(id, body, actorName, baseUrl) {
    const schemaError = validateGatewayUpdateBody(body);
    if (schemaError) return { error: schemaError, status: 400 };
    const configs = readConfigs().map((c) => normalizeGatewayRecord(c));
    const idx = configs.findIndex((c) => c.id === id || c.providerName === id);
    if (idx === -1) return { error: 'Payment gateway not found.', status: 404 };

    const prev = configs[idx];
    const meta = getProviderMeta(prev.providerName, prev);
    const changes = [];
    const beforeSnap = {
      isActive: Boolean(prev.isActive),
      isFallback: Boolean(prev.isFallback),
      isTestMode: Boolean(prev.isTestMode),
      currency: prev.currency,
      autoGenerateReceipt: Boolean(prev.autoGenerateReceipt),
      convenienceFeeBearer: prev.convenienceFeeBearer,
      convenienceFeeType: prev.convenienceFeeType,
      convenienceFeePercent: prev.convenienceFeePercent,
      convenienceFeeFlat: prev.convenienceFeeFlat,
    };

    if (prev.isCustom && typeof body.displayName === 'string' && body.displayName.trim()) {
      const cleanName = body.displayName.trim().slice(0, 60);
      if (cleanName !== prev.displayName) {
        prev.displayName = cleanName;
        changes.push('displayName');
      }
    }

    // Environment Mode Switch (Test <-> Live)
    if (body.isTestMode !== undefined && !(prev.providerName === 'manual_upi' || prev.isCustom)) {
      const nextTest = Boolean(body.isTestMode);
      if (nextTest !== Boolean(prev.isTestMode)) {
        changes.push(`Mode (${prev.isTestMode ? 'Test' : 'Live'} → ${nextTest ? 'Test' : 'Live'})`);
      }
      prev.isTestMode = nextTest;
    }

    // Determine which environment vault(s) are being updated
    const targetMode =
      body.credentialMode === 'test' || body.credentialMode === 'live'
        ? body.credentialMode
        : prev.isTestMode
          ? 'test'
          : 'live';

    const applyModeUpdate = (modeName, credsPayload, whSecretPayload) => {
      const slot = { ...(prev.modeConfigs[modeName] || emptyModeSlot()) };
      const existingCreds = cryptoHelper.decryptJson(slot.credentials);
      const nextCreds = { ...existingCreds };
      const modeLabel = modeName === 'test' ? 'Test' : 'Live';
      const changesBefore = changes.length;

      if (credsPayload && typeof credsPayload === 'object') {
        for (const f of meta.fields) {
          if (!(f.key in credsPayload)) continue;
          const incoming = String(credsPayload[f.key] == null ? '' : credsPayload[f.key]).trim();
          if (f.secret) {
            if (!incoming) continue; // Blank means keep existing encrypted secret
            if (incoming.length > 300) return { error: `${f.label} (${modeLabel}) is too long.`, status: 400 };
            nextCreds[f.key] = incoming;
            changes.push(`${f.label} [${modeLabel}] (encrypted secret rotated)`);
          } else {
            if (incoming.length > 200) return { error: `${f.label} (${modeLabel}) is too long.`, status: 400 };
            if (/\s/.test(incoming)) return { error: `${f.label} (${modeLabel}) must not contain spaces.`, status: 400 };
            if (!PUBLIC_KEY_CHARS.test(incoming) || /["'<>`]/.test(incoming)) {
              return { error: `${f.label} (${modeLabel}) contains characters that are not allowed.`, status: 400 };
            }
            if (incoming !== String(existingCreds[f.key] || '')) {
              changes.push(`${f.label} [${modeLabel}]`);
            }
            nextCreds[f.key] = incoming;
          }
        }
        slot.credentials = Object.keys(nextCreds).length > 0 ? cryptoHelper.encryptJson(nextCreds) : '';
      }

      // Environment prefix guard — prevents pasting Test keys into Live mode or vice versa
      if (prev.providerName === 'razorpay' || prev.providerName === 'stripe') {
        const keyField = prev.providerName === 'razorpay' ? 'apiKey' : 'publishableKey';
        const key = String(nextCreds[keyField] || '');
        const want =
          prev.providerName === 'razorpay'
            ? modeName === 'test'
              ? 'rzp_test_'
              : 'rzp_live_'
            : modeName === 'test'
              ? 'pk_test_'
              : 'pk_live_';
        if (key && !key.startsWith(want)) {
          return {
            error: `${meta.fields.find((f) => f.key === keyField).label} must start with "${want}" in ${modeLabel} mode.`,
            status: 400,
          };
        }
        if (prev.providerName === 'stripe') {
          const sk = String(nextCreds.apiSecret || '');
          const wantSk = modeName === 'test' ? 'sk_test_' : 'sk_live_';
          const wantRk = modeName === 'test' ? 'rk_test_' : 'rk_live_';
          if (sk && !sk.startsWith(wantSk) && !sk.startsWith(wantRk)) {
            return {
              error: `Stripe Secret Key must start with "${wantSk}" in ${modeLabel} mode.`,
              status: 400,
            };
          }
        }
      }
      if (prev.providerName === 'phonepe' && nextCreds.saltIndex && !/^\d+$/.test(String(nextCreds.saltIndex))) {
        return { error: `PhonePe Salt Index (${modeLabel}) must be a positive number (e.g. 1).`, status: 400 };
      }

      if (typeof whSecretPayload === 'string' && whSecretPayload.trim()) {
        if (whSecretPayload.trim().length > 300) {
          return { error: `Webhook Secret (${modeLabel}) is too long.`, status: 400 };
        }
        slot.webhookSecret = cryptoHelper.encryptText(whSecretPayload.trim());
        changes.push(`Webhook Secret [${modeLabel}] (encrypted)`);
      }

      // New keys have not been tested: never keep showing "Connected" from the previous keys
      if (changes.length > changesBefore) {
        slot.lastTestAt = null;
        slot.lastTestOk = null;
        slot.lastTestMessage = 'Keys changed. Run Test Connection to check them.';
      }

      prev.modeConfigs[modeName] = slot;
      return null;
    };

    // Support both per-environment `environments` object AND legacy single `credentials`/`webhookSecret`
    if (body.environments && typeof body.environments === 'object') {
      for (const modeName of ['test', 'live']) {
        const envPatch = body.environments[modeName];
        if (!envPatch || typeof envPatch !== 'object') continue;
        const err = applyModeUpdate(modeName, envPatch.credentials, envPatch.webhookSecret);
        if (err) return err;
      }
    } else if (body.credentials || body.webhookSecret) {
      const err = applyModeUpdate(targetMode, body.credentials, body.webhookSecret);
      if (err) return err;
    }

    // Sync top-level legacy mirrors to active mode
    const activeSlot = prev.modeConfigs[prev.isTestMode ? 'test' : 'live'];
    prev.credentials = activeSlot.credentials;
    prev.webhookSecret = activeSlot.webhookSecret;

    // Currency & Auto-Receipt settings
    if (body.currency !== undefined) {
      const cur = String(body.currency || '').trim().toUpperCase();
      if (!SUPPORTED_CURRENCIES.includes(cur)) {
        return { error: `Unsupported currency "${cur}". Allowed: ${SUPPORTED_CURRENCIES.join(', ')}.`, status: 400 };
      }
      if (cur !== prev.currency) {
        changes.push(`Currency (${prev.currency} → ${cur})`);
        prev.currency = cur;
      }
    }
    if (body.autoGenerateReceipt !== undefined) {
      const nextAuto = Boolean(body.autoGenerateReceipt);
      if (nextAuto !== Boolean(prev.autoGenerateReceipt)) {
        changes.push(`Auto-Receipt (${nextAuto ? 'Enabled' : 'Disabled'})`);
        prev.autoGenerateReceipt = nextAuto;
      }
    }

    // Custom / Manual UPI metadata
    if (body.customMeta && typeof body.customMeta === 'object') {
      const nextCustom = {
        upiId: String(body.customMeta.upiId || '').trim(),
        payeeName: String(body.customMeta.payeeName || 'Christ Mission School, Purnea').trim().slice(0, 80),
        qrImageUrl: String(body.customMeta.qrImageUrl || '').trim().slice(0, 500),
        requireUtr: body.customMeta.requireUtr !== false,
        instructions: String(body.customMeta.instructions || '').trim().slice(0, 400),
      };
      if (nextCustom.upiId && !/^[\w.\-]{2,}@[A-Za-z0-9.\-]{2,}$/.test(nextCustom.upiId)) {
        return { error: 'Please enter a valid UPI ID (e.g. schoolname@bank).', status: 400 };
      }
      if (nextCustom.qrImageUrl && !isSafeImageUrl(nextCustom.qrImageUrl)) {
        return { error: 'QR image must be an https:// link or a picture uploaded to this website (/uploads/…).', status: 400 };
      }
      if (JSON.stringify(nextCustom) !== JSON.stringify(prev.customMeta || {})) {
        changes.push('Manual UPI / QR settings');
      }
      prev.customMeta = nextCustom;
    }

    // Convenience Fee & Bearer Settings
    if (body.convenienceFeeBearer === 'SCHOOL' || body.convenienceFeeBearer === 'USER') {
      if (body.convenienceFeeBearer !== prev.convenienceFeeBearer) {
        changes.push(`Fee Bearer (${body.convenienceFeeBearer})`);
      }
      prev.convenienceFeeBearer = body.convenienceFeeBearer;
    }
    if (body.convenienceFeeType === 'PERCENT' || body.convenienceFeeType === 'FLAT') {
      if (body.convenienceFeeType !== prev.convenienceFeeType) {
        changes.push(`Fee Structure (${body.convenienceFeeType})`);
      }
      prev.convenienceFeeType = body.convenienceFeeType;
    }
    if (body.convenienceFeePercent !== undefined) {
      const rawPct = Number(body.convenienceFeePercent);
      if (!Number.isFinite(rawPct) || rawPct < 0 || rawPct > 25) {
        return { error: 'Convenience fee percentage must be between 0% and 25%.', status: 400 };
      }
      const pct = Math.round(rawPct * 100) / 100;
      if (pct !== Number(prev.convenienceFeePercent || 0)) changes.push(`Convenience Fee (${pct}%)`);
      prev.convenienceFeePercent = pct;
    }
    if (body.convenienceFeeFlat !== undefined) {
      const rawFlat = Number(body.convenienceFeeFlat);
      if (!Number.isFinite(rawFlat) || rawFlat < 0 || rawFlat > 5000) {
        return { error: 'Flat convenience fee must be between 0 and 5,000.', status: 400 };
      }
      const flat = Math.round(rawFlat * 100) / 100;
      if (flat !== Number(prev.convenienceFeeFlat || 0)) changes.push(`Flat Fee (${prev.currency} ${flat})`);
      prev.convenienceFeeFlat = flat;
    }

    // Prevent leaving an active gateway in an unconfigured mode after switching Test <-> Live
    if (prev.isActive && !isGatewayConfigured(prev)) {
      return {
        error: `${prev.displayName} is currently active. Enter required ${prev.isTestMode ? 'Sandbox / Test' : 'Live / Production'} credentials before switching to ${prev.isTestMode ? 'Test' : 'Live'} mode.`,
        status: 400,
      };
    }

    // Primary active switch (enforces single primary active gateway)
    if (body.isActive !== undefined) {
      const wantActive = Boolean(body.isActive);
      if (wantActive && !isGatewayConfigured(prev)) {
        return {
          error: `Please enter required ${prev.isTestMode ? 'Sandbox / Test' : 'Live / Production'} credentials for ${prev.displayName} before activating it.`,
          status: 400,
        };
      }
      if (wantActive !== Boolean(prev.isActive)) {
        changes.push(wantActive ? 'Set as Primary Active Gateway' : 'Deactivated Gateway');
      }
      if (wantActive) {
        configs.forEach((c) => {
          c.isActive = c.id === prev.id;
          if (c.id === prev.id) c.isFallback = false;
        });
      } else {
        prev.isActive = false;
      }
    }

    // Secondary Fallback switch
    if (body.isFallback !== undefined) {
      const wantFallback = Boolean(body.isFallback);
      if (wantFallback && prev.isActive) {
        return { error: 'The primary active gateway cannot also be the fallback gateway.', status: 400 };
      }
      if (wantFallback && !isGatewayConfigured(prev)) {
        return { error: `Configure ${prev.displayName} before setting it as a fallback gateway.`, status: 400 };
      }
      if (wantFallback !== Boolean(prev.isFallback)) {
        changes.push(wantFallback ? 'Set as Secondary Fallback Gateway' : 'Removed as Fallback Gateway');
      }
      configs.forEach((c) => {
        if (wantFallback) c.isFallback = c.id === prev.id;
        else if (c.id === prev.id) c.isFallback = false;
      });
    }

    prev.updatedAt = new Date().toISOString();
    prev.updatedBy = actorName || 'Super Admin';
    configs[idx] = prev;
    writeConfigs(configs);

    const dashboard = getAdminDashboard(baseUrl);
    const updatedCard = dashboard.gateways.find((g) => g.id === prev.id);

    const afterSnap = {
      isActive: Boolean(prev.isActive),
      isFallback: Boolean(prev.isFallback),
      isTestMode: Boolean(prev.isTestMode),
      currency: prev.currency,
      autoGenerateReceipt: Boolean(prev.autoGenerateReceipt),
      convenienceFeeBearer: prev.convenienceFeeBearer,
      convenienceFeeType: prev.convenienceFeeType,
      convenienceFeePercent: prev.convenienceFeePercent,
      convenienceFeeFlat: prev.convenienceFeeFlat,
    };

    return {
      gateway: updatedCard,
      dashboard,
      changes,
      before: beforeSnap,
      after: afterSnap,
    };
  }

  function createCustomUpiGateway(body, actorName, baseUrl) {
    const schemaError = validateCustomUpiBody(body);
    if (schemaError) return { error: schemaError, status: 400 };
    const displayName = String(body.displayName || '').trim().slice(0, 60);
    const upiId = String(body.upiId || '').trim();
    if (!displayName) return { error: 'Gateway display name is required.', status: 400 };
    if (!/^[\w.\-]{2,}@[A-Za-z0-9.\-]{2,}$/.test(upiId)) {
      return { error: 'Enter a valid UPI ID (e.g., schoolname@bank).', status: 400 };
    }
    if (body.qrImageUrl && !isSafeImageUrl(String(body.qrImageUrl).trim())) {
      return { error: 'QR image must be an https:// link or a picture uploaded to this website (/uploads/…).', status: 400 };
    }

    const configs = readConfigs().map((c) => normalizeGatewayRecord(c));
    const slug = `custom_upi_${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    const created = normalizeGatewayRecord({
      id: `gw-${slug}`,
      providerName: slug,
      displayName,
      isCustom: true,
      isActive: Boolean(body.setAsActive),
      isFallback: !body.setAsActive && Boolean(body.setAsFallback),
      isTestMode: false,
      currency: SUPPORTED_CURRENCIES.includes(body.currency) ? body.currency : 'INR',
      autoGenerateReceipt: body.autoGenerateReceipt !== false,
      convenienceFeeBearer: body.convenienceFeeBearer === 'USER' ? 'USER' : 'SCHOOL',
      convenienceFeeType: body.convenienceFeeType === 'FLAT' ? 'FLAT' : 'PERCENT',
      convenienceFeePercent: Math.min(25, Math.max(0, Number(body.convenienceFeePercent) || 0)),
      convenienceFeeFlat: Math.min(5000, Math.max(0, Number(body.convenienceFeeFlat) || 0)),
      customMeta: {
        upiId,
        payeeName: String(body.payeeName || 'Christ Mission School, Purnea').trim().slice(0, 80),
        qrImageUrl: String(body.qrImageUrl || '').trim().slice(0, 500),
        requireUtr: body.requireUtr !== false,
        instructions: String(
          body.instructions ||
            `Scan the QR code or transfer directly to ${upiId}, then enter your 12-digit UTR / Reference ID.`
        )
          .trim()
          .slice(0, 400),
      },
      lastTestAt: now,
      lastTestOk: true,
      lastTestMessage: 'Custom UPI ID validated.',
      updatedBy: actorName || 'Super Admin',
      updatedAt: now,
    });

    if (created.isActive) {
      configs.forEach((c) => {
        c.isActive = false;
      });
    }
    if (created.isFallback) {
      configs.forEach((c) => {
        c.isFallback = false;
      });
    }
    configs.push(created);
    writeConfigs(configs);

    const dashboard = getAdminDashboard(baseUrl);
    return {
      gateway: dashboard.gateways.find((g) => g.id === created.id),
      dashboard,
    };
  }

  function deleteCustomGateway(id, baseUrl) {
    const configs = readConfigs();
    const target = configs.find((c) => c.id === id);
    if (!target) return { error: 'Gateway not found.', status: 404 };
    if (!target.isCustom || target.id === 'gw-manual-upi') {
      return { error: 'Built-in payment gateways cannot be deleted.', status: 400 };
    }
    if (target.isActive) {
      return { error: 'Deactivate or switch to another primary gateway before deleting this one.', status: 400 };
    }
    const next = configs.filter((c) => c.id !== id);
    writeConfigs(next);
    return { deletedName: target.displayName, dashboard: getAdminDashboard(baseUrl) };
  }

  /**
   * Tests credentials for the specified (or active) environment mode WITHOUT clobbering the other mode's vault.
   * Properly honors cleared non-secret fields in draftBody instead of silently reusing stale keys.
   */
  async function testGatewayConnection(id, draftBody = null) {
    if (draftBody !== null) {
      const schemaError = validateGatewayUpdateBody(draftBody);
      if (schemaError) return { error: schemaError, status: 400 };
    }
    const configs = readConfigs().map((c) => normalizeGatewayRecord(c));
    const idx = configs.findIndex((c) => c.id === id || c.providerName === id);
    if (idx === -1) return { error: 'Gateway not found.', status: 404 };

    const cfg = { ...configs[idx] };
    const meta = getProviderMeta(cfg.providerName, cfg);
    const testMode =
      draftBody && draftBody.isTestMode !== undefined ? Boolean(draftBody.isTestMode) : Boolean(cfg.isTestMode);
    cfg.isTestMode = testMode;
    const modeName = testMode ? 'test' : 'live';
    const slot = (cfg.modeConfigs && cfg.modeConfigs[modeName]) || emptyModeSlot();

    const savedCreds = cryptoHelper.decryptJson(slot.credentials);
    const testCreds = { ...savedCreds };
    let testWebhookSecret = cryptoHelper.decryptText(slot.webhookSecret);

    let hasDraftCredOverrides = false;
    if (draftBody && typeof draftBody === 'object') {
      const draftEnv =
        draftBody.environments && draftBody.environments[modeName]
          ? draftBody.environments[modeName]
          : null;
      const incomingCreds = (draftEnv && draftEnv.credentials) || draftBody.credentials;
      if (incomingCreds && typeof incomingCreds === 'object') {
        for (const f of meta.fields) {
          if (!(f.key in incomingCreds)) continue;
          const val = String(incomingCreds[f.key] == null ? '' : incomingCreds[f.key]).trim();
          if (f.secret) {
            // Blank secret in draft keeps saved secret for THAT mode only
            if (val) {
              testCreds[f.key] = val;
              hasDraftCredOverrides = true;
            }
          } else {
            // Non-secret field cleared in form must test as cleared (fixes false-positive bug!)
            if (val !== String(savedCreds[f.key] || '').trim()) {
              hasDraftCredOverrides = true;
            }
            testCreds[f.key] = val;
          }
        }
      }
      const incomingWh = (draftEnv && draftEnv.webhookSecret) || draftBody.webhookSecret;
      if (typeof incomingWh === 'string' && incomingWh.trim()) {
        testWebhookSecret = incomingWh.trim();
        hasDraftCredOverrides = true;
      }
      if (draftBody.customMeta && typeof draftBody.customMeta === 'object') {
        if (JSON.stringify(draftBody.customMeta) !== JSON.stringify(cfg.customMeta || {})) {
          hasDraftCredOverrides = true;
        }
        cfg.customMeta = { ...(cfg.customMeta || {}), ...draftBody.customMeta };
      }
      if (draftBody.currency && SUPPORTED_CURRENCIES.includes(String(draftBody.currency).toUpperCase())) {
        cfg.currency = String(draftBody.currency).toUpperCase();
      }
      if (draftBody.autoGenerateReceipt !== undefined) {
        cfg.autoGenerateReceipt = Boolean(draftBody.autoGenerateReceipt);
      }
      if (draftBody.convenienceFeeBearer !== undefined) cfg.convenienceFeeBearer = draftBody.convenienceFeeBearer === 'USER' ? 'USER' : 'SCHOOL';
      if (draftBody.convenienceFeeType !== undefined) cfg.convenienceFeeType = draftBody.convenienceFeeType === 'FLAT' ? 'FLAT' : 'PERCENT';
      if (draftBody.convenienceFeePercent !== undefined) cfg.convenienceFeePercent = Number(draftBody.convenienceFeePercent) || 0;
      if (draftBody.convenienceFeeFlat !== undefined) cfg.convenienceFeeFlat = Number(draftBody.convenienceFeeFlat) || 0;
    }

    const adapter = createGatewayAdapter(cfg, testCreds, testWebhookSecret, { requester: engineOptions.requester });
    const result = await adapter.testConnection();
    const testedAt = new Date().toISOString();

    // Persist test status ONLY when testing saved credentials (never let an unsaved mistyped draft mark a healthy gateway as Error)
    if (!hasDraftCredOverrides) {
      invalidateCache();
      const latest = readConfigs().map((c) => normalizeGatewayRecord(c));
      const li = latest.findIndex((c) => c.id === cfg.id);
      if (li !== -1) {
        const targetSlot = { ...(latest[li].modeConfigs[modeName] || emptyModeSlot()) };
        targetSlot.lastTestAt = testedAt;
        targetSlot.lastTestOk = result.ok;
        targetSlot.lastTestMessage = result.summary;
        latest[li].modeConfigs[modeName] = targetSlot;
        if ((latest[li].isTestMode ? 'test' : 'live') === modeName) {
          latest[li].lastTestAt = testedAt;
          latest[li].lastTestOk = result.ok;
          latest[li].lastTestMessage = result.summary;
        }
        writeConfigs(latest);
      }
    }

    return {
      ...result,
      testedAt,
      // false: the test used unsaved values, so the saved status was left unchanged
      persisted: !hasDraftCredOverrides,
      providerName: cfg.providerName,
      displayName: cfg.displayName,
      mode: modeName,
    };
  }

  /**
   * Webhook Signature Verification Utility (Simulate signed test OR verify pasted custom payload + signature).
   */
  function testWebhookSignature(id, body = {}) {
    const schemaError = validateWebhookTestBody(body || {});
    if (schemaError) return { error: schemaError, status: 400 };
    const configs = readConfigs().map((c) => normalizeGatewayRecord(c));
    const cfg = configs.find((c) => c.id === id || c.providerName === id);
    if (!cfg) return { error: 'Gateway not found.', status: 404 };
    if (cfg.providerName === 'manual_upi' || cfg.isCustom) {
      return { error: 'Manual UPI gateways do not use external webhooks.', status: 400 };
    }

    const modeName =
      body.isTestMode !== undefined ? (body.isTestMode ? 'test' : 'live') : cfg.isTestMode ? 'test' : 'live';
    const slot = (cfg.modeConfigs && cfg.modeConfigs[modeName]) || emptyModeSlot();
    const creds = cryptoHelper.decryptJson(slot.credentials);
    let whSecret = cryptoHelper.decryptText(slot.webhookSecret);

    if (typeof body.draftWebhookSecret === 'string' && body.draftWebhookSecret.trim()) {
      whSecret = body.draftWebhookSecret.trim();
    }
    if (body.draftSaltKey && typeof body.draftSaltKey === 'string' && body.draftSaltKey.trim()) {
      creds.apiSecret = body.draftSaltKey.trim();
    }
    if (body.draftSaltIndex && typeof body.draftSaltIndex === 'string' && body.draftSaltIndex.trim()) {
      creds.saltIndex = body.draftSaltIndex.trim();
    }

    const adapter = createGatewayAdapter({ ...cfg, isTestMode: modeName === 'test' }, creds, whSecret);
    const meta = getProviderMeta(cfg.providerName, cfg);
    const start = Date.now();

    if (body.action === 'verify') {
      const rawPayload = typeof body.rawPayload === 'string' ? body.rawPayload : '';
      const signatureHeader = String(body.signatureHeader || '').trim();
      const extraHeaders = {};
      if (body.timestampHeader) extraHeaders['x-webhook-timestamp'] = String(body.timestampHeader).trim();
      if (!rawPayload) return { error: 'Paste a raw webhook JSON payload to verify.', status: 400 };
      const res = adapter.verifyWebhookSignature(rawPayload, signatureHeader, extraHeaders);
      const effectiveOk = res.ok && res.reason !== 'No webhook secret configured';
      return {
        ok: effectiveOk,
        mode: modeName,
        action: 'verify',
        providerName: cfg.providerName,
        displayName: cfg.displayName,
        headerName: meta.webhookSignatureHeader || 'x-webhook-signature',
        reason:
          res.reason === 'No webhook secret configured'
            ? 'Webhook signing secret is not configured for this environment yet.'
            : res.reason,
        latencyMs: Date.now() - start,
        testedAt: new Date().toISOString(),
      };
    }

    // Default: simulate a properly signed test webhook end-to-end
    const env = adapter.buildTestWebhookEnvelope();
    if (env.error) {
      return {
        ok: false,
        mode: modeName,
        action: 'simulate',
        providerName: cfg.providerName,
        displayName: cfg.displayName,
        headerName: meta.webhookSignatureHeader || 'x-webhook-signature',
        reason: env.error,
        latencyMs: Date.now() - start,
        testedAt: new Date().toISOString(),
      };
    }
    const verifyRes = adapter.verifyWebhookSignature(env.rawBody, env.signatureHeader, env.headers);
    return {
      ok: Boolean(verifyRes.ok),
      mode: modeName,
      action: 'simulate',
      providerName: cfg.providerName,
      displayName: cfg.displayName,
      eventName: env.eventName,
      headerName: env.headerName,
      signaturePreview: `${env.signatureHeader.slice(0, 14)}…${env.signatureHeader.slice(-6)}`,
      reason: verifyRes.reason,
      latencyMs: Date.now() - start,
      testedAt: new Date().toISOString(),
    };
  }

  /** Safe retry / re-verification for a logged payment or webhook error entry. */
  async function retryErrorLog(errorId, baseUrl) {
    const events = readHealthEvents();
    const idx = events.findIndex((e) => e.id === errorId);
    if (idx === -1) return { error: 'Error log entry not found.', status: 404 };

    const target = events[idx];
    const configs = readConfigs();
    const gw = configs.find((c) => c.providerName === target.providerName);
    if (!gw) return { error: `Gateway "${target.providerName}" not found.`, status: 404 };

    let checkOk = false;
    let detail = '';

    if (target.kind === 'webhook') {
      const whRes = testWebhookSignature(gw.id, { action: 'simulate' });
      checkOk = Boolean(whRes.ok);
      detail = whRes.reason || (checkOk ? 'Webhook signature verification passed.' : 'Webhook verification failed.');
    } else {
      const connRes = await testGatewayConnection(gw.id, null);
      checkOk = Boolean(connRes.ok);
      detail = connRes.summary || (checkOk ? 'Gateway connection healthy.' : 'Gateway check failed.');
    }

    const refreshed = readHealthEvents();
    const rIdx = refreshed.findIndex((e) => e.id === errorId);
    if (rIdx !== -1) {
      refreshed[rIdx] = {
        ...refreshed[rIdx],
        retriedAt: new Date().toISOString(),
        resolved: checkOk ? true : Boolean(refreshed[rIdx].resolved),
      };
      writeHealthEvents(refreshed);
    }

    return {
      ok: checkOk,
      gatewayName: gw.displayName,
      kind: target.kind || 'checkout',
      detail,
      dashboard: getAdminDashboard(baseUrl),
    };
  }

  /** Dynamic Checkout Initiation with automatic Secondary Fallback */
  async function initiatePayment(txInput) {
    const configs = readConfigs();
    const primary = configs.find((c) => c.isActive && isGatewayConfigured(c)) || null;
    const fallback = configs.find((c) => c.isFallback && !c.isActive && isGatewayConfigured(c)) || null;

    if (!primary && !fallback) {
      throw Object.assign(new Error('No active payment gateway is configured by the Super Admin.'), {
        status: 503,
      });
    }

    const tryOrder = async (cfg, usedFallback) => {
      const modeName = cfg.isTestMode ? 'test' : 'live';
      const slot = (cfg.modeConfigs && cfg.modeConfigs[modeName]) || emptyModeSlot();
      const creds = cryptoHelper.decryptJson(slot.credentials);
      const wh = cryptoHelper.decryptText(slot.webhookSecret);
      const adapter = createGatewayAdapter(cfg, creds, wh);
      try {
        const res = await adapter.createOrder(txInput);
        recordTransactionEvent({
          kind: 'checkout',
          providerName: cfg.providerName,
          status: 'success',
          amount: res.feeBreakdown.totalAmount,
          latencyMs: res.latencyMs,
          usedFallback,
          orderId: res.orderId,
          applicationId: txInput.applicationId || '',
        });
        return { ...res, usedFallback };
      } catch (err) {
        recordTransactionEvent({
          kind: 'checkout',
          providerName: cfg.providerName,
          status: 'failed',
          amount: Number(txInput.amount) || 0,
          latencyMs: 1200,
          usedFallback,
          orderId: txInput.orderId || '',
          applicationId: txInput.applicationId || '',
          errorCode: 'INITIATE_FAILED',
          errorMessage: err.message || 'Gateway checkout initiation failed.',
          actionableHint: `Check ${cfg.displayName} ${modeName === 'test' ? 'Sandbox' : 'Live'} credentials and run Test Connection.`,
          retryable: true,
        });
        throw err;
      }
    };

    if (primary) {
      try {
        return await tryOrder(primary, false);
      } catch (primaryErr) {
        if (fallback) {
          console.warn(
            `Primary gateway "${primary.providerName}" failed (${primaryErr.message}). Failing over to "${fallback.providerName}".`
          );
          return await tryOrder(fallback, true);
        }
        throw primaryErr;
      }
    }
    return await tryOrder(fallback, true);
  }

  function verifyWebhook(providerName, rawBody, signatureHeader, headers) {
    const configs = readConfigs();
    const cfg = configs.find((c) => c.providerName === providerName);
    if (!cfg) return { ok: false, status: 404, reason: 'Unknown gateway provider' };
    if (cfg.isCustom || cfg.providerName === 'manual_upi') {
      return { ok: false, status: 400, reason: 'Manual UPI gateways do not accept webhooks', gateway: cfg };
    }
    const verifyWithMode = (modeName) => {
      const slot = (cfg.modeConfigs && cfg.modeConfigs[modeName]) || emptyModeSlot();
      const creds = cryptoHelper.decryptJson(slot.credentials);
      const wh = cryptoHelper.decryptText(slot.webhookSecret);
      const adapter = createGatewayAdapter({ ...cfg, isTestMode: modeName === 'test' }, creds, wh);
      return { ...adapter.verifyWebhookSignature(rawBody, signatureHeader, headers || {}), verifiedMode: modeName };
    };
    const currentMode = cfg.isTestMode ? 'test' : 'live';
    const first = verifyWithMode(currentMode);
    if (first.ok && first.reason !== 'No webhook secret configured') return { ...first, gateway: cfg };
    // A payment started before a Test <-> Live switch is signed with the other environment's secret
    const otherMode = currentMode === 'test' ? 'live' : 'test';
    const second = verifyWithMode(otherMode);
    if (second.ok && second.reason !== 'No webhook secret configured') return { ...second, gateway: cfg };
    return { ...first, gateway: cfg };
  }

  /* ---------------------------------------------------------------- Razorpay Standard Checkout */

  const razorpayHttp = engineOptions.razorpayHttp || httpsJson;

  /** The Razorpay gateway when it is switched on (primary or fallback) and has keys for its current mode. */
  function getRazorpayCheckoutGateway() {
    const cfg = readConfigs().find((c) => c.providerName === 'razorpay');
    if (!cfg || (!cfg.isActive && !cfg.isFallback) || !isGatewayConfigured(cfg)) return null;
    return cfg;
  }

  function razorpayCreds(cfg, modeName) {
    const slot = (cfg.modeConfigs && cfg.modeConfigs[modeName]) || emptyModeSlot();
    const creds = cryptoHelper.decryptJson(slot.credentials);
    return { keyId: String(creds.apiKey || '').trim(), keySecret: String(creds.apiSecret || '').trim() };
  }

  function razorpayAuth(creds) {
    return { Authorization: `Basic ${Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64')}` };
  }

  function razorpayErrorMessage(res) {
    if (res.error) return `Could not reach Razorpay (${res.error}).`;
    const desc = res.json && res.json.error && res.json.error.description;
    return `Razorpay answered HTTP ${res.status}${desc ? `: ${String(desc).slice(0, 200)}` : ''}.`;
  }

  /**
   * Creates a real Razorpay order for the given amount (the fee from the application record, never the browser).
   * Throws an Error with .status on failure.
   */
  async function createRazorpayOrder({ amount, applicationId, customerName }) {
    const cfg = getRazorpayCheckoutGateway();
    if (!cfg) throw Object.assign(new Error('Online payment is not available right now.'), { status: 503 });
    const modeName = cfg.isTestMode ? 'test' : 'live';
    const creds = razorpayCreds(cfg, modeName);
    const fee = calculateConvenienceFee(amount, cfg);
    const amountPaise = Math.round(fee.totalAmount * 100);
    if (!Number.isInteger(amountPaise) || amountPaise < 100) {
      throw Object.assign(new Error('The amount is too small for online payment.'), { status: 400 });
    }
    const start = Date.now();
    const res = await razorpayHttp({
      method: 'POST',
      host: 'api.razorpay.com',
      path: '/v1/orders',
      headers: razorpayAuth(creds),
      body: {
        amount: amountPaise,
        currency: cfg.currency || 'INR',
        receipt: `CMS-${String(applicationId).replace(/[^A-Za-z0-9-]/g, '')}`.slice(0, 40),
        notes: { applicationId: String(applicationId).slice(0, 60), purpose: 'Admission application fee' },
      },
    });
    const ok = !res.error && res.status === 200 && res.json && typeof res.json.id === 'string' && res.json.amount === amountPaise;
    recordTransactionEvent({
      kind: 'checkout',
      providerName: 'razorpay',
      status: ok ? 'success' : 'failed',
      amount: fee.totalAmount,
      latencyMs: Date.now() - start,
      orderId: ok ? res.json.id : '',
      applicationId,
      errorCode: ok ? '' : 'ORDER_CREATE_FAILED',
      errorMessage: ok ? '' : razorpayErrorMessage(res),
      actionableHint: ok ? '' : `Run Test Connection for Razorpay (${modeName === 'test' ? 'Test' : 'Live'} mode) and check the keys.`,
      retryable: !ok,
    });
    if (!ok) {
      if (res.status === 401) console.error('[payment-gateway] Razorpay rejected the saved keys while creating an order.');
      throw Object.assign(new Error('Online payment could not be started. Please try again in a minute, or pay by UPI QR.'), { status: 502 });
    }
    return {
      orderId: res.json.id,
      keyId: creds.keyId,
      amountPaise,
      currency: res.json.currency || cfg.currency || 'INR',
      mode: modeName,
      displayName: cfg.displayName,
      feeBreakdown: fee,
      customerName: String(customerName || '').slice(0, 120),
    };
  }

  /** Public key id for an existing order's mode (an order is reused when the parent taps Pay again). */
  function getRazorpayKeyId(modeName) {
    const cfg = readConfigs().find((c) => c.providerName === 'razorpay');
    if (!cfg) return '';
    return razorpayCreds(cfg, modeName === 'live' ? 'live' : 'test').keyId;
  }

  /** Checks the signature Razorpay Checkout hands to the browser: HMAC-SHA256("order_id|payment_id", key_secret). */
  function verifyRazorpayCheckoutSignature({ orderId, paymentId, signature, mode }) {
    const cfg = readConfigs().find((c) => c.providerName === 'razorpay');
    if (!cfg) return false;
    const creds = razorpayCreds(cfg, mode === 'live' ? 'live' : 'test');
    if (!creds.keySecret || !orderId || !paymentId || !signature) return false;
    const expected = crypto.createHmac('sha256', creds.keySecret).update(`${orderId}|${paymentId}`).digest('hex');
    return safeTimingEqual(String(signature).toLowerCase(), expected);
  }

  /** Reads the payment from Razorpay itself, so the browser's word is never trusted. Resolves { payment } or { error }. */
  async function fetchRazorpayPayment(paymentId, mode) {
    const cfg = readConfigs().find((c) => c.providerName === 'razorpay');
    if (!cfg) return { error: 'Razorpay is not configured.' };
    if (!/^pay_[A-Za-z0-9]{6,40}$/.test(String(paymentId))) return { error: 'Invalid Razorpay payment id.' };
    const creds = razorpayCreds(cfg, mode === 'live' ? 'live' : 'test');
    const res = await razorpayHttp({
      method: 'GET',
      host: 'api.razorpay.com',
      path: `/v1/payments/${encodeURIComponent(paymentId)}`,
      headers: razorpayAuth(creds),
    });
    if (res.error || res.status !== 200 || !res.json || res.json.id !== paymentId) {
      return { error: razorpayErrorMessage(res) };
    }
    return { payment: res.json };
  }

  function getPublicCheckoutMeta() {
    const configs = readConfigs();
    const active = configs.find((c) => c.isActive && isGatewayConfigured(c)) || null;
    const fallback = configs.find((c) => c.isFallback && !c.isActive && isGatewayConfigured(c)) || null;
    const isUpi = (c) => Boolean(c && (c.isCustom || c.providerName === 'manual_upi'));
    const upiGateway = [active, fallback].find(isUpi) || null;
    const upi = upiGateway ? upiGateway.customMeta : null;
    const rzp = getRazorpayCheckoutGateway();
    const onlineCheckout = rzp
      ? {
          provider: 'razorpay',
          displayName: rzp.displayName,
          testMode: Boolean(rzp.isTestMode),
          currency: rzp.currency || 'INR',
          convenienceFeeBearer: rzp.convenienceFeeBearer === 'USER' ? 'USER' : 'SCHOOL',
          convenienceFeeType: rzp.convenienceFeeType === 'FLAT' ? 'FLAT' : 'PERCENT',
          convenienceFeePercent: Number(rzp.convenienceFeePercent || 0),
          convenienceFeeFlat: Number(rzp.convenienceFeeFlat || 0),
        }
      : null;
    if (!active) {
      return {
        upi,
        onlineCheckout,
        active: null,
        fallback: fallback ? { providerName: fallback.providerName, displayName: fallback.displayName } : null,
      };
    }
    return {
      upi,
      onlineCheckout,
      active: {
        providerName: active.providerName,
        displayName: active.displayName,
        isTestMode: Boolean(active.isTestMode),
        isCustom: Boolean(active.isCustom),
        currency: active.currency || 'INR',
        autoGenerateReceipt: active.autoGenerateReceipt !== false,
        convenienceFeeBearer: active.convenienceFeeBearer,
        convenienceFeeType: active.convenienceFeeType,
        convenienceFeePercent: Number(active.convenienceFeePercent || 0),
        convenienceFeeFlat: Number(active.convenienceFeeFlat || 0),
        customMeta: active.isCustom || active.providerName === 'manual_upi' ? active.customMeta : null,
      },
      fallback: fallback
        ? { providerName: fallback.providerName, displayName: fallback.displayName }
        : null,
    };
  }

  return {
    getAdminDashboard,
    updateGateway,
    createCustomUpiGateway,
    deleteCustomGateway,
    testGatewayConnection,
    testWebhookSignature,
    retryErrorLog,
    initiatePayment,
    verifyWebhook,
    recordTransactionEvent,
    recordWebhookEventReceived,
    getPublicCheckoutMeta,
    getRazorpayCheckoutGateway,
    createRazorpayOrder,
    getRazorpayKeyId,
    verifyRazorpayCheckoutSignature,
    fetchRazorpayPayment,
    invalidateCache,
    calculateConvenienceFee,
  };
}

module.exports = {
  GATEWAY_CATALOG,
  validateGatewayUpdateBody,
  verifyProviderCredentials,
  SUPPORTED_CURRENCIES,
  createCryptoHelper,
  createGatewayEngine,
  calculateConvenienceFee,
  maskSecret,
};
