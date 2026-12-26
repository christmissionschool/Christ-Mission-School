/**
 * Vercel Routing Middleware — Maintenance Mode for the public website.
 *
 * Why this exists: on www.christmissionschool.com the public pages are static files served by Vercel's CDN,
 * so the Express maintenance gate on Render never sees those requests. Routing Middleware runs BEFORE
 * Vercel's cache on every matching request, so it can enforce the flag on cached pages too.
 *
 * For each public page it asks the Render server (the single source of truth, settings.json ->
 * maintenance.enabled) at GET /api/public/maintenance-check:
 *   204 -> continue and serve the normal page
 *   503 -> serve the standalone "Site Under Maintenance" page with status 503 and Cache-Control: no-store
 * Nothing is cached here, so turning the toggle on or off in Site Settings takes effect on the next request.
 *
 * Never blocked: /admin (Super Admin / Admin portal and its login), /login, /api (auth, site settings and every
 * other API), /uploads, /assets and any static file (CSS, JS, images, fonts, favicon).
 * Signed-in admins (cms_admin_token cookie) still see the real site so they can preview it.
 *
 * If Render cannot be reached in time, the normal site is served (fail-open), so a backend outage
 * never takes the whole public website down.
 */

// Minimal typing for the environment variables Vercel provides (no @types/node in this project).
declare const process: { env: Record<string, string | undefined> };

export const config = {
  runtime: 'nodejs',
  // Coarse filter so admin, API, uploads and asset requests never invoke the middleware; isExempt() is the precise check.
  matcher: ['/((?!api|admin|uploads|assets|login).*)'],
};

const DEFAULT_BACKEND = 'https://christmissionschool-j9f4.onrender.com';
const CHECK_TIMEOUT_MS = 2500;

/** Same rules as isMaintenanceExempt() in server/control-center.js. */
function isExempt(rawPath: string): boolean {
  let p = rawPath || '/';
  try {
    p = decodeURIComponent(p);
  } catch {
    /* keep raw path */
  }
  p = p.replace(/\/+/g, '/').toLowerCase();
  if (p === '/api' || p.startsWith('/api/')) return true;
  if (p === '/admin' || p.startsWith('/admin/')) return true;
  if (p === '/login' || p.startsWith('/login/')) return true;
  if (p.startsWith('/uploads/') || p.startsWith('/assets/')) return true;
  const last = p.split('/').pop() || '';
  const dot = last.lastIndexOf('.');
  if (dot <= 0) return false; // "/", "/about", "/admission-status" are pages
  const ext = last.slice(dot);
  return ext !== '.html' && ext !== '.htm';
}

/** Equivalent of next() from @vercel/functions: continue to the normal (possibly cached) response. */
function continueRequest(): Response {
  return new Response(null, { headers: { 'x-middleware-next': '1' } });
}

export default async function middleware(request: Request): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return continueRequest();
  const url = new URL(request.url);
  if (isExempt(url.pathname)) return continueRequest();

  const backend = (process.env.MAINTENANCE_CHECK_ORIGIN || DEFAULT_BACKEND).replace(/\/+$/, '');
  const headers: Record<string, string> = { accept: 'text/html' };
  const secret = process.env.RENDER_ORIGIN_SECRET;
  if (secret) headers['x-cms-origin-secret'] = secret;
  // Forward only the admin session cookie, so signed-in admins can preview the site during maintenance
  const cookie = request.headers.get('cookie') || '';
  const token = cookie.split(';').map((c) => c.trim()).find((c) => c.startsWith('cms_admin_token='));
  if (token) headers.cookie = token;

  let res: Response;
  try {
    res = await fetch(`${backend}/api/public/maintenance-check`, {
      headers,
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    });
  } catch (err) {
    console.warn('[maintenance] check failed, serving the normal site:', (err as Error).message);
    return continueRequest();
  }

  if (res.status !== 503) return continueRequest(); // 204 (off / admin) or anything unexpected -> normal site

  const html = await res.text();
  return new Response(request.method === 'HEAD' ? null : html, {
    status: 503,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      'CDN-Cache-Control': 'no-store',
      'Vercel-CDN-Cache-Control': 'no-store',
      'Retry-After': res.headers.get('retry-after') || '600',
      'X-Robots-Tag': 'noindex',
    },
  });
}
