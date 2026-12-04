import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import pinoHttp from 'pino-http';
import logger from './config/logger.js';
import connectDB from './config/db.js';
import healthRoutes from './routes/healthRoutes.js';
import authRoutes from './routes/authRoutes.js'; // <--- YEH NAYI LINE ADD HUI HAI
import { notFound, errorHandler } from './middleware/errorHandler.js';

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.use(pinoHttp({ logger }));

app.use('/health', healthRoutes);
app.use('/api/auth', authRoutes); // <--- YEH NAYI LINE ADD HUI HAI

app.use(notFound);
app.use(errorHandler);

const startServer = async () => {
  try {
    await connectDB();

    app.listen(PORT, (error) => {
      if (error) {
        logger.error(
          { err: { name: error.name, message: error.message } },
          'Failed to bind server port'
        );
        mongoose.connection.close().finally(() => process.exit(1));
        return;
      }
      logger.info(`Server running on port ${PORT}`);
    });
  } catch (error) {
    logger.error({ err: { name: error.name, message: error.message } }, 'Failed to start server');
    process.exit(1);
  }
};

startServer();