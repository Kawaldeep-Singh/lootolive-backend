// Vercel ka darwaza. Wahan server.js nahi chalta: har request isi function se Express app tak jaati hai.
import { app } from '../src/app.js';
import { connectDb } from '../src/config/db.js';
import { seed } from '../src/seed.js';

let ready;

export default async function handler(req, res) {
  // Database ek hi baar judta hai, phir garam function use dobara istemal karta hai.
  ready ??= connectDb().then(seed);
  try {
    await ready;
  } catch (e) {
    ready = undefined;
    console.error(e);
    return res.status(503).json({ error: { message: 'Database is not reachable', fields: {} } });
  }
  return app(req, res);
}
