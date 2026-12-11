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
