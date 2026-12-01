import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import mongoose from 'mongoose';
import { generalLimiter } from './middleware/rateLimiters.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

import authRoutes from './routes/authRoutes.js';
import donorRoutes from './routes/donorRoutes.js';
import bloodBankRoutes from './routes/bloodBankRoutes.js';
import requestRoutes from './routes/requestRoutes.js';
import hospitalRoutes from './routes/hospitalRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import complaintRoutes from './routes/complaintRoutes.js';
import verificationFileRoutes from './routes/verificationFileRoutes.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' }
    })
  );
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || allowedOrigins.includes(origin)) {
          return cb(null, true);
        }
        const corsErr = new Error('Not allowed by CORS policy');
        corsErr.statusCode = 403;
        return cb(corsErr);
      },
      credentials: true
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser());
  if (process.env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
  }

  app.get('/', (req, res) => {
    res.json({
      status: 'ok',
      service: 'BloodConnect Backend API',
      dbConnected: mongoose.connection.readyState === 1,
      health: '/api/health'
    });
  });

  app.use('/api', generalLimiter);

  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      service: 'BloodConnect API',
      dbConnected: mongoose.connection.readyState === 1,
      timestamp: new Date().toISOString()
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/donors', donorRoutes);
  app.use('/api/blood-banks', bloodBankRoutes);
  app.use('/api/requests', requestRoutes);
  app.use('/api/hospitals', hospitalRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/complaints', complaintRoutes);
  app.use('/api/verifications', verificationFileRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
