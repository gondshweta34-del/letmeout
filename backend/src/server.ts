import { env } from './config/env.js';
import { prisma } from './db/prisma.js';
import { buildApp } from './app.js';

async function start() {
  const app = buildApp();

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'Shutting down server');
    await app.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  try {
    await prisma.$connect();
    await app.listen({ port: env.PORT, host: env.HOST });
    app.log.info(`Server listening at http://${env.HOST}:${env.PORT}`);
  } catch (err) {
    app.log.error({ err }, 'Failed to start server');
    await prisma.$disconnect();
    process.exit(1);
  }
}

void start();
