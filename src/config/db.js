import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { env, ROOT } from './env.js';

let devServer;

export async function connectDb() {
  let uri = env.mongoUri;
  if (!uri) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const dbPath = path.join(ROOT, '.data');
    fs.mkdirSync(dbPath, { recursive: true });
    devServer = await MongoMemoryServer.create({ instance: { dbPath, storageEngine: 'wiredTiger' } });
    uri = devServer.getUri('looto');
    console.log('MONGODB_URI khaali hai: local dev MongoDB chal raha hai (data backend/.data mein)');
  }
  await mongoose.connect(uri);
  // Unique indexes hi double booking rokte hain, isliye server inke banne ke baad hi shuru hota hai.
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
}

export async function closeDb() {
  await mongoose.disconnect();
  await devServer?.stop({ doCleanup: false });
}
