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

// Import routes
const authRoutes = require('./routes/authRoutes');
const propertyRoutes = require('./routes/propertyRoutes');
const reservationRoutes = require('./routes/reservationRoutes');

class Server {
  constructor() {
    this.app = express();
    this.port = process.env.PORT || 3000;
    this.setupMiddleware();
    this.setupRoutes();
    this.setupErrorHandling();
  }

  setupMiddleware() {
    // Security middleware
    this.app.use(helmet);
    this.app.use(cors);
    this.app.use(compression);
    
    // Request processing middleware
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true, limit: '10mb' }));
    
    // Custom middleware
    this.app.use(sanitizeRequest);
    this.app.use(requestLogger);
    
    // Rate limiting
    this.app.use(generalLimiter);
    
    // Trust proxy for rate limiting behind reverse proxy
    this.app.set('trust proxy', 1);
  }

  setupRoutes() {
    // Health check endpoint
    this.app.get('/health', healthCheck);
    this.app.get('/api/health', healthCheck);
    
    // API routes with specific rate limiting
    this.app.use('/api/auth', authLimiter, authRoutes);
    this.app.use('/api/properties', propertyRoutes);
    this.app.use('/api/reservations', reservationLimiter, reservationRoutes);
    
    // API info endpoint
    this.app.get('/api', (req, res) => {
      res.json({
        success: true,
        message: 'Airbnb Clone API',
        version: '1.0.0',
        endpoints: {
          auth: '/api/auth',
          properties: '/api/properties',
          reservations: '/api/reservations',
          health: '/api/health'
        },
        documentation: 'See README for API documentation'
      });
    });
  }

  setupErrorHandling() {
    // 404 handler for unmatched routes
    this.app.use(notFound);
    
    // Global error handler
    this.app.use(errorHandler);
  }

  async start() {
    try {
      // Connect to database
      await database.connect();
      
      // Start server
      this.server = this.app.listen(this.port, () => {
        console.log(`
🚀 Server running in ${process.env.NODE_ENV || 'development'} mode
📡 Listening on port ${this.port}
🌐 API URL: http://localhost:${this.port}/api
🏥 Health check: http://localhost:${this.port}/health
        `);
      });

      // Graceful shutdown handling
      this.setupGracefulShutdown();
      
    } catch (error) {
      console.error('Failed to start server:', error);
      process.exit(1);
    }
  }

  setupGracefulShutdown() {
    // Handle various shutdown signals
    const shutdownSignals = ['SIGTERM', 'SIGINT', 'SIGUSR2'];
    
    shutdownSignals.forEach(signal => {
      process.on(signal, () => {
        console.log(`\n🛑 Received ${signal}. Starting graceful shutdown...`);
        this.shutdown();
      });
    });

    // Handle uncaught exceptions
    process.on('uncaughtException', (error) => {
      console.error('Uncaught Exception:', error);
      this.shutdown(1);
    });

    // Handle unhandled promise rejections
    process.on('unhandledRejection', (reason, promise) => {
      console.error('Unhandled Rejection at:', promise, 'reason:', reason);
      this.shutdown(1);
    });
  }

  async shutdown(exitCode = 0) {
    try {
      console.log('🔄 Closing HTTP server...');
      
      // Close HTTP server
      if (this.server) {
        await new Promise((resolve) => {
          this.server.close(resolve);
        });
        console.log('✅ HTTP server closed');
      }

      // Close database connection
      console.log('🔄 Closing database connection...');
      await database.disconnect();
      console.log('✅ Database connection closed');

      console.log('✅ Graceful shutdown completed');
      process.exit(exitCode);
      
    } catch (error) {
      console.error('❌ Error during shutdown:', error);
      process.exit(1);
    }
  }
}

// Create and start server
const server = new Server();

// Start server only if this file is run directly
if (require.main === module) {
  server.start().catch((error) => {
    console.error('Failed to start application:', error);
    process.exit(1);
  });
}

module.exports = server;

