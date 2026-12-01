import { app } from './app';
import { connectToDatabase } from './config/database';
import { env } from './config/env';

async function startServer() {
  await connectToDatabase();

  app.listen(env.port, () => {
    console.info(`Backend listening on http://localhost:${env.port}.`);
  });
}

void startServer().catch((error: unknown) => {
  console.error('Backend startup failed. Check MongoDB and MONGODB_URI.', error);
  process.exitCode = 1;
});
