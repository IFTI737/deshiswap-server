import mongoose from 'mongoose';
import env from './env';

let connecting: Promise<typeof mongoose> | null = null;

/**
 * Opens the MongoDB connection, or reuses the open one. On Vercel this runs before
 * every request, so a warm function answers at once and a failed attempt is retried.
 */
export const connectDB = async (): Promise<void> => {
  if (mongoose.connection.readyState === 1) {
    return;
  }

  connecting ??= mongoose.connect(env.DB_URI, {
    serverSelectionTimeoutMS: 10_000,
    maxPoolSize: 10,
  });

  try {
    await connecting;
  } finally {
    connecting = null;
  }
};

export const disconnectDB = async (): Promise<void> => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};
