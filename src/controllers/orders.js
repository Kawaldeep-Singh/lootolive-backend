import { Order, Product, User } from '../models/index.js';
import { AppError } from '../utils/errors.js';
import { findCity, ON_SALE } from './catalog.js';

const PROMO = { code: 'LOOTO20', percent: 20 };

const orderView = (o) => ({
  id: o._id, createdAt: o.createdAt, subtotal: o.subtotal, discount: o.discount, total: o.total, status: o.status, payment: o.payment,
  items: o.items.map(({ name, price, qty }) => ({ name, price, qty })),
});

export async function create(req, res) {
  const { customerName, address, promo, items } = req.valid;
  const city = await findCity(req.valid.city);
  const found = await Product.find({ ...ON_SALE, _id: { $in: items.map((i) => i.product) } }).populate('shop', 'name whatsapp isDemo');
  const lines = items.map((i) => {
    const p = found.find((x) => x._id.equals(i.product));
    if (!p) throw new AppError(409, 'A product in your cart is no longer available');
    if (!p.city.equals(city._id)) throw new AppError(409, `${p.name} is not sold in ${city.name}. Please remove it from your cart`);
    return { p, qty: i.qty };
  });
  if (promo && promo !== PROMO.code) throw new AppError(422, 'Invalid code', { promo: 'This code is not valid' });

  const undo = [];
  try {
    if (promo) {
      const usedErr = new AppError(422, 'Code cannot be used', { promo: 'This code works on your first order only' });
      const u = await User.updateOne({ _id: req.user._id, firstOrderPromoUsed: { $ne: true } }, { firstOrderPromoUsed: true });
      if (!u.modifiedCount) throw usedErr;
      undo.push(() => User.updateOne({ _id: req.user._id }, { firstOrderPromoUsed: false }));
      if (await Order.exists({ user: req.user._id })) throw usedErr;
    }
    for (const { p, qty } of lines) {
      const r = await Product.updateOne({ ...ON_SALE, _id: p._id, stock: { $gte: qty } }, { $inc: { stock: -qty, sold: qty } });
      if (!r.modifiedCount) throw new AppError(409, `Not enough stock for ${p.name}`);
      undo.push(() => Product.updateOne({ _id: p._id }, { $inc: { stock: qty, sold: -qty } }));
    }
    // Price hamesha database se, frontend ka bheja price kabhi nahi.
    const subtotal = lines.reduce((s, l) => s + l.p.price * l.qty, 0);
    const discount = promo ? Math.floor((subtotal * PROMO.percent) / 100) : 0;
    const order = await Order.create({
      user: req.user._id, city: city._id, customerName, address, mobile: req.user.mobile, subtotal, discount, total: subtotal - discount,
      items: lines.map(({ p, qty }) => ({ product: p._id, shop: p.shop._id, name: p.name, price: p.price, qty })),
    });
    undo.length = 0; // Order ban gaya, ab stock wapas nahi karna.
    await User.updateOne({ _id: req.user._id }, { name: customerName });
    const shops = [...new Map(lines.map(({ p }) => [String(p.shop._id), p.shop])).values()];
    res.status(201).json({
      order: orderView(order),
      // Demo dukaan ka number asli nahi hota, isliye uska WhatsApp link nahi dete.
      shops: shops.map((s) => ({
        name: s.name,
        whatsapp: s.isDemo ? null : s.whatsapp,
        items: lines.filter((l) => l.p.shop._id.equals(s._id)).map((l) => `${l.p.name} x ${l.qty}`),
      })),
    });
  } catch (e) {
    for (const fn of undo.reverse()) await fn();
    throw e;
  }
}

export async function mine(req, res) {
  const list = await Order.find({ user: req.user._id }).sort('-createdAt').limit(50);
  res.json({ orders: list.map(orderView) });
}
