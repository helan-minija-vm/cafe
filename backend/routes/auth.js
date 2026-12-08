const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const asyncHandler = require("../middleware/asyncHandler");

const router = express.Router();

function sendAuthResponse(res, user, statusCode) {
  const token = jwt.sign(
    { role: user.role, name: user.name, email: user.email },
    process.env.JWT_SECRET,
    { subject: user._id.toString(), expiresIn: "1d" }
  );
  return res.status(statusCode).json({
    token,
    role: user.role,
    user: { id: user._id, name: user.name, email: user.email, role: user.role }
  });
}

router.post(
  "/register",
  asyncHandler(async function (req, res) {
    const body = req.body || {};
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!name || name.length > 80 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: "Enter a valid name and email address." });
    }
    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({ message: "Password must be between 6 and 128 characters." });
    }
    if (await User.exists({ email })) {
      return res.status(409).json({ message: "An account with that email already exists." });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    // Public registration can only create customer accounts.
    const user = await User.create({ name, email, password: hashedPassword, role: "customer" });
    return sendAuthResponse(res, user, 201);
  })
);

router.post(
  "/login",
  asyncHandler(async function (req, res) {
    const body = req.body || {};
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const requestedRole = body.role;

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required." });
    }
    const user = await User.findOne({ email }).select("+password");
    const passwordMatches = user ? await bcrypt.compare(password, user.password) : false;
    if (!user || !passwordMatches || (requestedRole && user.role !== requestedRole)) {
      return res.status(401).json({ message: "Email, password, or account role is incorrect." });
    }
    return sendAuthResponse(res, user, 200);
  })
);

module.exports = router;
