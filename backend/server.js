const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

// Database initialize
require('./database');

const app = express();

// ========== MIDDLEWARE ==========
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ========== STATIC FOLDER (Images) ==========
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ========== ROUTES ==========
app.use('/api/auth', require('./routes/auth'));
app.use('/api/waste', require('./routes/waste'));

// ========== TEST ROUTE ==========
app.get('/', (req, res) => {
  res.json({
    message: '🚀 Waste2Wealth API Running (SQLite)',
    version: '1.0.0',
    database: 'SQLite',
    endpoints: {
      auth: '/api/auth',
      waste: '/api/waste'
    }
  });
});

// ========== ERROR HANDLER ==========
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: err.message || 'Something went wrong!' });
});

// ========== START ==========
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`🌐 http://localhost:${PORT}`);
});