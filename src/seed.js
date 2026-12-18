import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { SHOPS_PER_SLOT } from './config/slots.js';
import { Booking, City, Product, Shop, User } from './models/index.js';
import { addDays, istDate } from './utils/time.js';

const CITIES = ['Ambala', 'Bhiwani', 'Charkhi Dadri', 'Faridabad', 'Fatehabad', 'Gurugram', 'Hansi', 'Hisar', 'Jhajjar', 'Jind', 'Kaithal', 'Karnal',
  'Kurukshetra', 'Mahendragarh', 'Nuh', 'Palwal', 'Panchkula', 'Panipat', 'Rewari', 'Rohtak', 'Sirsa', 'Sonipat', 'Yamunanagar'];

// Demo dukaanein in cities mein banti hain. Nayi city jodni ho to list ke AAKHIR mein jodein,
// kyunki demo mobile number city ki ginti se banta hai.
const DEMO_CITIES = ['ambala', 'karnal', 'hisar', 'gurugram'];
const DEMO_DAYS = 3; // aaj, kal aur parson ke slot bhare dikhte hain
const art = (name) => `/products/demo/${name}.svg`;

// `n` dukaan ka pakka number hai (mobile isi se banta hai). Ise kabhi na badlein, nayi dukaan ko agla number dein.
const DEMO = [
  { n: 1, name: 'Demo Grocery Store', category: 'Grocery', slot: 'morning', products: [
    { name: 'Spices Combo Pack', detail: '5 spices', price: 249, badge: '10-min Delivery', image: '/products/spices.jpg', sold: 5 },
    { name: 'Premium Dal Combo 2kg', detail: 'Delivered today', price: 198, image: '/products/dal.jpg', sold: 3 },
    { name: 'Daily Grocery Essentials Kit', price: 399, badge: 'Save 15%', image: '/products/grocery.jpg', sold: 1 },
    { name: 'Basmati Rice 5kg', detail: 'Long grain', price: 549, image: art('rice'), sold: 9 },
    { name: 'Assam Tea 500g', detail: 'Strong kadak chai', price: 240, image: art('tea'), sold: 7 }] },
  { n: 2, name: 'Demo Kitchen House', category: 'Kitchen', slot: 'afternoon', products: [
    { name: 'Triply Kadhai 24cm', price: 899, badge: 'Bestseller', image: '/products/kadhai.jpg', sold: 4 },
    { name: 'Pressure Cooker 5L', detail: 'ISI marked', price: 1499, image: art('cooker'), sold: 6 },
    { name: 'Non-stick Tawa 28cm', price: 599, image: art('tawa'), sold: 3 },
    { name: 'Steel Dinner Set 24 pcs', price: 1899, badge: 'Save 20%', image: art('dinner-set'), sold: 2 }] },
  { n: 3, name: 'Demo Home Decor', category: 'Bedsheets & Home', slot: 'night', products: [
    { name: 'Cotton Bedsheet + 2 Pillowcovers', price: 549, badge: 'Best Seller', image: '/products/bedsheet.jpg', sold: 2 },
    { name: 'Cushion Covers Set of 5', price: 399, image: art('cushions'), sold: 5 },
    { name: 'Door Curtains Pair', detail: '7 feet', price: 699, image: art('curtains'), sold: 3 },
    { name: 'Wall Clock 12 inch', price: 449, image: art('clock'), sold: 1 }] },
  { n: 4, name: 'Demo Sabzi Mandi', category: 'Grocery', slot: 'morning', products: [
    { name: 'Fresh Vegetable Basket', detail: '6 seasonal vegetables', price: 199, badge: 'Farm Fresh', image: art('sabzi'), sold: 12 },
    { name: 'Kashmiri Apples 1kg', price: 160, image: art('apples'), sold: 8 },
    { name: 'Salad Combo Pack', detail: 'Cucumber, tomato, onion', price: 99, image: art('salad'), sold: 4 }] },
  { n: 5, name: 'Demo Sweets & Namkeen', category: 'Grocery', slot: 'morning', products: [
    { name: 'Kaju Katli 500g', price: 480, badge: 'Bestseller', image: art('kaju-katli'), sold: 11 },
    { name: 'Mixed Namkeen 1kg', price: 220, image: art('namkeen'), sold: 6 },
    { name: 'Atta Biscuits 800g', detail: 'Fresh from the bakery', price: 150, image: art('biscuits'), sold: 3 }] },
  { n: 6, name: 'Demo Crockery Corner', category: 'Kitchen', slot: 'afternoon', products: [
    { name: 'Ceramic Cup Set of 6', price: 399, image: art('cups'), sold: 5 },
    { name: 'Soup Bowl Set of 4', price: 349, image: art('bowls'), sold: 2 },
    { name: 'Airtight Container Set', detail: '5 jars', price: 449, badge: 'Save 10%', image: art('containers'), sold: 4 }] },
  { n: 7, name: 'Demo Mobile & Electronics', category: 'Electronics', slot: 'afternoon', products: [
    { name: 'Wireless Earbuds', detail: '20 hour battery', price: 899, badge: 'Bestseller', image: art('earbuds'), sold: 10 },
    { name: 'Power Bank 10000mAh', price: 999, image: art('powerbank'), sold: 6 },
    { name: 'LED Bulb 9W Pack of 4', price: 299, image: art('bulbs'), sold: 8 },
    { name: 'Room Heater 1000W', price: 1299, badge: 'Winter Deal', image: art('heater'), sold: 7 }] },
  { n: 8, name: 'Demo Saree Emporium', category: 'Clothing', slot: 'night', products: [
    { name: 'Banarasi Silk Saree', detail: 'With blouse piece', price: 1899, badge: 'Festive Pick', image: art('saree'), sold: 6 },
    { name: 'Cotton Kurti', detail: 'Sizes M to XXL', price: 499, image: art('kurti'), sold: 9 },
    { name: 'Kurta Pajama Set for Men', price: 899, image: art('kurta'), sold: 4 },
    { name: 'Woollen Shawl', price: 749, badge: 'Winter Deal', image: art('shawl'), sold: 5 }] },
  { n: 9, name: 'Demo Beauty Corner', category: 'Beauty', slot: 'night', products: [
    { name: 'Lipstick Combo of 4', price: 349, image: art('lipstick'), sold: 7 },
    { name: 'Mehndi Cones 12 pcs', detail: 'Dark stain', price: 120, image: art('mehndi'), sold: 13 },
    { name: 'Skin Care Kit', detail: 'Face wash, cream, serum', price: 599, image: art('skincare'), sold: 3 },
    { name: 'Bangles Set of 24', price: 249, image: art('bangles'), sold: 5 }] },
];

const mobileOf = (cityIndex, n) => `60000${String(cityIndex).padStart(2, '0')}0${String(n).padStart(2, '0')}`;

/** Demo product ki pakki ID. Vercel par do server ek saath seed karte hain; ID ek hi ho to product dugna nahi ban sakta. */
const demoId = (mobile, name) => new mongoose.Types.ObjectId(createHash('md5').update(`${mobile}:${name}`).digest('hex').slice(0, 24));

/** Do server ek saath seed karein to doosre ko "pehle se hai" milta hai. Woh galti nahi hai. */
function ignoreDuplicates(e) {
  const errors = [].concat(e.writeErrors ?? []);
  if (e.code !== 11000 || errors.some((w) => w.code !== 11000)) throw e;
}

export async function seed() {
  await City.bulkWrite(CITIES.map((name) => {
    const slug = name.toLowerCase().replaceAll(' ', '-');
    return { updateOne: { filter: { slug }, update: { $setOnInsert: { name, slug } }, upsert: true } };
  }));
  if (!env.seedDemo) return;

  // Har baar server chalu hone par chalta hai, isliye pehle padhte hain aur sirf jo kam hai wahi likhte hain.
  const cities = await City.find({ slug: { $in: DEMO_CITIES } });
  const want = cities.flatMap((city) => DEMO.map((d) => ({ city, d, mobile: mobileOf(DEMO_CITIES.indexOf(city.slug), d.n) })));
  const mobiles = want.map((w) => w.mobile);

  let users = await User.find({ mobile: { $in: mobiles } }, 'mobile');
  if (users.length < want.length) {
    await User.bulkWrite(mobiles.map((mobile) => ({ updateOne: { filter: { mobile }, update: { $setOnInsert: { mobile } }, upsert: true } })));
    users = await User.find({ mobile: { $in: mobiles } }, 'mobile');
  }
  const ownerOf = new Map(users.map((u) => [u.mobile, u._id]));

  const findShops = () => Shop.find({ owner: { $in: users.map((u) => u._id) } }, 'owner');
  let shops = await findShops();
  const shopOf = (w) => shops.find((s) => s.owner.equals(ownerOf.get(w.mobile)));
  const newShops = want.filter((w) => !shopOf(w));
  if (newShops.length) {
    await Shop.insertMany(newShops.map((w) => ({
      owner: ownerOf.get(w.mobile), name: w.d.name, ownerName: 'Demo', whatsapp: w.mobile, category: w.d.category,
      address: `Sample address, ${w.city.name}`, city: w.city._id, status: 'approved', isDemo: true,
    })), { ordered: false }).catch(ignoreDuplicates);
    shops = await findShops();
  }

  const have = new Set((await Product.find({ shop: { $in: shops.map((s) => s._id) } }, 'shop name')).map((p) => `${p.shop}:${p.name}`));
  const newProducts = want.flatMap((w) => {
    const shop = shopOf(w);
    return w.d.products.filter((p) => !have.has(`${shop._id}:${p.name}`))
      .map((p) => ({ ...p, _id: demoId(w.mobile, p.name), stock: 50, shop: shop._id, city: w.city._id }));
  });
  if (newProducts.length) await Product.insertMany(newProducts, { ordered: false }).catch(ignoreDuplicates);

  // Demo dukaanein aakhri jagah leti hain, taaki asli dukaan ko pehli jagah mile.
  const today = istDate();
  const bookings = [];
  for (let day = 0; day < DEMO_DAYS; day++) {
    for (const w of want) {
      const position = SHOPS_PER_SLOT - DEMO.filter((d) => d.slot === w.d.slot).indexOf(w.d);
      bookings.push({ updateOne: {
        filter: { shop: shopOf(w)._id, date: addDays(today, day), slot: w.d.slot },
        update: { $setOnInsert: { city: w.city._id, position } }, upsert: true,
      } });
    }
  }
  await Booking.bulkWrite(bookings, { ordered: false }).catch(ignoreDuplicates);
}
