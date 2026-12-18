const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../database');
const auth = require('../middleware/auth');
const router = express.Router();

// ========== REGISTER ==========
router.post('/register', async (req, res) => {
  try {
    const { name, email, password, contact, role } = req.body;

    if (!name || !email || !password || !contact || !role) {
      return res.status(400).json({ error: 'All fields are required' });
    }

    // Check existing user
    db.get('SELECT id FROM users WHERE email = ?', [email], async (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      if (row) return res.status(400).json({ error: 'User already exists' });

      const hashedPassword = await bcrypt.hash(password, 10);

      db.run(
        'INSERT INTO users (name, email, password, contact, role) VALUES (?, ?, ?, ?, ?)',
        [name, email, hashedPassword, contact, role],
        function (err) {
          if (err) return res.status(500).json({ error: err.message });

          res.status(201).json({
            message: '✅ User Registered Successfully',
            user: {
              id: this.lastID,
              name,
              email,
              role
            }
          });
        }
      );
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ========== LOGIN ==========
router.post('/login', (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    db.get('SELECT * FROM users WHERE email = ?', [email], async (err, user) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!user) return res.status(400).json({ error: 'User not found' });

      const isMatch = await bcrypt.compare(password, user.password);
      if (!isMatch) return res.status(400).json({ error: 'Invalid password' });

      const token = jwt.sign(
        { id: user.id, role: user.role, name: user.name },
        process.env.JWT_SECRET,
        { expiresIn: '7d' }
      );

      res.json({
        message: '✅ Login Successful',
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          contact: user.contact,
          role: user.role
        }
      });
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ========== GET CURRENT USER ==========
router.get('/me', auth, (req, res) => {
  db.get(
    'SELECT id, name, email, contact, role FROM users WHERE id = ?',
    [req.user.id],
    (err, user) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!user) return res.status(404).json({ error: 'User not found' });
      res.json(user);
    }
  );
});

module.exports = router;