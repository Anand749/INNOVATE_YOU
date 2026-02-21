const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const path = require('path');

dotenv.config();

const app = express();

// ─── CORS ─────────────────────────────────────────────────────────────────────
// TODO: Restrict origins in production — do NOT use '*' in live deployment
app.use(cors({ origin: '*' }));

// ─── Body Parsers ─────────────────────────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ─── Rate Limiter ─────────────────────────────────────────────────────────────
const { generalLimiter } = require('./middleware/rateLimiter');
app.use('/api', generalLimiter);

// ─── Static Files (Frontend) ───────────────────────────────────────────────────
app.use(express.static(path.join(__dirname, 'public')));

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use('/api/auth',        require('./routes/auth'));
app.use('/api/complaints',  require('./routes/complaints'));
app.use('/api/admins',      require('./routes/admins'));
app.use('/api/leaderboard', require('./routes/leaderboard'));
app.use('/api/feed',        require('./routes/feed'));
app.use('/api/upload',      require('./routes/upload'));
app.use('/api/departments', require('./routes/departments'));

// ─── Serve Frontend SPA-style ─────────────────────────────────────────────────
app.get('*', (req, res) => {
  if (!req.path.startsWith('/api')) {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  }
});

// ─── Global Error Handler ─────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('[Error]', err);
  const status = err.status || 500;
  res.status(status).json({
    code: err.code || 'INTERNAL_ERROR',
    message: err.message || 'An unexpected error occurred',
    details: process.env.NODE_ENV === 'development' ? err.stack : undefined
  });
});

// ─── MongoDB Connection + Server Start ────────────────────────────────────────
const PORT = process.env.PORT || 5000;

mongoose.connect(process.env.MONGODB_URI)
  .then(() => {
    console.log('✅ MongoDB connected');
    app.listen(PORT, () => {
      console.log(`🚀 CivicPulse server running on http://localhost:${PORT}`);
    });
  })
  .catch(err => {
    console.error('❌ MongoDB connection error:', err.message);
    process.exit(1);
  });

module.exports = app;
