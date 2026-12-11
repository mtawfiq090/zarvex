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
      );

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
app.delete(
  "/admin/listings/:id",
  requireAdmin,
  async (req, res) => {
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
  }
);
// Start server
initializeDatabase()
  .then(() => {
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
