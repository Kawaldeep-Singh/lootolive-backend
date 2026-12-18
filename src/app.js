import path from 'node:path';
import express from 'express';
import { ROOT } from './config/env.js';
import { errorHandler, loadUser, notFound } from './middleware/index.js';
import { image } from './controllers/shops.js';
import routes from './routes/index.js';

export const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  next();
});
app.use('/uploads', express.static(path.join(ROOT, 'uploads'), { index: false, maxAge: '30d' }));
app.get('/uploads/:name', image);
app.use(express.json({ limit: '50kb' }));
app.use('/api', loadUser, routes);
app.use(notFound);
app.use(errorHandler);
