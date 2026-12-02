import logger from '../config/logger.js';

export const notFound = (req, res) => {
  res.status(404).json({ message: `Route not found: ${req.originalUrl}` });
};

export const errorHandler = (err, req, res, next) => {
  const statusCode = err.statusCode || 500;

  logger.error({ err, method: req.method, url: req.originalUrl }, 'Request failed');

  res.status(statusCode).json({
    message: statusCode === 500 ? 'Internal server error' : err.message,
  });
};