// Post-deployment smoke test. Usage: API_BASE_URL='https://.../prod' node scripts/smoke-test.mjs
// Optional: ID_TOKEN='<Cognito id token>' to also test authenticated order history.
const base = process.env.API_BASE_URL?.replace(/\/$/, '');
if (!base) throw new Error('Set API_BASE_URL');
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); if (!ok) failed++; };

const products = await fetch(`${base}/products`);
const data = await products.json().catch(() => ({}));
check('GET /products is public and returns a list', products.ok && Array.isArray(data.products), `status=${products.status} products=${data.products?.length ?? 'n/a'}`);
check('GET /products returns CORS header', products.headers.get('access-control-allow-origin') === '*');
if (Array.isArray(data.products) && data.products.length === 0) console.log('WARN  catalogue is empty: run scripts/seed-products.mjs');

const preflight = await fetch(`${base}/orders`, { method: 'OPTIONS', headers: { Origin: 'https://example.cloudfront.net', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization,content-type' } });
check('OPTIONS /orders preflight succeeds without a token', preflight.ok, `status=${preflight.status}`);

const anon = await fetch(`${base}/orders`);
check('GET /orders rejects anonymous callers', anon.status === 401, `status=${anon.status}`);
check('401 response still carries CORS header', anon.headers.get('access-control-allow-origin') === '*');

const anonPost = await fetch(`${base}/orders`, { method: 'POST', body: '{}' });
check('POST /orders rejects anonymous callers', anonPost.status === 401, `status=${anonPost.status}`);

const admin = await fetch(`${base}/admin/products`, { method: 'POST', body: '{}' });
check('POST /admin/products rejects anonymous callers', admin.status === 401, `status=${admin.status}`);

if (process.env.ID_TOKEN) {
  const mine = await fetch(`${base}/orders`, { headers: { Authorization: process.env.ID_TOKEN } });
  const body = await mine.json().catch(() => ({}));
  check('GET /orders works with a Cognito token', mine.ok && Array.isArray(body.orders), `status=${mine.status} orders=${body.orders?.length ?? 'n/a'}`);
}

console.log(failed ? `\n${failed} check(s) failed` : '\nAll smoke checks passed');
process.exit(failed ? 1 : 0);
