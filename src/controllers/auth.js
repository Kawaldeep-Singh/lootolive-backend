import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';
import { COOKIE, cookieOptions, isAdmin, signToken } from '../middleware/index.js';
import { Otp, Shop, User } from '../models/index.js';
import { AppError } from '../utils/errors.js';

const WINDOW = 10 * 60e3;
const MAX_SENDS = 3;
const MAX_ATTEMPTS = 5;
const hashOtp = (mobile, otp) => createHmac('sha256', env.jwtSecret).update(`${mobile}:${otp}`).digest('hex');

async function sendSms() {
  // SMS company (MSG91, Twilio waghera) chunne ke baad yahan jodna hai.
  throw new AppError(503, 'SMS service is not connected yet');
}

export async function requestOtp(req, res) {
  const { mobile } = req.valid;
  const now = Date.now();
  const otp = String(randomInt(0, 1e6)).padStart(6, '0');
  const fresh = { hash: hashOtp(mobile, otp), attempts: 0, expiresAt: new Date(now + 5 * 60e3) };

  // Pehle chalu 10 minute ki window dekhte hain, warna nayi shuru karte hain.
  const inWindow = { mobile, windowStart: { $gt: new Date(now - WINDOW) } };
  const ok = await Otp.findOneAndUpdate({ ...inWindow, sent: { $lt: MAX_SENDS } }, { $set: fresh, $inc: { sent: 1 } });
  if (!ok) {
    if (await Otp.exists(inWindow)) throw new AppError(429, 'Too many OTP requests. Try again in 10 minutes');
    try {
      await Otp.findOneAndUpdate(
        { mobile, windowStart: { $lte: new Date(now - WINDOW) } },
        { $set: { ...fresh, sent: 1, windowStart: new Date(now), purgeAt: new Date(now + 2 * WINDOW) } },
        { upsert: true },
      );
    } catch (e) {
      if (e.code === 11000) throw new AppError(429, 'An OTP was just sent. Please wait a moment');
      throw e;
    }
  }
  if (env.isProd && !env.showOtp) {
    await sendSms(mobile, otp);
    return res.json({ sent: true });
  }
  res.json({ sent: true, devOtp: otp });
}

export async function verifyOtp(req, res) {
  const { mobile, otp } = req.valid;
  const wrong = new AppError(422, 'This OTP is wrong or has expired', { otp: 'This OTP is wrong or has expired' });
  // Attempt pehle ginte hain, taaki ek saath kai requests se limit na toote.
  const doc = await Otp.findOneAndUpdate(
    { mobile, attempts: { $lt: MAX_ATTEMPTS }, expiresAt: { $gt: new Date() } },
    { $inc: { attempts: 1 } },
  );
  if (!doc?.hash || !timingSafeEqual(Buffer.from(doc.hash), Buffer.from(hashOtp(mobile, otp)))) throw wrong;
  const used = await Otp.updateOne({ mobile, hash: doc.hash }, { $set: { expiresAt: new Date(0) }, $unset: { hash: 1 } });
  if (!used.modifiedCount) throw wrong;

  const user = await User.findOneAndUpdate({ mobile }, { $setOnInsert: { mobile } }, { upsert: true, returnDocument: 'after' });
  res.cookie(COOKIE, await signToken(user._id), { ...cookieOptions, maxAge: 30 * 86400e3 });
  res.json({ user: await publicUser(user) });
}

export function logout(_req, res) {
  res.clearCookie(COOKIE, cookieOptions);
  res.json({ ok: true });
}

const publicUser = async (u) => ({
  mobile: u.mobile,
  name: u.name ?? '',
  isAdmin: isAdmin(u),
  hasShop: Boolean(await Shop.exists({ owner: u._id })),
});

export async function me(req, res) {
  res.json({ user: req.user ? await publicUser(req.user) : null });
}
