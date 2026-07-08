const path = require("path");
const fs = require("fs");
require("dotenv").config();

const express = require("express");
const cors = require("cors");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const ROOT = __dirname;
const PUBLIC_DIRS = [ROOT];

app.use((req, res, next) => {
  const urlPath = decodeURIComponent(req.path);
  for (const dir of PUBLIC_DIRS) {
    const filePath = path.join(dir, urlPath);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      return res.sendFile(filePath);
    }
  }
  const indexPath = path.join(ROOT, urlPath, "index.html");
  if (fs.existsSync(indexPath)) {
    return res.sendFile(indexPath);
  }
  next();
});

const MONGODB_URI = process.env.mongodb || process.env.MONGODB_URI;
let db = null;

async function connectDB() {
  if (!MONGODB_URI) {
    console.warn("[server] No MongoDB URI found in .env, running without DB.");
    return;
  }
  try {
    const { MongoClient } = require("mongodb");
    const client = new MongoClient(MONGODB_URI);
    await client.connect();
    db = client.db();
    console.log("[server] Connected to MongoDB.");
  } catch (err) {
    console.warn("[server] MongoDB connection failed:", err.message);
  }
}

function getCollection(name) {
  if (!db) throw new Error("Database not connected");
  return db.collection(name);
}

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", db: db ? "connected" : "disconnected" });
});

app.post("/api/orders", async (req, res) => {
  try {
    const collection = getCollection("orders");
    const order = { ...req.body, createdAt: Date.now() };
    const result = await collection.insertOne(order);
    res.status(201).json({ ...order, _id: result.insertedId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/orders/:id", async (req, res) => {
  try {
    const order = await getCollection("orders").findOne({ id: req.params.id });
    if (!order) return res.status(404).json({ error: "Order not found" });
    res.json(order);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/orders", async (req, res) => {
  try {
    const filter = req.query.email ? { "customer.email": req.query.email } : {};
    const orders = await getCollection("orders")
      .find(filter)
      .sort({ createdAt: -1 })
      .toArray();
    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/contact", async (req, res) => {
  try {
    const collection = getCollection("messages");
    const message = { ...req.body, createdAt: Date.now() };
    const result = await collection.insertOne(message);
    res.status(201).json({ ...message, _id: result.insertedId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.use((req, res) => {
  res.status(404).json({ error: "Not found" });
});

connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`[server] Uni-Bites running at http://localhost:${PORT}`);
  });
});
