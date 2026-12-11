// Get all listings for admin
app.get("/admin/listings", requireAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM listings ORDER BY created_at DESC"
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
app.patch("/admin/listings/:id/status", requireAdmin, async (req, res) => {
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
});
// Get all listings for admin
app.get("/admin/listings", requireAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM listings ORDER BY created_at DESC"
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
app.patch("/admin/listings/:id/status", requireAdmin, async (req, res) => {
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
  }// Get all listings for admin
app.get("/admin/listings", requireAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM listings ORDER BY created_at DESC"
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
app.patch("/admin/listings/:id/status", requireAdmin, async (req, res) => {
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
});
});
