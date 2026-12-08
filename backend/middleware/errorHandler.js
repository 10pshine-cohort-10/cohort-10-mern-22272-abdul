import logger from '../config/logger.js';

const notFound = (req, res) => {
  res.status(404).json({ message: `Route not found: ${req.originalUrl}` });
};

const errorHandler = (err, req, res, next) => {
  let statusCode = res.statusCode !== 200 ? res.statusCode : (err.statusCode || 500);
  
  
  if (err.name === 'CastError' && err.kind === 'ObjectId') {
    statusCode = 400;
    err.message = 'Resource not found or invalid ID format';
  }

  if (err.name === 'ValidationError') {
    statusCode = 400;
  }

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

export default {
  notFound,
  errorHandler,
};