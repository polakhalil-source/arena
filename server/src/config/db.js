import mongoose from 'mongoose';
import { env } from './env.js';

const ATTEMPTS = 8;
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

mongoose.set('strictQuery', true);

/** The database often starts a few seconds after the app does, so give it time before giving up. */
export async function connectDB() {
  mongoose.connection.on('disconnected', () => console.warn('⚠️  MongoDB disconnected'));
  mongoose.connection.on('reconnected', () => console.log('✅ MongoDB reconnected'));
  for (let attempt = 1; ; attempt += 1) {
    try {
      await mongoose.connect(env.MONGO_URI, { serverSelectionTimeoutMS: 10_000 });
      console.log(`✅ MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
      return;
    } catch (err) {
      console.error(`❌ MongoDB connection error (attempt ${attempt} of ${ATTEMPTS}): ${err.message}`);
      if (attempt === ATTEMPTS) throw err;
      await sleep(attempt * 1000);
    }
  }
}
