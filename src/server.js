require('dotenv').config();
const express = require('express');
const database = require('./config/database');
const { errorHandler, notFound } = require('./middleware/errorHandler');
const {
  generalLimiter,
  authLimiter,
  reservationLimiter,
  cors,
  helmet,
  compression,
  sanitizeRequest,
  requestLogger,
  healthCheck
} = require('./middleware/security');

const authRoutes = require('./routes/authRoutes');
const propertyRoutes = require('./routes/propertyRoutes');
const reservationRoutes = require('./routes/reservationRoutes');
const paymentRoutes = require('./routes/paymentRoutes');

const app = express();
const port = process.env.PORT || 3000;

// Middleware setup
app.use(helmet);
app.use(cors);
app.use(compression);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(sanitizeRequest);
app.use(requestLogger);
app.use(generalLimiter);
app.set('trust proxy', 1);

// Routes
app.get('/health', healthCheck);
app.get('/api/health', healthCheck);

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/properties', propertyRoutes);
app.use('/api/reservations', reservationLimiter, reservationRoutes);
app.use('/api/payments', reservationLimiter, paymentRoutes);

app.get('/api', (req, res) => {
  res.json({
    success: true,
    message: 'Airbnb Clone API',
    version: '1.0.0',
    endpoints: {
      auth: '/api/auth',
      properties: '/api/properties',
      reservations: '/api/reservations',
      payments: '/api/payments'
    }
  });
});

// Error handling
app.use(notFound);
app.use(errorHandler);

// Graceful shutdown
const gracefulShutdown = async (signal) => {
  console.log(`\nReceived ${signal}. Shutting down gracefully...`);
  
  if (server) {
    server.close(() => {
      console.log('HTTP server closed');
      database.disconnect().then(() => {
        console.log('Database connection closed');
        process.exit(0);
      });
    });
  }
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Start server
const startServer = async () => {
  try {
    await database.connect();
    
    const server = app.listen(port, () => {
      console.log(`Server running on port ${port}`);
      console.log(`API: http://localhost:${port}/api`);
      console.log(`Health: http://localhost:${port}/health`);
    });
    
    return server;
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

if (require.main === module) {
  startServer();
}

module.exports = app;

