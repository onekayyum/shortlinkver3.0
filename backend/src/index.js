const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const dotenv = require('dotenv');
const { initDatabase } = require('./db/db');
const { appendSystemLog } = require('./utils/system-log.utils');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Security Middlewares
app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

// General Rate Limiter (100 requests per 15 minutes per IP)
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: 'Too many requests from this IP, please try again later.'
});
app.use('/api', generalLimiter);

// Routes
app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/links', require('./routes/links.routes'));
app.use('/api/analytics', require('./routes/analytics.routes'));
app.use('/api/bio', require('./routes/bio.routes'));
app.use('/api/admin', require('./routes/admin.routes'));

// Redirect Route (Short link resolution)
app.use('/', require('./routes/redirect.routes'));

// Error handling
app.use(async (err, req, res, next) => {
  console.error(err.stack);
  await appendSystemLog({
    type: 'error',
    level: 'error',
    message: err.message || 'Unhandled server error',
    path: req.originalUrl,
    method: req.method
  });
  res.status(500).json({ error: 'Internal Server Error' });
});

const startServer = async () => {
  try {
    await initDatabase();
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server', error);
    process.exit(1);
  }
};

startServer();
