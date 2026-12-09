const base = process.env.API_BASE_URL;
if (!base) throw new Error('Set API_BASE_URL');
const r = await fetch(`${base.replace(/\/$/, '')}/products`);
const data = await r.json();
console.log('GET /products:', r.status, `products=${data.products?.length ?? 'unknown'}`);
if (!r.ok || !Array.isArray(data.products)) process.exit(1);
