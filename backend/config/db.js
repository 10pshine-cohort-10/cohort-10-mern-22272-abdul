import mongoose from 'mongoose';
import logger from './logger.js';

const connectDB = async () => {
  const uri = process.env.NODE_ENV === 'test' 
    ? process.env.MONGODB_URI_TEST || 'mongodb://127.0.0.1:27017/notes-app-test'
    : process.env.MONGODB_URI;

  if (!uri) {
    throw new Error('MONGODB_URI is not set in the environment');
  }

  try {
    await mongoose.connect(uri);
    logger.info('MongoDB connected');
  } catch (error) {
    logger.error({ err: { name: error.name, message: error.message } }, 'MongoDB connection failed');
    throw error;
  }
};

export default connectDB;