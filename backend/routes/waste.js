const express = require('express');
const db = require('../database');
const auth = require('../middleware/auth');
const upload = require('../middleware/upload');
const router = express.Router();

// ========== UPLOAD WASTE ==========
router.post('/upload', auth, upload.single('image'), (req, res) => {
  if (req.user.role !== 'WasteManager') {
    return res.status(403).json({ error: 'Only Waste Manager can upload' });
  }

  const { location, latitude, longitude, wasteType, weight, price } = req.body;
  if (!location || !latitude || !longitude || !wasteType || !weight || !price) {
    return res.status(400).json({ error: 'All fields are required' });
  }

  db.get('SELECT * FROM users WHERE id = ?', [req.user.id], (err, user) => {
    if (err || !user) return res.status(404).json({ error: 'User not found' });

    let imageUrl = req.file
      ? `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`
      : `https://via.placeholder.com/300x180/2E7D32/FFFFFF?text=${wasteType}`;

    db.run(
      `INSERT INTO waste 
      (location, latitude, longitude, waste_type, weight, price, image, uploaded_by, uploaded_by_name, contact, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Available')`,
      [location, latitude, longitude, wasteType, weight, price, imageUrl, req.user.id, user.name, user.contact],
      function (err) {
        if (err) return res.status(500).json({ error: err.message });
        db.get('SELECT * FROM waste WHERE id = ?', [this.lastID], (err, waste) => {
          res.status(201).json({ message: '✅ Waste Uploaded', waste });
        });
      }
    );
  });
});

// ========== GET ALL AVAILABLE (Industry - Sold waste HIDE aagum) ==========
router.get('/all', auth, (req, res) => {
  db.all(
    'SELECT * FROM waste WHERE status = ? ORDER BY created_at DESC',
    ['Available'],
    (err, waste) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(waste);
    }
  );
});

// ========== MY UPLOADS (Manager - All status varum) ==========
router.get('/my', auth, (req, res) => {
  if (req.user.role !== 'WasteManager') {
    return res.status(403).json({ error: 'Only Manager' });
  }
  db.all(
    'SELECT * FROM waste WHERE uploaded_by = ? ORDER BY created_at DESC',
    [req.user.id],
    (err, waste) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(waste);
    }
  );
});

// ========== BUY WASTE (Industry) + Transaction Record ==========
router.put('/buy/:id', auth, (req, res) => {
  if (req.user.role !== 'Industry') {
    return res.status(403).json({ error: 'Only Industry can buy' });
  }

  db.get('SELECT * FROM waste WHERE id = ?', [req.params.id], (err, waste) => {
    if (err || !waste) return res.status(404).json({ error: 'Waste not found' });
    if (waste.status === 'Sold') return res.status(400).json({ error: 'Already sold' });

    db.get('SELECT * FROM users WHERE id = ?', [req.user.id], (err, buyer) => {
      if (err || !buyer) return res.status(404).json({ error: 'Buyer not found' });

      // 1. Update waste status
      db.run(
        'UPDATE waste SET status = ?, buyer_id = ?, buyer_name = ?, sold_at = CURRENT_TIMESTAMP WHERE id = ?',
        ['Sold', req.user.id, buyer.name, req.params.id],
        function (err) {
          if (err) return res.status(500).json({ error: err.message });

          // 2. Create transaction record
          db.run(
            `INSERT INTO transactions 
            (waste_id, seller_id, seller_name, buyer_id, buyer_name, waste_type, location, weight, price)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [waste.id, waste.uploaded_by, waste.uploaded_by_name, req.user.id, buyer.name, waste.waste_type, waste.location, waste.weight, waste.price],
            function (err) {
              if (err) return res.status(500).json({ error: err.message });
              res.json({ message: '✅ Purchase Successful', transactionId: this.lastID });
            }
          );
        }
      );
    });
  });
});

// ========== MANUAL MARK AS SOLD (Manager) ==========
router.put('/mark-sold/:id', auth, (req, res) => {
  if (req.user.role !== 'WasteManager') {
    return res.status(403).json({ error: 'Only Manager can mark sold' });
  }

  db.get('SELECT * FROM waste WHERE id = ?', [req.params.id], (err, waste) => {
    if (err || !waste) return res.status(404).json({ error: 'Waste not found' });

    if (waste.uploaded_by !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    db.run(
      'UPDATE waste SET status = ?, sold_at = CURRENT_TIMESTAMP WHERE id = ?',
      ['Sold', req.params.id],
      function (err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: '✅ Marked as Sold' });
      }
    );
  });
});

// ========== TRANSACTION HISTORY ==========
router.get('/transactions/history', auth, (req, res) => {
  const { from, to } = req.query;
  let query = '';
  let params = [];

  if (req.user.role === 'WasteManager') {
    query = 'SELECT * FROM transactions WHERE seller_id = ?';
    params = [req.user.id];
  } else {
    query = 'SELECT * FROM transactions WHERE buyer_id = ?';
    params = [req.user.id];
  }

  // Date filter
  if (from && to) {
    query += ' AND DATE(transaction_date) BETWEEN ? AND ?';
    params.push(from, to);
  } else if (from) {
    query += ' AND DATE(transaction_date) >= ?';
    params.push(from);
  } else if (to) {
    query += ' AND DATE(transaction_date) <= ?';
    params.push(to);
  }

  query += ' ORDER BY transaction_date DESC';

  db.all(query, params, (err, transactions) => {
    if (err) return res.status(500).json({ error: err.message });

    // Calculate total
    let total = 0;
    transactions.forEach(t => {
      const price = parseInt(t.price.replace(/[^0-9]/g, '')) || 0;
      total += price;
    });

    res.json({ transactions, total, count: transactions.length });
  });
});

// ========== FILTER BY LOCATION / TYPE / GET SINGLE / DELETE ==========
router.get('/location/:loc', auth, (req, res) => {
  db.all(
    'SELECT * FROM waste WHERE location LIKE ? AND status = ?',
    [`%${req.params.loc}%`, 'Available'],
    (err, waste) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(waste);
    }
  );
});

router.get('/type/:type', auth, (req, res) => {
  db.all(
    'SELECT * FROM waste WHERE waste_type = ? AND status = ?',
    [req.params.type, 'Available'],
    (err, waste) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(waste);
    }
  );
});

router.get('/:id', auth, (req, res) => {
  db.get('SELECT * FROM waste WHERE id = ?', [req.params.id], (err, waste) => {
    if (err || !waste) return res.status(404).json({ error: 'Not found' });
    res.json(waste);
  });
});

router.delete('/:id', auth, (req, res) => {
  db.get('SELECT * FROM waste WHERE id = ?', [req.params.id], (err, waste) => {
    if (err || !waste) return res.status(404).json({ error: 'Not found' });
    if (waste.uploaded_by !== req.user.id) return res.status(403).json({ error: 'Not authorized' });

    db.run('DELETE FROM waste WHERE id = ?', [req.params.id], function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ message: '✅ Deleted' });
    });
  });
});

module.exports = router;