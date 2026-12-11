const express = require("express");
const cors = require("cors");
const Kavenegar = require("kavenegar");
const crypto = require("crypto");
const { Pool } = require("pg");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

const otpStore = new Map();
const resendStore = new Map();
const adminSessions = new Map();

// Home
app.get("/", (req, res) => {
  res.send("ZARVEX API is running");
});

// Health check
app.get("/health", (req, res) => {
  res.json({
    ok: true,
    service: "ZARVEX API"
  });
});

// Send OTP using Kavenegar
function sendKavenegarOtp(phone, code) {
  return new Promise((resolve, reject) => {
    const apiKey = process.env.KAVENEGAR_API_KEY;
    const template = process.env.KAVENEGAR_TEMPLATE;

    if (!apiKey || !template) {
      return reject(
        new Error("Kavenegar configuration is missing")
      );
    }

    const api = Kavenegar.KavenegarApi({
      apikey: apiKey
    });

    api.VerifyLookup(
      {
        receptor: phone,
        token: String(code),
        template: template
      },
      (response, status) => {
        if (status === 200) {
          resolve(response);
        } else {
          reject(new Error("Kavenegar error: " + status));
        }
      }
    );
  });
}

// Send OTP
app.post("/send-otp", async (req, res) => {
  try {
    const phone = String(req.body.phone || "").trim();

    if (!/^09\d{9}$/.test(phone)) {
      return res.status(400).json({
        ok: false,
        message: "Invalid phone number"
      });
    }

    const now = Date.now();

    if (now - (resendStore.get(phone) || 0) < 60000) {
      return res.status(429).json({
        ok: false,
        message: "Please wait 60 seconds"
      });
    }

    const code = Math.floor(
      100000 + Math.random() * 900000
    );

    await sendKavenegarOtp(phone, code);

    otpStore.set(phone, {
      code: String(code),
      expiresAt: now + 120000,
      attempts: 0
    });

    resendStore.set(phone, now);

    res.json({
      ok: true,
      message: "OTP sent successfully"
    });

  } catch (error) {
    console.error(error.message);

    res.status(500).json({
      ok: false,
      message: "Failed to send OTP"
    });
  }
});

// Verify OTP
app.post("/verify-otp", (req, res) => {
  const phone = String(req.body.phone || "").trim();
  const code = String(req.body.code || "").trim();

  if (
    !/^09\d{9}$/.test(phone) ||
    !/^\d{6}$/.test(code)
  ) {
    return res.status(400).json({
      ok: false,
      message: "Invalid information"
    });
  }

  const record = otpStore.get(phone);

  if (!record || Date.now() > record.expiresAt) {
    otpStore.delete(phone);

    return res.status(400).json({
      ok: false,
      message: "OTP expired"
    });
  }

  record.attempts++;

  if (record.attempts > 5) {
    otpStore.delete(phone);

    return res.status(429).json({
      ok: false,
      message: "Too many attempts"
    });
  }

  if (record.code !== code) {
    return res.status(400).json({
      ok: false,
      message: "Incorrect OTP"
    });
  }

  otpStore.delete(phone);

  res.json({
    ok: true,
    verified: true,
    message: "Phone number verified"
  });
});

// Admin login
app.post("/admin/login", (req, res) => {
  const username = String(req.body.username || "");
  const password = String(req.body.password || "");

  const savedUsername = process.env.ADMIN_USERNAME;
  const savedPassword = process.env.ADMIN_PASSWORD;

  if (!savedUsername || !savedPassword) {
    return res.status(500).json({
      ok: false,
      message: "Admin credentials are not configured"
    });
  }

  if (
    username !== savedUsername ||
    password !== savedPassword
  ) {
    return res.status(401).json({
      ok: false,
      message: "Incorrect username or password"
    });
  }

  const token = crypto.randomBytes(32).toString("hex");

  adminSessions.set(
    token,
    Date.now() + 8 * 60 * 60 * 1000
  );

  res.json({
    ok: true,
    token: token,
    message: "Admin login successful"
  });
});

// Admin authentication middleware
function requireAdmin(req, res, next) {
  const authHeader = req.headers.authorization || "";

  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7)
    : "";

  const expiresAt = adminSessions.get(token);

  if (!expiresAt || Date.now() > expiresAt) {
    adminSessions.delete(token);

    return res.status(401).json({
      ok: false,
      message: "Admin authentication required"
    });
  }

  next();
}

// Admin dashboard
app.get("/admin/dashboard", requireAdmin, (req, res) => {
  res.json({
    ok: true,
    message: "Welcome to ZARVEX Admin Panel"
  });
});

// Admin logout
app.post("/admin/logout", requireAdmin, (req, res) => {
  const token = req.headers.authorization.slice(7);

  adminSessions.delete(token);

  res.json({
    ok: true,
    message: "Logged out successfully"
  });
});

// Database test
app.get("/db-test", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT NOW() AS server_time"
    );

    res.json({
      ok: true,
      message: "PostgreSQL connected successfully",
      time: result.rows[0].server_time
    });

  } catch (error) {
    console.error("Database error:", error.message);

    res.status(500).json({
      ok: false,
      message: "Database connection failed"
    });
  }
});

// Create a new listing
app.post("/listings", async (req, res) => {
  try {
    const {
      title,
      category,
      price,
      currency,
      phone,
      city,
      country,
      description
    } = req.body;

    if (
      !title ||
      !category ||
      !price ||
      !currency ||
      !phone ||
      !city ||
      !country
    ) {
      return res.status(400).json({
        ok: false,
        message: "Please complete all required fields"
      });
    }

    const result = await pool.query(
      `INSERT INTO listings
      (title, category, price, currency, phone, city, country, description)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *`,
      [
        title,
        category,
        String(price),
        currency,
        phone,
        city,
        country,
        description || ""
      ]
    );

    res.status(201).json({
      ok: true,
      message: "Listing created successfully",
      listing: result.rows[0]
    });

  } catch (error) {
    console.error("Listing error:", error.message);

    res.status(500).json({
      ok: false,
      message: "Failed to create listing"
    });
  }
});

// Get all active listings
app.get("/listings", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM listings
       WHERE is_active = TRUE
       ORDER BY created_at DESC`
    );

    res.json({
      ok: true,
      listings: result.rows
    });

  } catch (error) {
    console.error("Listings error:", error.message);

    res.status(500).json({
      ok: false,
      message: "Failed to load listings"
    });
  }
});

// Get all listings for admin
app.get("/admin/listings", requireAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM listings
       ORDER BY created_at DESC`
    );

    res.json({
      ok: true,
      listings: result.rows
    });

  } catch (error) {
    console.error("Admin listings error:", error.message);

    res.status(500).json({
      ok: false,
      message: "Failed to load admin listings"
    });
  }
});

// Activate or deactivate listing
app.patch(
  "/admin/listings/:id/status",
  requireAdmin,
  async (req, res) => {
    try {
      const { active } = req.body;

      if (typeof active !== "boolean") {
        return res.status(400).json({
          ok: false,
          message: "Invalid status"
        });
      }

      const result = await pool.query(
        `UPDATE listings
         SET is_active = $1
         WHERE id = $2
         RETURNING *`,
        [active, req.params.id]
      );

      if (result.rowCount === 0) {
        return res.status(404).json({
          ok: false,
          message: "Listing not found"
        });
      }

      res.json({
        ok: true,
        listing: result.rows[0]
      });

    } catch (error) {
      console.error("Listing status error:", error.message);

      res.status(500).json({
        ok: false,
        message: "Failed to update listing status"
      });
    }
  }
);

// Get all users
app.get("/admin/users", requireAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, phone, phone_verified, is_active, created_at
       FROM users
       ORDER BY id DESC`
    );

    res.json({
      ok: true,
      users: result.rows
    });

  } catch (error) {
    console.error(error.message);

    res.status(500).json({
      ok: false,
      message: "Failed to load users"
    });
  }
});

// Activate or deactivate user
app.patch(
  "/admin/users/:id/status",
  requireAdmin,
  async (req, res) => {
    try {
      const { active } = req.body;

      if (typeof active !== "boolean") {
        return res.status(400).json({
          ok: false,
          message: "Invalid status"
        });
      }

      const result = await pool.query(
        `UPDATE users
         SET is_active = $1
         WHERE id = $2
         RETURNING id, phone, is_active`,
        [active, req.params.id]
 // Delete listing (Admin only)
app.delete("/admin/listings/:id", requireAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      "DELETE FROM listings WHERE id = $1 RETURNING id",
      [req.params.id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        ok: false,
        message: "Listing not found"
      });
    }

    res.json({
      ok: true,
      message: "Listing deleted successfully"
    });

  } catch (error) {
    console.error("Delete listing error:", error.message);
    res.status(500).json({
      ok: false,
      message: "Failed to delete listing"
    });
  }
}); );
  

      if (result.rowCount === 0) {
        return res.status(404).json({
          ok: false,
          message: "User not found"
        });
      }

      res.json({
        ok: true,
        user: result.rows[0]
      });

    } catch (error) {
      console.error(error.message);

      res.status(500).json({
        ok: false,
        message: "Failed to update user"
      });
    }
  }
);
// Delete listing (Admin only)
app.delete("/admin/listings/:id", requireAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      "DELETE FROM listings WHERE id = $1 RETURNING id",
      [req.params.id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        ok: false,
        message: "Listing not found"
      });
    }

    res.json({
      ok: true,
      message: "Listing deleted successfully"
    });

  } catch (error) {
    console.error("Delete listing error:", error.message);
    res.status(500).json({
      ok: false,
      message: "Failed to delete listing"
    });
  }
});
// Initialize database
async function initializeDatabase() {

  // Users table
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      phone VARCHAR(20) UNIQUE NOT NULL,
      phone_verified BOOLEAN DEFAULT FALSE,
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);

  console.log("Users table created successfully");

  // Listings table
  await pool.query(`
    CREATE TABLE IF NOT EXISTS listings (
      id SERIAL PRIMARY KEY,
      title VARCHAR(150) NOT NULL,
      category VARCHAR(100) NOT NULL,
      price VARCHAR(50) NOT NULL,
      currency VARCHAR(30) NOT NULL,
      phone VARCHAR(30) NOT NULL,
      city VARCHAR(100) NOT NULL,
      country VARCHAR(5) NOT NULL,
      description TEXT,
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);

  console.log("Listings table created successfully");
}

// Start server
initializeDatabase()
  .then(() => {
// Delete listing (Admin only)
app.delete("/admin/listings/:id", requireAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      "DELETE FROM listings WHERE id = $1 RETURNING id",
      [req.params.id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        ok: false,
        message: "Listing not found"
      });
    }

    res.json({
      ok: true,
      message: "Listing deleted successfully"
    });

  } catch (error) {
    console.error("Delete listing error:", error.message);
    res.status(500).json({
      ok: false,
      message: "Failed to delete listing"
    });
  }
});  
    app.listen(PORT, () => {
      console.log(
        "ZARVEX API running on port " + PORT
      );
    });
  })
  .catch((error) => {
    console.error(
      "Database initialization failed:",
      error.message
    );

    process.exit(1);
  });
