import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const ref = (to) => ({ type: Schema.Types.ObjectId, ref: to, required: true });
const opts = { timestamps: true, versionKey: false };

export const City = model('City', new Schema({
  name: { type: String, required: true },
  slug: { type: String, required: true, unique: true },
}, opts));

export const User = model('User', new Schema({
  mobile: { type: String, required: true, unique: true },
  name: String,
  firstOrderPromoUsed: { type: Boolean, default: false },
}, opts));

export const Otp = model('Otp', new Schema({
  mobile: { type: String, required: true, unique: true },
  hash: String,
  attempts: { type: Number, default: 0 },
  sent: { type: Number, default: 1 },
  windowStart: Date,
  expiresAt: Date,
  purgeAt: { type: Date, expires: 0 },
}, opts));

export const Shop = model('Shop', new Schema({
  owner: { ...ref('User'), unique: true },
  name: { type: String, required: true },
  ownerName: { type: String, required: true },
  whatsapp: { type: String, required: true },
  category: { type: String, required: true },
  address: { type: String, required: true },
  city: ref('City'),
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
  isDemo: { type: Boolean, default: false },
}, opts));

const productSchema = new Schema({
  shop: ref('Shop'),
  city: ref('City'),
  name: { type: String, required: true },
  detail: String,
  price: { type: Number, required: true, min: 1 },
  stock: { type: Number, required: true, min: 0 },
  badge: String,
  image: String,
  sold: { type: Number, default: 0 },
  active: { type: Boolean, default: true }, // false = shopkeeper ne hataya
  hidden: { type: Boolean, default: false }, // true = dukaan reject hai
}, opts);
productSchema.index({ city: 1, active: 1, sold: -1 });
export const Product = model('Product', productSchema);

/** Product ki photo, jab disk par nahi rakh sakte (Vercel). _id hi file ka naam hai. */
export const Image = model('Image', new Schema({
  _id: String,
  type: { type: String, required: true },
  data: { type: Buffer, required: true },
}, opts));

const bookingSchema = new Schema({
  shop: ref('Shop'),
  city: ref('City'),
  date: { type: String, required: true },
  slot: { type: String, required: true },
  position: { type: Number, required: true },
}, opts);
// Ek jagah par ek hi shop, aur ek shop ek slot mein ek hi baar.
bookingSchema.index({ city: 1, date: 1, slot: 1, position: 1 }, { unique: true });
bookingSchema.index({ shop: 1, date: 1, slot: 1 }, { unique: true });
export const Booking = model('Booking', bookingSchema);

export const Order = model('Order', new Schema({
  user: { ...ref('User'), index: true },
  city: ref('City'),
  customerName: { type: String, required: true },
  mobile: { type: String, required: true },
  address: { type: String, required: true },
  items: [{
    _id: false,
    product: ref('Product'),
    shop: { ...ref('Shop'), index: true },
    name: String,
    price: Number,
    qty: Number,
  }],
  subtotal: Number,
  discount: { type: Number, default: 0 },
  total: Number,
  payment: { type: String, default: 'COD' },
  status: { type: String, enum: ['placed', 'cancelled', 'delivered'], default: 'placed' },
}, opts));
