import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
try {
  process.loadEnvFile(path.join(ROOT, '.env'));
} catch (e) {
  if (e.code !== 'ENOENT') throw e;
}

const e = process.env;
export const env = {
  port: Number(e.PORT) || 4000,
  isProd: e.NODE_ENV === 'production',
  mongoUri: e.MONGODB_URI || '',
  jwtSecret: e.JWT_SECRET || '',
  adminMobiles: (e.ADMIN_MOBILES || '').split(',').map((s) => s.trim()).filter(Boolean),
  seedDemo: e.SEED_DEMO === 'true',
  // Test site ke liye: production mein bhi OTP screen par dikhao. Asli users aane se pehle hata dein.
  showOtp: e.SHOW_OTP === 'true',
  // Vercel par disk par likhna mana hai, isliye wahan photo database mein jaati hai.
  imagesInDb: Boolean(e.VERCEL) || e.IMAGE_STORE === 'db',
};

if (env.jwtSecret.length < 32) throw new Error('JWT_SECRET .env mein kam se kam 32 characters ka hona chahiye');
if (env.isProd && !env.mongoUri) throw new Error('Production mein MONGODB_URI zaroori hai');
