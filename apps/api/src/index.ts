import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { CartModel } from './models/index.js';
import { seedDatabase } from './seed/seedService.js';
import { releaseExpiredReservations } from './services/orderService.js';

async function start() {
  await connectDatabase();
  await CartModel.updateMany({ userId: null }, { $unset: { userId: '' } }).catch(() => {});
  await CartModel.updateMany({ guestSessionId: null }, { $unset: { guestSessionId: '' } }).catch(() => {});
  await CartModel.syncIndexes().catch((err) => {
    logger.warn('Cart index sync skipped', { err: String(err) });
  });
  const seeded = await seedDatabase({ reset: false });
  logger.info('Database ready', seeded);

  const sweepTimer = setInterval(() => {
    releaseExpiredReservations().catch((err) => {
      logger.warn('Reservation expiry sweep failed', { err: String(err) });
    });
  }, 60_000);
  sweepTimer.unref();

  const app = createApp();
  const server = app.listen(env.port, '0.0.0.0', () => {
    logger.info(`TRAK Express API listening on http://0.0.0.0:${env.port}`);
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info('Graceful shutdown initiated', { signal });
    clearInterval(sweepTimer);
    server.close(async () => {
      try {
        await disconnectDatabase();
        logger.info('TRAK Express API shutdown complete');
        process.exit(0);
      } catch (err) {
        logger.error('Error during DB disconnect', {
          error: err instanceof Error ? err.message : String(err),
        });
        process.exit(1);
      }
    });
    setTimeout(() => {
      logger.warn('Forced shutdown after timeout');
      process.exit(1);
    }, 10_000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((err) => {
  logger.error('Failed to start TRAK API', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
