import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import authRouter from './routes/auth.route';
import appUpdateRouter from './routes/app-update.route';
import apkManagementRouter from './routes/apk-management.route';
import dataRouter from './routes/data.route';
import healthRouter from './routes/health.route';
import { checkoutOrdersRouter, merchantOrdersRouter } from './routes/merchant-checkout.route';
import paymentOrdersRouter from './routes/payment-orders.route';
import { apkManagementPage } from './views/apk-management-page';

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: env.corsOrigins }));
app.use(express.json({ limit: '100kb' }));
app.use('/api/auth', authRouter);
app.use('/api/app-update', appUpdateRouter);
app.use('/api/apk-management', apkManagementRouter);
app.use('/api/health', healthRouter);
app.use('/api/merchant/orders', merchantOrdersRouter);
app.use('/api/checkout/orders', checkoutOrdersRouter);
app.use('/api/payment-orders', paymentOrdersRouter);
app.use('/api', dataRouter);

app.get('/', (_request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  );
  response.type('html').send(apkManagementPage);
});

app.use((_request, response) => {
  response.status(404).json({ error: 'Route not found.' });
});

app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
  console.error('Unhandled API error.', error);
  response.status(500).json({ error: 'Internal server error.' });
});

export { app };
