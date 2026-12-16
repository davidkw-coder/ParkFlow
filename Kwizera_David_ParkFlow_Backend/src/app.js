import express from 'express';
import authRoutes from './routes/authRoutes.js';
import facilityRoutes from './routes/facilityRoutes.js';
import slotRoutes from './routes/slotRoutes.js';
import vehicleRoutes from './routes/vehicleRoutes.js';
import sessionRoutes from './routes/sessionRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import auditLogRoutes from './routes/auditLogRoutes.js';
import { errorHandler, notFound } from './middleware/errorMiddleware.js';
import { pool } from './config/db.js';
import { config } from './config/env.js';

const app = express();

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Resource-Policy': 'same-site',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none';",
  });
  next();
});
app.use((req, res, next) => {
  const origin = req.get('origin');
  if (!origin) return next();
  if (!config.clientUrls.includes(origin)) {
    return res.status(403).json({ success: false, message: 'Origin is not allowed.' });
  }
  res.set('Access-Control-Allow-Origin', origin);
  res.set('Vary', 'Origin');
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  return next();
});
app.use(express.json({ limit: '16kb' }));
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    return res.status(200).json({
      success: true,
      message: 'ParkFlow API is healthy',
      data: { application: 'ParkFlow Backend', status: 'healthy', database: 'connected', environment: config.nodeEnv, timestamp: new Date().toISOString() },
    });
  } catch {
    return res.status(503).json({
      success: false,
      message: 'ParkFlow API is unhealthy',
      data: { application: 'ParkFlow Backend', status: 'unhealthy', database: 'disconnected', environment: config.nodeEnv, timestamp: new Date().toISOString() },
    });
  }
});
app.use('/api/auth', authRoutes);
app.use('/api/facilities', facilityRoutes);
app.use('/api/slots', slotRoutes);
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/audit-logs', auditLogRoutes);
app.use(notFound);
app.use(errorHandler);

export default app;
