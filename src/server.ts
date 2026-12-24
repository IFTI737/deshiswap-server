import app from './app';
import { connectDB, disconnectDB } from './config/db';
import env from './config/env';

/** Local development and normal Node hosting. Vercel uses api/index.ts instead. */
const startServer = async (): Promise<void> => {
  try {
    await connectDB();
    console.log('MongoDB connected');
  } catch (error) {
    console.error('MongoDB connection failed:', error instanceof Error ? error.message : error);
    process.exit(1);
  }

  const server = app.listen(env.PORT, () => {
    console.log(`DeshiSwap API listening on http://localhost:${env.PORT}`);
  });

  const shutdown = (): void => {
    server.close(() => void disconnectDB().then(() => process.exit(0)));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
};

void startServer();
