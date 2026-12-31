import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import pinoHttp from 'pino-http';
import logger from './config/logger.js';
import connectDB from './config/db.js';
import healthRoutes from './routes/healthRoutes.js';
import authRoutes from './routes/authRoutes.js';
import noteRoutes from './routes/noteRoutes.js';
import errorMiddleware from './middleware/errorHandler.js';

const app = express();
const PORT = process.env.PORT || 5000;
const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: 'http://localhost:5173',
  },
});

io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) {
    return next(new Error('Authentication error: token missing'));
  }
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (typeof decoded.exp !== 'number') {
      return next(new Error('Authentication error: token expiry missing'));
    }
    socket.userId = decoded.id;
    socket.data.userId = decoded.id;
    socket.data.tokenExpiresAt = decoded.exp * 1000;
    return next();
  } catch {
    return next(new Error('Authentication error: invalid token'));
  }
});

const MAX_TIMER_DELAY = 2147483647;

const scheduleSocketExpiry = (socket) => {
  const expiresAt = socket.data.tokenExpiresAt;
  if (!expiresAt) return;

  const remaining = expiresAt - Date.now();
  if (remaining <= 0) {
    socket.disconnect(true);
    return;
  }

  socket.expiryTimer = setTimeout(() => {
    if (!socket.connected) return;
    if (Date.now() >= expiresAt) {
      logger.info(`Socket session expired for user: ${socket.userId}`);
      socket.disconnect(true);
      return;
    }
    scheduleSocketExpiry(socket);
  }, Math.min(remaining, MAX_TIMER_DELAY));
};

io.on('connection', (socket) => {
  if (socket.userId) {
    void socket.join(socket.userId);
    logger.info(`Socket connected for user: ${socket.userId}`);
    scheduleSocketExpiry(socket);
  }
  socket.on('disconnect', () => {
    if (socket.expiryTimer) clearTimeout(socket.expiryTimer);
    logger.info(`Socket disconnected for user: ${socket.userId}`);
  });
});

app.set('io', io);

app.use(helmet()); 
app.use(cors({ origin: 'http://localhost:5173' })); 
app.use(express.json());
app.use(pinoHttp({ logger }));

app.use('/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/notes', noteRoutes);

app.use(errorMiddleware.notFound);
app.use(errorMiddleware.errorHandler);

try {
  await connectDB();
} catch (error) {
  
  logger.error({ err: error }, 'Failed to connect to DB on startup');
  process.exit(1);
}

const startServer = async () => {
  try {
    if (!process.env.JWT_SECRET) {
      logger.error('FATAL ERROR: JWT_SECRET is not defined in .env');
      process.exit(1);
    }
    
    httpServer.listen(PORT, (error) => {
      if (error) {
        logger.error(
          { err: { name: error.name, message: error.message } },
          'Failed to bind server port'
        );
        
        mongoose.connection.close()
          
          .catch((err) => logger.error({ err }, 'Error closing mongoose connection'))
          .finally(() => process.exit(1));
          
        return;
      }
      logger.info(`Server running on port ${PORT}`);
    });
  } catch (error) {
    logger.error({ err: { name: error.name, message: error.message } }, 'Failed to start server');
    process.exit(1);
  }
};

if (process.env.NODE_ENV !== 'test') {
  
  startServer().catch((err) => logger.error({ err }, 'Failed to start server'));
}

export default app;