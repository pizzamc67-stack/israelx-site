import { getStore } from '@netlify/blobs';

const STORE_NAME = 'israelx-site-data';
const CONFIG_KEY = 'config';
const DEFAULT_PASS_HASH = '1c6def3ec1053457e601ce1f5b6e222bfd6011ace523f747c93cbec8852c1047'; // SHA-256('IsraelX2026')

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store, max-age=0',
};

export default async (req) => {
  const store = getStore({ name: STORE_NAME, consistency: 'strong' });

  if (req.method === 'GET') {
    const existing = await store.get(CONFIG_KEY, { type: 'json' });
    if (!existing) {
      return new Response(JSON.stringify({}), { status: 200, headers: JSON_HEADERS });
    }
    // Never expose the admin password hash publicly
    const { adminPasswordHash, ...publicConfig } = existing;
    return new Response(JSON.stringify(publicConfig), { status: 200, headers: JSON_HEADERS });
  }

  if (req.method === 'POST') {
    const providedHash = (req.headers.get('x-admin-hash') || '').trim();
    const existing = await store.get(CONFIG_KEY, { type: 'json' });
    const expectedHash = (existing && existing.adminPasswordHash) || DEFAULT_PASS_HASH;

    if (!providedHash || providedHash !== expectedHash) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: JSON_HEADERS,
      });
    }

    if (req.headers.get('x-verify-only') === '1') {
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
    }

    let body = {};
    try {
      body = await req.json();
    } catch {
      return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
        status: 400,
        headers: JSON_HEADERS,
      });
    }

    const nextConfig = {
      gamemodes: Array.isArray(body.gamemodes) ? body.gamemodes : (existing?.gamemodes || []),
      products: Array.isArray(body.products) ? body.products : (existing?.products || []),
      tebex: (body.tebex && typeof body.tebex === 'object') ? body.tebex : (existing?.tebex || { storeUrl: '', publicToken: '' }),
      adminPasswordHash: typeof body.adminPasswordHash === 'string' && body.adminPasswordHash.length >= 4
        ? body.adminPasswordHash
        : expectedHash,
      updatedAt: new Date().toISOString(),
    };

    await store.setJSON(CONFIG_KEY, nextConfig);
    return new Response(JSON.stringify({ ok: true, updatedAt: nextConfig.updatedAt }), {
      status: 200,
      headers: JSON_HEADERS,
    });
  }

  return new Response(JSON.stringify({ error: 'Method not allowed' }), {
    status: 405,
    headers: JSON_HEADERS,
  });
};
