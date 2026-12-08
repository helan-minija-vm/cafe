const express = require("express");
const mongoose = require("mongoose");
const MenuItem = require("../models/MenuItem");
const Order = require("../models/Order");
const { requireAuth, requireRole } = require("../middleware/auth");
const asyncHandler = require("../middleware/asyncHandler");

const router = express.Router();
const orderStatuses = ["Pending", "Preparing", "Completed"];

router.post(
  "/",
  requireAuth,
  requireRole("customer"),
  asyncHandler(async function (req, res) {
    const requestedItems = req.body && req.body.items;
    if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
      return res.status(400).json({ message: "Add at least one item before placing an order." });
    }
    if (requestedItems.length > 50) {
      return res.status(400).json({ message: "An order cannot contain more than 50 different items." });
    }

    const quantities = new Map();
    for (const requestedItem of requestedItems) {
      const itemId = requestedItem && requestedItem.menuItem;
      const quantity = Number(requestedItem && requestedItem.quantity);
      if (!mongoose.isValidObjectId(itemId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
        return res.status(400).json({ message: "Each order item needs a valid menu item and quantity (1–99)." });
      }
      quantities.set(itemId, (quantities.get(itemId) || 0) + quantity);
    }

    const menuItems = await MenuItem.find({ _id: { $in: Array.from(quantities.keys()) } });
    if (menuItems.length !== quantities.size) {
      return res.status(400).json({ message: "One or more selected menu items are no longer available." });
    }

    // Use current database prices rather than totals submitted by a browser.
    const items = menuItems.map(function (menuItem) {
      return {
        menuItem: menuItem._id,
        name: menuItem.name,
        price: menuItem.price,
        quantity: quantities.get(menuItem._id.toString())
      };
    });
    const total = items.reduce(function (sum, item) {
      return sum + item.price * item.quantity;
    }, 0);

    const order = await Order.create({ user: req.user.id, items, total, status: "Pending" });
    return res.status(201).json(order);
  })
);

router.get(
  "/my",
  requireAuth,
  requireRole("customer"),
  asyncHandler(async function (req, res) {
    const orders = await Order.find({ user: req.user.id }).sort({ createdAt: -1 });
    return res.json(orders);
  })
);

router.get(
  "/",
  requireAuth,
  requireRole("admin"),
  asyncHandler(async function (req, res) {
    const orders = await Order.find().populate("user", "name email").sort({ createdAt: -1 });
    return res.json(orders);
  })
);

router.put(
  "/:id/status",
  requireAuth,
  requireRole("admin"),
  asyncHandler(async function (req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Order ID is invalid." });
    }
    const status = req.body && req.body.status;
    if (!orderStatuses.includes(status)) {
      return res.status(400).json({ message: "Choose Pending, Preparing, or Completed." });
    }
    const order = await Order.findByIdAndUpdate(
      req.params.id,
      { status: status },
      { new: true, runValidators: true }
    ).populate("user", "name email");
    if (!order) return res.status(404).json({ message: "Order was not found." });
    return res.json(order);
  })
);

module.exports = router;
