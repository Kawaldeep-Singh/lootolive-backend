import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { MongoMemoryServer } from 'mongodb-memory-server';

let mongo, server, base, db, models, time;
before(async () => {
  // Jis PC par mongod.exe block hai wahan TEST_MONGODB_URI mein ek ALAG khaali database dein: test use poora saaf karta hai.
  const uri = process.env.TEST_MONGODB_URI;
  if (uri) {
    const { default: mongoose } = await import('mongoose');
    await mongoose.connect(uri);
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  } else mongo = await MongoMemoryServer.create();
  Object.assign(process.env, { NODE_ENV: 'test', MONGODB_URI: uri ?? mongo.getUri('t'), JWT_SECRET: 'x'.repeat(40), ADMIN_MOBILES: '9999999999', SEED_DEMO: 'true', IMAGE_STORE: 'db' });
  db = await import('../src/config/db.js');
  models = await import('../src/models/index.js');
  time = await import('../src/utils/time.js');
  await db.connectDb();
  await (await import('../src/seed.js')).seed();
  const { app } = await import('../src/app.js');
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => {
  server?.close();
  if (process.env.TEST_MONGODB_URI) await (await import('mongoose')).default.connection.dropDatabase();
  await db?.closeDb();
  await mongo?.stop();
});

async function call(method, url, body, cookie) {
  const form = body instanceof FormData;
  const res = await fetch(base + url, {
    method, body: form ? body : body && JSON.stringify(body),
    headers: { ...(body && !form && { 'content-type': 'application/json' }), ...(cookie && { cookie }) },
  });
  return { status: res.status, body: await res.json(), cookie: res.headers.get('set-cookie')?.split(';')[0] };
}
async function login(mobile) {
  const { body } = await call('POST', '/auth/request-otp', { mobile });
  return (await call('POST', '/auth/verify-otp', { mobile, otp: body.devOtp })).cookie;
}
const shopBody = { name: 'Sharma Store', ownerName: 'Sharma', whatsapp: '9812345678', category: 'Grocery', address: 'Main Bazar, Ambala', city: 'ambala' };
async function approvedShop(mobile) {
  const cookie = await login(mobile);
  const { body } = await call('POST', '/shops', shopBody, cookie);
  await models.Shop.updateOne({ _id: body.shop.id }, { status: 'approved' });
  return { cookie, id: body.shop.id };
}
const inDays = (n) => time.addDays(time.istDate(), n);
const other = (otp) => (otp === '000000' ? '111111' : '000000');

test('slot time India ke hisaab se hai', () => {
  const at = (iso) => time.nextSessions(new Date(iso)).map((s) => `${s.date} ${s.status}`);
  assert.deepEqual(at('2026-12-17T07:45:00Z'), ['2026-12-18 upcoming', '2026-12-17 live', '2026-12-17 upcoming']);
  assert.equal(at('2026-12-17T18:40:00Z')[0], '2026-12-18 upcoming');
});

test('demo seed: dobara chalane par kuch dugna nahi hota, slot bhare hain', async () => {
  const { seed } = await import('../src/seed.js');
  const count = () => Promise.all([models.Shop, models.Product, models.Booking].map((m) => m.countDocuments()));
  const before = await count();
  await seed();
  assert.deepEqual(await count(), before);
  // Vercel par do server ek saath seed karte hain: tab bhi product dugne nahi banne chahiye.
  await models.Product.deleteMany({ name: { $in: ['Basmati Rice 5kg', 'Wall Clock 12 inch'] } });
  await Promise.all([seed(), seed(), seed()]);
  assert.deepEqual(await count(), before);
  assert.equal(before[0], 36);
  for (const city of ['ambala', 'gurugram']) {
    const { sessions } = (await call('GET', `/sessions?city=${city}&date=${inDays(2)}`)).body;
    assert.deepEqual(sessions.map((s) => s.shops.length), [3, 3, 3]);
    assert.deepEqual(sessions[0].shops.map((s) => s.position), [4, 5, 6]);
  }
  assert.equal((await call('GET', '/products?city=karnal&category=Beauty')).body.products.length, 4);
  assert.equal((await call('GET', '/products?city=panipat')).body.products.length, 0);
});

test('OTP: galat number, galat OTP, dobara use aur limits', async () => {
  assert.equal((await call('POST', '/auth/request-otp', { mobile: '12345' })).body.error.fields.mobile, 'Enter a valid 10-digit mobile number');
  assert.equal((await call('POST', '/auth/request-otp', { mobile: { $ne: '' } })).status, 422);
  const mobile = '9800000001';
  const { devOtp } = (await call('POST', '/auth/request-otp', { mobile })).body;
  assert.equal((await call('POST', '/auth/verify-otp', { mobile, otp: other(devOtp) })).status, 422);
  assert.equal((await call('POST', '/auth/verify-otp', { mobile, otp: devOtp })).status, 200);
  assert.equal((await call('POST', '/auth/verify-otp', { mobile, otp: devOtp })).status, 422);
  const second = (await call('POST', '/auth/request-otp', { mobile })).body.devOtp;
  for (let i = 0; i < 5; i++) await call('POST', '/auth/verify-otp', { mobile, otp: other(second) });
  assert.equal((await call('POST', '/auth/verify-otp', { mobile, otp: second })).status, 422);
  assert.equal((await call('POST', '/auth/request-otp', { mobile })).status, 200);
  assert.equal((await call('POST', '/auth/request-otp', { mobile })).status, 429);
});

test('shop: validation, approval aur role check', async () => {
  const c = await login('9800000002');
  assert.equal((await call('POST', '/shops', shopBody)).status, 401);
  const bad = await call('POST', '/shops', { city: 'ambala' }, c);
  assert.deepEqual(Object.keys(bad.body.error.fields).sort(), ['address', 'category', 'name', 'ownerName', 'whatsapp']);
  const made = await call('POST', '/shops', { ...shopBody, status: 'approved' }, c);
  assert.equal(made.body.shop.status, 'pending');
  assert.equal((await call('POST', '/shops', shopBody, c)).status, 409);
  const want = { date: inDays(1), slot: 'night' };
  assert.equal((await call('POST', '/shops/me/bookings', want, c)).status, 403);
  const url = `/admin/shops/${made.body.shop.id}`;
  assert.equal((await call('PATCH', url, { status: 'approved' }, c)).status, 403);
  const admin = await login('9999999999');
  assert.equal((await call('PATCH', url, { status: 'approved' }, admin)).status, 200);
  assert.equal((await call('POST', '/shops/me/bookings', want, c)).status, 201);
  await call('PATCH', url, { status: 'rejected' }, admin);
  assert.equal((await call('GET', '/shops/me', undefined, c)).body.bookings.length, 0);
});

test('slot: ek saath booking par bhi 6 se zyada nahi', async () => {
  const shops = [];
  for (let i = 0; i < 8; i++) shops.push(await approvedShop(`970000000${i}`));
  const r = await Promise.all(shops.map((s) => call('POST', '/shops/me/bookings', { date: inDays(3), slot: 'night' }, s.cookie)));
  assert.equal(r.filter((x) => x.status === 201).length, 6);
  assert.equal(r.filter((x) => x.status === 409).length, 2);
  const c = shops[0].cookie;
  const twice = await Promise.all([1, 2].map(() => call('POST', '/shops/me/bookings', { date: inDays(4), slot: 'night' }, c)));
  assert.deepEqual(twice.map((x) => x.status).sort(), [201, 409]);
  for (const date of ['2020-01-01', '2026-02-31', inDays(30)]) {
    assert.equal((await call('POST', '/shops/me/bookings', { date, slot: 'night' }, c)).status, 422);
  }
});

test('product: price, photo aur doosre ka product', async () => {
  const a = await approvedShop('9600000001');
  const b = await approvedShop('9600000002');
  const form = (o, file) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(o)) f.set(k, v);
    if (file) f.set('image', new Blob([file]), 'x.jpg');
    return f;
  };
  const bad = await call('POST', '/shops/me/products', form({ name: 'Atta', price: '', stock: '-1' }), a.cookie);
  assert.deepEqual(Object.keys(bad.body.error.fields).sort(), ['price', 'stock']);
  const fake = await call('POST', '/shops/me/products', form({ name: 'Atta', price: '10', stock: '1' }, '<script>alert(1)</script>'), a.cookie);
  assert.ok(fake.body.error.fields.image);
  const ok = await call('POST', '/shops/me/products', form({ name: 'Atta', price: '10', stock: '1' }), a.cookie);
  assert.equal(ok.status, 201);
  assert.equal((await call('DELETE', `/shops/me/products/${ok.body.product.id}`, undefined, b.cookie)).status, 404);

  // Vercel jaisa: photo database mein jaati hai aur /uploads se wapas milti hai.
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(20, 7)]);
  const withPhoto = await call('POST', '/shops/me/products', form({ name: 'Chawal', price: '20', stock: '1' }, jpg), a.cookie);
  assert.equal(withPhoto.status, 201);
  const photo = await fetch(base.replace(/\/api$/, '') + withPhoto.body.product.image);
  assert.equal(photo.headers.get('content-type'), 'image/jpeg');
  assert.deepEqual(Buffer.from(await photo.arrayBuffer()), jpg);
  assert.equal((await fetch(`${base.replace(/\/api$/, '')}/uploads/nahi-hai.jpg`)).status, 404);
});

test('order: price database se, stock aur promo', async () => {
  const c = await login('9500000001');
  const p = await models.Product.findOne({ name: 'Triply Kadhai 24cm' });
  await models.Product.updateOne({ _id: p._id }, { stock: 3 });
  const items = (qty) => [{ product: String(p._id), qty, price: 1 }];
  const o = { city: 'ambala', customerName: 'Ravi', address: 'Sector 7, Ambala City', items: items(2) };
  assert.equal((await call('POST', '/orders', o)).status, 401);
  assert.equal((await call('POST', '/orders', { ...o, city: 'hisar' }, c)).status, 409);
  assert.ok((await call('POST', '/orders', { ...o, promo: 'FREE' }, c)).body.error.fields.promo);
  // Stock kam hone par order fail ho, par promo aur stock wapas aa jaye.
  assert.equal((await call('POST', '/orders', { ...o, promo: 'LOOTO20', items: items(4) }, c)).status, 409);
  const ok = await call('POST', '/orders', { ...o, promo: 'looto20' }, c);
  assert.equal(ok.status, 201);
  assert.deepEqual([ok.body.order.subtotal, ok.body.order.discount, ok.body.order.total], [1798, 359, 1439]);
  assert.ok((await call('POST', '/orders', { ...o, promo: 'LOOTO20', items: items(1) }, c)).body.error.fields.promo);
  assert.equal((await models.Product.findById(p._id)).stock, 1);
});

test('search mein regex aur object injection nahi chalta', async () => {
  assert.equal((await call('GET', '/products?city=ambala&q=.*')).body.products.length, 0);
  assert.equal((await call('GET', '/products?city=ambala&q=dal')).body.products.length, 1);
  assert.equal((await call('GET', '/products?city[$ne]=x')).status, 422);
  const kitchen = await call('GET', '/products?city=ambala&category=Kitchen');
  assert.deepEqual(kitchen.body.products.map((p) => p.shop).filter((s, i, a) => a.indexOf(s) === i).sort(), ['Demo Crockery Corner', 'Demo Kitchen House']);
  assert.ok(kitchen.body.products.some((p) => p.name === 'Triply Kadhai 24cm'));
  assert.equal((await call('GET', '/products?city=ambala&category=Nahi')).status, 422);
});
