const express = require("express");
const mongoose = require("mongoose");
const MenuItem = require("../models/MenuItem");
const { requireAuth, requireRole } = require("../middleware/auth");
const asyncHandler = require("../middleware/asyncHandler");

const router = express.Router();
const categories = ["Coffee", "Tea", "Snacks", "Desserts"];

function validateMenuItem(body) {
  body = body || {};
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const price = Number(body.price);
  const category = body.category;
  const imageUrl = typeof body.imageUrl === "string" ? body.imageUrl.trim() : "";

  if (!name || name.length > 80) {
    return { error: "Item name is required and must be 80 characters or fewer." };
  }
  if (!Number.isFinite(price) || price <= 0) {
    return { error: "Price must be a positive number." };
  }
  if (!categories.includes(category)) {
    return { error: "Choose a valid menu category." };
  }
  if (imageUrl && !/^https?:\/\/\S+$/i.test(imageUrl)) {
    return { error: "Image URL must start with http:// or https://." };
  }
  return { value: { name, price, category, imageUrl } };
}

router.get(
  "/",
  asyncHandler(async function (req, res) {
    const menu = await MenuItem.find().sort({ category: 1, name: 1 });
    return res.json(menu);
  })
);

router.post(
  "/",
  requireAuth,
  requireRole("admin"),
  asyncHandler(async function (req, res) {
    const result = validateMenuItem(req.body);
    if (result.error) return res.status(400).json({ message: result.error });
    const item = await MenuItem.create(result.value);
    return res.status(201).json(item);
  })
);

router.put(
  "/:id",
  requireAuth,
  requireRole("admin"),
  asyncHandler(async function (req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Menu item ID is invalid." });
    }
    const result = validateMenuItem(req.body);
    if (result.error) return res.status(400).json({ message: result.error });
    const item = await MenuItem.findByIdAndUpdate(req.params.id, result.value, {
      new: true,
      runValidators: true
    });
    if (!item) return res.status(404).json({ message: "Menu item was not found." });
    return res.json(item);
  })
);

router.delete(
  "/:id",
  requireAuth,
  requireRole("admin"),
  asyncHandler(async function (req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Menu item ID is invalid." });
    }
    const item = await MenuItem.findByIdAndDelete(req.params.id);
    if (!item) return res.status(404).json({ message: "Menu item was not found." });
    return res.json({ message: "Menu item deleted." });
  })
);

module.exports = router;
