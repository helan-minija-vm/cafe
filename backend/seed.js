require("dotenv").config();

const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const connectToDatabase = require("./config/db");
const User = require("./models/User");
const MenuItem = require("./models/MenuItem");

const sampleMenu = [
  { name: "House Cappuccino", price: 4.25, category: "Coffee", imageUrl: "https://images.unsplash.com/photo-1534778101976-62847782c213?auto=format&fit=crop&w=700&q=80" },
  { name: "Honey Oat Latte", price: 5.25, category: "Coffee", imageUrl: "https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=700&q=80" },
  { name: "Cold Brew", price: 4.75, category: "Coffee", imageUrl: "https://images.unsplash.com/photo-1517701604599-bb29b565090c?auto=format&fit=crop&w=700&q=80" },
  { name: "Jasmine Green Tea", price: 3.5, category: "Tea", imageUrl: "https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=700&q=80" },
  { name: "Chai Tea Latte", price: 4.5, category: "Tea", imageUrl: "https://images.unsplash.com/photo-1571934811356-5cc061b6821f?auto=format&fit=crop&w=700&q=80" },
  { name: "Avocado Toast", price: 7.5, category: "Snacks", imageUrl: "https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=700&q=80" },
  { name: "Butter Croissant", price: 3.75, category: "Desserts", imageUrl: "https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=700&q=80" },
  { name: "Chocolate Brownie", price: 4.25, category: "Desserts", imageUrl: "https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=700&q=80" }
];

async function seedDatabase() {
  try {
    await connectToDatabase();

    const adminEmail = (process.env.ADMIN_EMAIL || "admin@cafe.com").toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD || "admin123";
    await User.findOneAndUpdate(
      { email: adminEmail },
      {
        name: process.env.ADMIN_NAME || "Brew Admin",
        email: adminEmail,
        password: await bcrypt.hash(adminPassword, 12),
        role: "admin"
      },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
    );

    // Keep the customer demo shown on the existing login page working.
    const customerEmail = (process.env.CUSTOMER_EMAIL || "customer@cafe.com").toLowerCase();
    const customerPassword = process.env.CUSTOMER_PASSWORD || "cust123";
    await User.findOneAndUpdate(
      { email: customerEmail },
      {
        name: process.env.CUSTOMER_NAME || "Alex Morgan",
        email: customerEmail,
        password: await bcrypt.hash(customerPassword, 12),
        role: "customer"
      },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
    );

    for (const item of sampleMenu) {
      await MenuItem.findOneAndUpdate(
        { name: item.name },
        { $setOnInsert: item },
        { upsert: true, new: true, runValidators: true }
      );
    }

    console.log("Seed complete: admin, demo customer, and 8 menu items are ready.");
    console.log("Admin email:", adminEmail);
    console.log("Customer email:", customerEmail);
  } finally {
    await mongoose.disconnect();
  }
}

seedDatabase().catch(function (error) {
  console.error("Could not seed the database:", error.message);
  process.exitCode = 1;
});
