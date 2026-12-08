const mongoose = require("mongoose");

async function connectToDatabase() {
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is missing. Create backend/.env using .env.example.");
  }
  await mongoose.connect(process.env.MONGO_URI);
  console.log("Connected to MongoDB.");
}

module.exports = connectToDatabase;
