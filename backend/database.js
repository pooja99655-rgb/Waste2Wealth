const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, 'waste2wealth.db');
const db = new sqlite3.Database(dbPath);

db.run('PRAGMA foreign_keys = ON');

db.serialize(() => {
  // Users table
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      contact TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('WasteManager', 'Industry')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Waste table
  db.run(`
    CREATE TABLE IF NOT EXISTS waste (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      location TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      waste_type TEXT NOT NULL,
      weight TEXT NOT NULL,
      price TEXT NOT NULL,
      image TEXT DEFAULT '',
      uploaded_by INTEGER NOT NULL,
      uploaded_by_name TEXT NOT NULL,
      contact TEXT NOT NULL,
      status TEXT DEFAULT 'Available' CHECK(status IN ('Available', 'Sold')),
      buyer_id INTEGER DEFAULT NULL,
      buyer_name TEXT DEFAULT NULL,
      sold_at DATETIME DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // ========== NEW: Transactions table ==========
  db.run(`
    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      waste_id INTEGER NOT NULL,
      seller_id INTEGER NOT NULL,
      seller_name TEXT NOT NULL,
      buyer_id INTEGER NOT NULL,
      buyer_name TEXT NOT NULL,
      waste_type TEXT NOT NULL,
      location TEXT NOT NULL,
      weight TEXT NOT NULL,
      price TEXT NOT NULL,
      transaction_date DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  console.log('✅ SQLite Database Connected');
  console.log('📁 File:', dbPath);
});

module.exports = db;