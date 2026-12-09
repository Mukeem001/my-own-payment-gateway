import { app } from './app';
import { connectToDatabase } from './config/database';
import { env } from './config/env';
import { startKeepAlive } from './services/keep-alive.service';

async function startServer() {
  await connectToDatabase();

  app.listen(env.port, () => {
    console.info(`Backend listening on http://localhost:${env.port}.`);
    if (env.keepAliveUrl) {
      startKeepAlive(env.keepAliveUrl);
      console.info('Configured 10-minute keep-alive health checks.');
    }
  });
}

void startServer().catch((error: unknown) => {
  console.error('Backend startup failed. Check MongoDB and MONGODB_URI.', error);
  process.exitCode = 1;
});
