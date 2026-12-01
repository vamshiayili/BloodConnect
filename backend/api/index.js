import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { createApp } from '../app.js';

const app = createApp();

export default async function handler(req, res) {
  const urlPath = (req.url || '/').split('?')[0];
  const isHealthOrRoot = urlPath === '/' || urlPath === '/api/health';

  if (isHealthOrRoot) {
    if (process.env.MONGO_URI && mongoose.connection.readyState !== 1) {
      try {
        await connectDB();
      } catch {
        // Health/root endpoints stay responsive and report dbConnected: false
      }
    }
    return app(req, res);
  }

  try {
    await connectDB();
  } catch (err) {
    console.error('[Serverless DB] Connection failed:', err.message);
    return res.status(503).json({
      message: 'Database service unavailable. Verify MONGO_URI and network access configuration.'
    });
  }

  return app(req, res);
}
