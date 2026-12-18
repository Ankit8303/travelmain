import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import authRoutes from './routes/auth.routes.js';
import destinationRoutes from './routes/destination.routes.js';
import aiRoutes from './routes/ai.routes.js';
import wishlistRoutes from './routes/wishlist.routes.js';
import adminRoutes from './routes/admin.routes.js';
import tripRoutes from './routes/trip.routes.js';
import errorHandler from './middleware/errorHandler.js';

const app = express();

// API root — makes the backend's public URL self-describing instead of returning
// Express' default "Cannot GET /" response.
app.get('/', (_req, res) => {
  res.status(200).json({
    service: 'TravelAI API',
    status: 'ok',
    health: '/api/health',
    endpoints: ['/api/auth', '/api/destinations', '/api/ai', '/api/wishlist', '/api/trips'],
  });
});

// Middleware
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:5174',
  process.env.CLIENT_URL,
].filter(Boolean).map(o => o.replace(/\/$/, ''));

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    // Vercel creates a unique *.vercel.app hostname for each frontend deployment.
    // Permit only this frontend project's production and deployment hostnames.
    try {
      const hostname = new URL(origin).hostname;
      const isTravelFrontend =
        hostname === 'travelmain-frontend.vercel.app' ||
        hostname === 'travelmain-m4bi.vercel.app' ||
        (hostname.startsWith('travelmain-frontend-') && hostname.endsWith('.vercel.app')) ||
        (hostname.startsWith('travelmain-m4bi-') && hostname.endsWith('.vercel.app'));

      if (isTravelFrontend) return callback(null, true);
    } catch {
      // Invalid Origin header: reject below.
    }

    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
}));
app.use(express.json());
app.use(cookieParser());

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/destinations', destinationRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/wishlist', wishlistRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/trips', tripRoutes);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', message: 'Server is running' });
});

// Global error handler — MUST be last middleware
app.use(errorHandler);

export default app;
