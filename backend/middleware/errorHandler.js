import logger from '../config/logger.js';

export const notFound = (req, res) => {
  res.status(404).json({ message: `Route not found: ${req.originalUrl}` });
};


export const errorHandler = (err, req, res, next) => {
  const statusCode = res.statusCode !== 200 ? res.statusCode : (err.statusCode || 500);
  const isServerError = statusCode >= 500;

  
  const safeError = {
    name: err.name,
    type: err.type,
    statusCode,
    ...(isServerError && { message: err.message, stack: err.stack }),
  };

  logger[isServerError ? 'error' : 'warn'](
    { err: safeError, method: req.method, url: req.originalUrl },
    'Request failed'
  );

  res.status(statusCode).json({
    message: isServerError ? 'Internal server error' : err.message,
  });
};