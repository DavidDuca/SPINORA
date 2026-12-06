import http from 'http';
import { createSocketServer } from './sockets';
import { ColorGameManager, setColorGame } from './sockets/colorGame';
import { env } from './config/env';
import { connectDb, disconnectDb } from './config/db';
import { createApp } from './app';

async function main() {
  await connectDb();
  const app = createApp();
  const server = http.createServer(app);
  const io = createSocketServer(server);
  const colors = new ColorGameManager(io); setColorGame(colors);
  await colors.start();

  server.listen(env.PORT, '0.0.0.0', () => console.log(`API listening on ${env.PORT}`));

  const shutdown = async (signal: string) => {
    console.log(`${signal} received, shutting down`);
    colors.stop();
    io.close();
    server.close(async () => {
      await disconnectDb();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
