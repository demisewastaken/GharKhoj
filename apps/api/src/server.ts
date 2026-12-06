import { buildApp } from './app.js';
import { loadEnv } from './env.js';

async function main() {
  const env = loadEnv();
  const { app } = await buildApp(env);

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'Shutting down GharKhoj API');
    await app.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({
    host: env.HOST,
    port: env.PORT,
  });
}

main().catch((err) => {
  console.error('Failed to start GharKhoj API:', err);
  process.exit(1);
});
