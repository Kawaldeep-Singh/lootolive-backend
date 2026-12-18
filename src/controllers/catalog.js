import { SHOPS_PER_SLOT, SLOTS } from '../config/slots.js';
import { Booking, City, Product, Shop } from '../models/index.js';
import { AppError } from '../utils/errors.js';
import { istDate, nextSessions, session } from '../utils/time.js';

export const ON_SALE = { active: true, hidden: { $ne: true } };

export async function findCity(slug) {
  const city = await City.findOne({ slug });
  if (!city) throw new AppError(422, 'We are not in this city yet', { city: 'We are not in this city yet' });
  return city;
}

export const productView = (p) => ({
  id: p._id, name: p.name, detail: p.detail ?? '', price: p.price, stock: p.stock, badge: p.badge ?? '',
  image: p.image ?? '', sold: p.sold ?? 0, ...(p.shop?.name && { shop: p.shop.name }),
});

export async function cities(_req, res) {
  res.json({ cities: await City.find({}, 'name slug -_id').sort('name') });
}

async function withShops(city, sessions) {
  const rows = await Booking.find({ city: city._id, $or: sessions.map((s) => ({ date: s.date, slot: s.key })) })
    .sort('position').populate('shop', 'name category');
  return sessions.map((s) => {
    const shops = rows.filter((r) => r.date === s.date && r.slot === s.key && r.shop)
      .map((r) => ({ id: r.shop._id, name: r.shop.name, category: r.shop.category, position: r.position }));
    return { ...s, shops, seatsLeft: SHOPS_PER_SLOT - shops.length };
  });
}

export async function sessions(req, res) {
  const city = await findCity(req.valid.city);
  const list = req.valid.date ? SLOTS.map((s) => session(s, req.valid.date)) : nextSessions();
  res.json({ city: { name: city.name, slug: city.slug }, today: istDate(), sessions: await withShops(city, list) });
}

export async function sessionDetail(req, res) {
  const city = await findCity(req.valid.city);
  const [s] = await withShops(city, nextSessions().filter((x) => x.key === req.valid.slot));
  const products = await Product.find({ ...ON_SALE, shop: { $in: s.shops.map((x) => x.id) } }).populate('shop', 'name').limit(60);
  res.json({ city: { name: city.name, slug: city.slug }, session: s, products: products.map(productView) });
}

export async function products(req, res) {
  const city = await findCity(req.valid.city);
  const filter = { ...ON_SALE, city: city._id };
  if (req.valid.category) {
    filter.shop = { $in: await Shop.distinct('_id', { city: city._id, category: req.valid.category, status: 'approved' }) };
  }
  if (req.valid.q) {
    const rx = new RegExp(req.valid.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { detail: rx }];
  }
  const list = await Product.find(filter).sort({ sold: -1, _id: 1 }).limit(60).populate('shop', 'name');
  res.json({ products: list.map(productView) });
}
