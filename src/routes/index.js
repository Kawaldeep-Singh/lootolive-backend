import { Router } from 'express';
import * as auth from '../controllers/auth.js';
import * as catalog from '../controllers/catalog.js';
import * as orders from '../controllers/orders.js';
import * as shops from '../controllers/shops.js';
import { requireAdmin, requireShop, requireUser, uploadImage, validate } from '../middleware/index.js';
import { CATEGORIES, schemas as v } from '../validations/index.js';

const r = Router();
r.get('/health', (_q, s) => s.json({ ok: true }));

r.post('/auth/request-otp', validate(v.requestOtp), auth.requestOtp);
r.post('/auth/verify-otp', validate(v.verifyOtp), auth.verifyOtp);
r.post('/auth/logout', auth.logout);
r.get('/auth/me', auth.me);

r.get('/cities', catalog.cities);
r.get('/categories', (_q, s) => s.json({ categories: CATEGORIES }));
r.get('/sessions', validate(v.scheduleQuery, 'query'), catalog.sessions);
r.get('/sessions/:slot', validate(v.sessionParam, 'params'), validate(v.cityQuery, 'query'), catalog.sessionDetail);
r.get('/products', validate(v.productQuery, 'query'), catalog.products);

r.post('/orders', requireUser, validate(v.order), orders.create);
r.get('/orders/mine', requireUser, orders.mine);

r.post('/shops', requireUser, validate(v.registerShop), shops.register);
r.get('/shops/me', requireShop(), shops.mine);
r.post('/shops/me/products', requireShop({ approved: true }), uploadImage, validate(v.product), shops.addProduct);
r.delete('/shops/me/products/:id', requireShop(), validate(v.idParam, 'params'), shops.removeProduct);
r.post('/shops/me/bookings', requireShop({ approved: true }), validate(v.booking), shops.book);
r.delete('/shops/me/bookings/:id', requireShop(), validate(v.idParam, 'params'), shops.cancelBooking);

r.get('/admin/shops', requireAdmin, shops.adminList);
r.patch('/admin/shops/:id', requireAdmin, validate(v.idParam, 'params'), validate(v.shopStatus), shops.setStatus);

export default r;
