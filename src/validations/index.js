import { z } from 'zod';
import { SLOT_KEYS } from '../config/slots.js';

const text = (label, min, max) =>
  z.string({ error: `Enter ${label}` }).trim()
    .min(1, `Enter ${label}`)
    .min(min, `Must be at least ${min} characters`)
    .max(max, `Must be ${max} characters or fewer`);
const mobile = z.string({ error: 'Enter your mobile number' }).trim()
  .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number');
const id = z.string({ error: 'ID is required' }).regex(/^[a-f\d]{24}$/i, 'Invalid ID');
const citySlug = z.string({ error: 'Select a city' }).regex(/^[a-z-]{2,40}$/, 'Select a city');
const date = z.string({ error: 'Select a date' }).regex(/^\d{4}-\d{2}-\d{2}$/, 'Select a date')
  .refine((d) => {
    const t = new Date(`${d}T00:00:00Z`);
    return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
  }, 'Invalid date');
const slot = z.enum(SLOT_KEYS, { error: 'Select a slot' });
// Form se number string ban kar aata hai. Khaali value ko 0 nahi maante.
const number = (label, min, max) =>
  z.preprocess((v) => (typeof v === 'string' && v.trim() !== '' ? Number(v) : v),
    z.number({ error: `Enter ${label} as a number` }).int(`Enter a whole number`)
      .min(min, `Must be at least ${min}`).max(max, `Must be ${max} or less`));

export const CATEGORIES = ['Grocery', 'Kitchen', 'Clothing', 'Bedsheets & Home', 'Electronics', 'Beauty', 'Other'];

export const schemas = {
  idParam: z.object({ id }),
  requestOtp: z.object({ mobile }),
  verifyOtp: z.object({ mobile, otp: z.string({ error: 'Enter the OTP' }).trim().regex(/^\d{6}$/, 'Enter the 6-digit OTP') }),
  cityQuery: z.object({ city: citySlug }),
  scheduleQuery: z.object({ city: citySlug, date: date.optional() }),
  sessionParam: z.object({ slot }),
  productQuery: z.object({ city: citySlug, q: z.string().trim().max(60, 'Search is too long').optional(), category: z.enum(CATEGORIES, { error: 'Invalid category' }).optional() }),
  registerShop: z.object({
    name: text('the shop name', 2, 60),
    ownerName: text('your name', 2, 60),
    whatsapp: mobile,
    category: z.enum(CATEGORIES, { error: 'Select a category' }),
    address: text('the full address', 10, 200),
    city: citySlug,
  }),
  product: z.object({
    name: text('the product name', 2, 80),
    detail: z.string().trim().max(80, 'Must be 80 characters or fewer').optional(),
    price: number('the price', 1, 500000),
    stock: number('the stock', 0, 10000),
    badge: z.string().trim().max(20, 'Must be 20 characters or fewer').optional(),
  }),
  booking: z.object({ date, slot }),
  order: z.object({
    city: citySlug,
    customerName: text('your name', 2, 60),
    address: text('the full address', 10, 200),
    promo: z.string().trim().toUpperCase().max(20, 'Invalid code').optional(),
    items: z.array(z.object({ product: id, qty: number('the quantity', 1, 10) }), { error: 'Your cart is empty' })
      .min(1, 'Your cart is empty').max(30, 'You can order up to 30 products at a time')
      .refine((a) => new Set(a.map((i) => i.product.toLowerCase())).size === a.length, 'The same product appears twice'),
  }),
  shopStatus: z.object({ status: z.enum(['approved', 'rejected'], { error: 'Invalid status' }) }),
};
