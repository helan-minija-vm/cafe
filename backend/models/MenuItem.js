const mongoose = require("mongoose");

const menuItemSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    price: { type: Number, required: true, min: 0.01 },
    category: { type: String, required: true, enum: ["Coffee", "Tea", "Snacks", "Desserts"] },
    imageUrl: { type: String, trim: true, default: "" }
  },
  { timestamps: true }
);

module.exports = mongoose.model("MenuItem", menuItemSchema);
