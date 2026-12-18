import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env, ROOT } from '../config/env.js';
import { BOOKING_DAYS_AHEAD, SHOPS_PER_SLOT, SLOTS } from '../config/slots.js';
import { Booking, Image, Order, Product, Shop } from '../models/index.js';
import { AppError } from '../utils/errors.js';
import { addDays, istDate, session } from '../utils/time.js';
import { findCity, productView } from './catalog.js';

const slotOf = (key) => SLOTS.find((s) => s.key === key);
const shopView = (s) => ({
  id: s._id, name: s.name, ownerName: s.ownerName, whatsapp: s.whatsapp, category: s.category,
  address: s.address, status: s.status, city: s.city?.name, citySlug: s.city?.slug,
});

export async function register(req, res) {
  const city = await findCity(req.valid.city);
  try {
    const shop = await Shop.create({ ...req.valid, city: city._id, owner: req.user._id });
    shop.city = city;
    res.status(201).json({ shop: shopView(shop) });
  } catch (e) {
    if (e.code === 11000) throw new AppError(409, 'A shop is already registered with this number');
    throw e;
  }
}

export async function mine(req, res) {
  const [products, bookings, orders] = await Promise.all([
    Product.find({ shop: req.shop._id, active: true }).sort('-createdAt'),
    Booking.find({ shop: req.shop._id, date: { $gte: istDate() } }).sort('date'),
    Order.find({ 'items.shop': req.shop._id }).sort('-createdAt').limit(50),
  ]);
  res.json({
    shop: shopView(req.shop),
    slots: SLOTS.map((s) => ({ key: s.key, title: s.title, timeLabel: session(s, istDate()).timeLabel })),
    today: istDate(),
    lastDate: addDays(istDate(), BOOKING_DAYS_AHEAD),
    products: products.map(productView),
    bookings: bookings.map((b) => {
      const s = session(slotOf(b.slot), b.date);
      return { id: b._id, date: b.date, title: s.title, timeLabel: s.timeLabel, status: s.status, position: b.position };
    }),
    orders: orders.map((o) => ({
      id: o._id, createdAt: o.createdAt, customerName: o.customerName, mobile: o.mobile, address: o.address, status: o.status,
      items: o.items.filter((i) => i.shop.equals(req.shop._id)).map(({ name, price, qty }) => ({ name, price, qty })),
    })),
  });
}

/** Extension par bharosa nahi: file ke pehle bytes dekhte hain. */
function imageExt(b) {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

const MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

/** Database mein rakhi photo. Disk wali photo express.static pehle hi de deta hai. */
export async function image(req, res, next) {
  const img = await Image.findById(req.params.name);
  if (!img) return next();
  res.set('Cache-Control', 'public, max-age=2592000, immutable').type(img.type).send(img.data);
}

export async function addProduct(req, res) {
  let image = '';
  if (req.file) {
    const ext = imageExt(req.file.buffer);
    if (!ext) throw new AppError(422, 'Invalid photo', { image: 'Use a JPG, PNG or WEBP photo' });
    const name = `${randomUUID()}.${ext}`;
    if (env.imagesInDb) await Image.create({ _id: name, type: MIME[ext], data: req.file.buffer });
    else await fs.writeFile(path.join(ROOT, 'uploads', name), req.file.buffer);
    image = `/uploads/${name}`;
  }
  const product = await Product.create({ ...req.valid, image, shop: req.shop._id, city: req.shop.city._id });
  res.status(201).json({ product: productView(product) });
}

export async function removeProduct(req, res) {
  const r = await Product.updateOne({ _id: req.valid.id, shop: req.shop._id, active: true }, { active: false });
  if (!r.modifiedCount) throw new AppError(404, 'Product not found');
  res.json({ ok: true });
}

export async function book(req, res) {
  const { date, slot } = req.valid;
  if (session(slotOf(slot), date).status !== 'upcoming') {
    throw new AppError(422, 'This slot has already started or ended', { date: 'This slot has already started or ended' });
  }
  if (date > addDays(istDate(), BOOKING_DAYS_AHEAD)) {
    throw new AppError(422, 'Date is too far ahead', { date: `You can book up to ${BOOKING_DAYS_AHEAD} days ahead` });
  }
  for (let position = 1; position <= SHOPS_PER_SLOT; position++) {
    try {
      const b = await Booking.create({ shop: req.shop._id, city: req.shop.city._id, date, slot, position });
      return res.status(201).json({ booking: { id: b._id, date, slot, position } });
    } catch (e) {
      if (e.code !== 11000) throw e;
      if (await Booking.exists({ shop: req.shop._id, date, slot })) throw new AppError(409, 'You have already booked this slot');
    }
  }
  throw new AppError(409, 'This slot is full. Please choose another');
}

export async function cancelBooking(req, res) {
  const b = await Booking.findOne({ _id: req.valid.id, shop: req.shop._id });
  if (!b) throw new AppError(404, 'Booking not found');
  if (session(slotOf(b.slot), b.date).status !== 'upcoming') throw new AppError(409, 'A slot that has started cannot be cancelled');
  await b.deleteOne();
  res.json({ ok: true });
}

export async function adminList(_req, res) {
  const shops = await Shop.find().sort('-createdAt').limit(200).populate('city');
  res.json({ shops: shops.map(shopView) });
}

export async function setStatus(req, res) {
  const { id, status } = req.valid;
  const shop = await Shop.findByIdAndUpdate(id, { status }, { returnDocument: 'after' }).populate('city');
  if (!shop) throw new AppError(404, 'Shop not found');
  await Product.updateMany({ shop: shop._id }, { hidden: status !== 'approved' });
  if (status !== 'approved') await Booking.deleteMany({ shop: shop._id, date: { $gte: istDate() } });
  res.json({ shop: shopView(shop) });
}
