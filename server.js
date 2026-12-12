'use strict';

const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 10000;

app.set('trust proxy', 1);
app.use(cors());
app.use(express.json({ limit: '1mb' }));

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is missing');
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

const ADMIN_USERNAME = process.env.ADMIN_USERNAME;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const TOKEN_SECRET = process.env.TOKEN_SECRET;

if (!ADMIN_USERNAME || !ADMIN_PASSWORD || !TOKEN_SECRET) {
  console.error('Admin environment variables are missing');
  process.exit(1);
}

const sessions = new Map();

function requireAdmin(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');

  if (!sessions.has(token)) {
    return res.status(401).json({
      ok: false,
      message: 'Unauthorized'
    });
  }

  next();
}

async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id BIGSERIAL PRIMARY KEY,
      name TEXT,
      phone TEXT UNIQUE NOT NULL,
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS listings (
      id BIGSERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      category TEXT,
      price NUMERIC DEFAULT 0,
      phone TEXT,
      city TEXT,
      country TEXT DEFAULT 'IR',
      currency TEXT DEFAULT 'تومان',
      description TEXT,
      is_active BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS notifications (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT,
      message TEXT NOT NULL,
      is_read BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  console.log('Database initialized');
}

app.get('/', (req, res) => {
  res.json({
    ok: true,
    message: 'ZARVEX API is running'
  });
});

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, database: 'connected' });
  } catch (error) {
    res.status(500).json({ ok: false });
  }
});

// Public listings
app.get('/listings', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM listings WHERE is_active = TRUE ORDER BY created_at DESC'
    );

    res.json({
      ok: true,
      listings: result.rows
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ ok: false });
  }
});

// Add listing
app.post('/listings', async (req, res) => {
  try {
    const {
      title,
      category,
      price,
      phone,
      city,
      country,
      currency,
      description
    } = req.body;

    if (!title || !phone || !city) {
      return res.status(400).json({
        ok: false,
        message: 'Required fields missing'
      });
    }

    const result = await pool.query(
      `INSERT INTO listings
       (title, category, price, phone, city, country, currency, description)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING *`,
      [
        title,
        category,
        price || 0,
        phone,
        city,
        country || 'IR',
        currency || 'تومان',
        description || ''
      ]
    );

    res.json({
      ok: true,
      listing: result.rows[0]
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ ok: false });
  }
});

// Admin login
app.post('/admin/login', (req, res) => {
  const { username, password } = req.body;

  if (
    username !== ADMIN_USERNAME ||
    password !== ADMIN_PASSWORD
  ) {
    return res.status(401).json({
      ok: false,
      message: 'Wrong username or password'
    });
  }

  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, true);

  res.json({
    ok: true,
    token
  });
});

// Admin users
app.get('/admin/users', requireAdmin, async (req, res) => {
  const result = await pool.query(
    'SELECT * FROM users ORDER BY id DESC'
  );

  res.json({
    ok: true,
    users: result.rows
  });
});

// Activate/deactivate user
app.patch('/admin/users/:id/status', requireAdmin, async (req, res) => {
  try {
    const { active } = req.body;

    if (typeof active !== 'boolean') {
      return res.status(400).json({ ok: false });
    }

    const result = await pool.query(
      'UPDATE users SET is_active=$1 WHERE id=$2 RETURNING *',
      [active, req.params.id]
    );

    res.json({
      ok: true,
      user: result.rows[0]
    });

  } catch (error) {
    res.status(500).json({ ok: false });
  }
});

// Admin listings
app.get('/admin/listings', requireAdmin, async (req, res) => {
  const result = await pool.query(
    'SELECT * FROM listings ORDER BY id DESC'
  );

  res.json({
    ok: true,
    listings: result.rows
  });
});

// Approve/reject listing
app.patch('/admin/listings/:id/status', requireAdmin, async (req, res) => {
  try {
    const { active } = req.body;

    if (typeof active !== 'boolean') {
      return res.status(400).json({ ok: false });
    }

    const result = await pool.query(
      'UPDATE listings SET is_active=$1 WHERE id=$2 RETURNING *',
      [active, req.params.id]
    );

    res.json({
      ok: true,
      listing: result.rows[0]
    });

  } catch (error) {
    res.status(500).json({ ok: false });
  }
});

// Delete listing
app.delete('/admin/listings/:id', requireAdmin, async (req, res) => {
  try {
    await pool.query(
      'DELETE FROM listings WHERE id=$1',
      [req.params.id]
    );

    res.json({
      ok: true,
      message: 'Listing deleted'
    });

  } catch (error) {
    res.status(
