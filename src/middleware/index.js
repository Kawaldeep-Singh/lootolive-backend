import { jwtVerify, SignJWT } from 'jose';
import multer from 'multer';
import { env } from '../config/env.js';
import { Shop, User } from '../models/index.js';
import { AppError } from '../utils/errors.js';

const key = new TextEncoder().encode(env.jwtSecret);
export const COOKIE = 'looto_token';
export const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: env.isProd, path: '/' };

export const signToken = (userId) =>
  new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(String(userId)).setIssuedAt().setExpirationTime('30d').sign(key);

/** Request ka hissa check karke saaf data req.valid mein rakhta hai. */
export const validate = (schema, from = 'body') => (req, _res, next) => {
  const r = schema.safeParse(req[from] ?? {});
  if (!r.success) {
    const fields = {};
    for (const i of r.error.issues) fields[i.path[0] ?? 'form'] ??= i.message;
    throw new AppError(422, 'Please check the highlighted details', fields);
  }
  req.valid = { ...req.valid, ...r.data };
  next();
};

export async function loadUser(req, _res, next) {
  const token = req.headers.cookie?.match(new RegExp(`(?:^|; )${COOKIE}=([^;]+)`))?.[1];
  if (token) {
    const payload = await jwtVerify(token, key, { algorithms: ['HS256'] }).then((r) => r.payload, () => null);
    if (payload) req.user = await User.findById(payload.sub);
  }
  next();
}

export const isAdmin = (user) => env.adminMobiles.includes(user.mobile);

export function requireUser(req, _res, next) {
  if (!req.user) throw new AppError(401, 'Please log in first');
  next();
}

export function requireAdmin(req, _res, next) {
  if (!req.user) throw new AppError(401, 'Please log in first');
  if (!isAdmin(req.user)) throw new AppError(403, 'Only admins can do this');
  next();
}

export const requireShop = ({ approved = false } = {}) => async (req, _res, next) => {
  if (!req.user) throw new AppError(401, 'Please log in first');
  req.shop = await Shop.findOne({ owner: req.user._id }).populate('city');
  if (!req.shop) throw new AppError(403, 'Register your shop first');
  if (approved && req.shop.status !== 'approved') throw new AppError(403, 'You can do this once your shop is approved');
  next();
};

export const uploadImage = multer({ storage: multer.memoryStorage(), limits: { fileSize: 3 * 1024 * 1024, files: 1 } }).single('image');

export const notFound = () => {
  throw new AppError(404, 'Not found');
};

export function errorHandler(err, _req, res, _next) {
  if (err instanceof multer.MulterError) {
    err = new AppError(422, 'Invalid photo', { image: err.code === 'LIMIT_FILE_SIZE' ? 'Photo must be under 3 MB' : 'Upload one photo only' });
  } else if (err.type === 'entity.parse.failed') err = new AppError(400, 'Invalid data format');
  else if (err.type === 'entity.too.large') err = new AppError(413, 'Request is too large');
  if (!(err instanceof AppError)) {
    console.error(err);
    err = new AppError(500, 'Something went wrong. Please try again shortly');
  }
  res.status(err.status).json({ error: { message: err.message, fields: err.fields ?? {} } });
}
