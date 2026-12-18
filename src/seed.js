import { env } from './config/env.js';
import { Booking, City, Product, Shop, User } from './models/index.js';
import { nextSessions } from './utils/time.js';

const CITIES = ['Ambala', 'Bhiwani', 'Charkhi Dadri', 'Faridabad', 'Fatehabad', 'Gurugram', 'Hansi', 'Hisar', 'Jhajjar', 'Jind', 'Kaithal', 'Karnal',
  'Kurukshetra', 'Mahendragarh', 'Nuh', 'Palwal', 'Panchkula', 'Panipat', 'Rewari', 'Rohtak', 'Sirsa', 'Sonipat', 'Yamunanagar'];

const DEMO = [
  { mobile: '6000000001', name: 'Demo Grocery Store', category: 'Grocery', slot: 'morning', products: [
    { name: 'Spices Combo Pack', detail: '5 spices', price: 249, badge: '10-min Delivery', image: '/products/spices.jpg', sold: 5 },
    { name: 'Premium Dal Combo 2kg', detail: 'Delivered today', price: 198, image: '/products/dal.jpg', sold: 3 },
    { name: 'Daily Grocery Essentials Kit', price: 399, badge: 'Save 15%', image: '/products/grocery.jpg', sold: 1 }] },
  { mobile: '6000000002', name: 'Demo Kitchen House', category: 'Kitchen', slot: 'afternoon', products: [
    { name: 'Triply Kadhai 24cm', price: 899, badge: 'Bestseller', image: '/products/kadhai.jpg', sold: 4 }] },
  { mobile: '6000000003', name: 'Demo Home Decor', category: 'Bedsheets & Home', slot: 'night', products: [
    { name: 'Cotton Bedsheet + 2 Pillowcovers', price: 549, badge: 'Best Seller', image: '/products/bedsheet.jpg', sold: 2 }] },
];

export async function seed() {
  await City.bulkWrite(CITIES.map((name) => {
    const slug = name.toLowerCase().replaceAll(' ', '-');
    return { updateOne: { filter: { slug }, update: { $setOnInsert: { name, slug } }, upsert: true } };
  }));
  if (!env.seedDemo || env.isProd) return;

  const city = await City.findOne({ slug: 'ambala' });
  const sessions = nextSessions();
  for (const d of DEMO) {
    const user = await User.findOneAndUpdate({ mobile: d.mobile }, { $setOnInsert: { mobile: d.mobile } }, { upsert: true, returnDocument: 'after' });
    let shop = await Shop.findOne({ owner: user._id });
    if (!shop) {
      shop = await Shop.create({
        owner: user._id, name: d.name, ownerName: 'Demo', whatsapp: d.mobile, category: d.category,
        address: 'Sample address, Ambala', city: city._id, status: 'approved', isDemo: true,
      });
      await Product.insertMany(d.products.map((p) => ({ ...p, stock: 50, shop: shop._id, city: city._id })));
    }
    const { date } = sessions.find((s) => s.key === d.slot);
    if (!(await Booking.exists({ city: city._id, date, slot: d.slot }))) {
      await Booking.create({ shop: shop._id, city: city._id, date, slot: d.slot, position: 1 });
    }
  }
}
