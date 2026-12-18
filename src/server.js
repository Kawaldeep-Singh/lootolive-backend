import { app } from './app.js';
import { closeDb, connectDb } from './config/db.js';
import { env } from './config/env.js';
import { seed } from './seed.js';

await connectDb();
await seed();
const server = app.listen(env.port, (err) => {
  if (err) throw err;
  console.log(`Backend: http://localhost:${env.port}`);
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => server.close(async () => {
    await closeDb();
    process.exit(0);
  }));
}
