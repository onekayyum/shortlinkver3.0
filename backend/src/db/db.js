const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');

// 🔥 Ensure env is loaded (important)
require('dotenv').config();

const DATA_DIR = path.join(__dirname, '..', '..', 'data');

// ❌ NO silent fallback (this was your bug)
// If missing → crash immediately (better than wrong DB)
const MONGODB_URI = process.env.MONGO_URI;

if (!MONGODB_URI) {
  console.error("❌ MONGO_URI is not defined in .env");
  process.exit(1);
}

// 🔍 Debug (remove later)
console.log("👉 Using Mongo URI:", MONGODB_URI.includes("mongodb+srv") ? "Atlas" : MONGODB_URI);

// ------------------ SCHEMA ------------------

const createSchema = () =>
  new mongoose.Schema(
    {
      id: { type: String, required: true, index: true, unique: true }
    },
    {
      strict: false,
      timestamps: true
    }
  );

const Models = {
  Users: mongoose.models.Users || mongoose.model('Users', createSchema(), 'users'),
  Links: mongoose.models.Links || mongoose.model('Links', createSchema(), 'links'),
  ClickLogs: mongoose.models.ClickLogs || mongoose.model('ClickLogs', createSchema(), 'clickLogs'),
  BioPages: mongoose.models.BioPages || mongoose.model('BioPages', createSchema(), 'bioPages'),
  Settings: mongoose.models.Settings || mongoose.model('Settings', createSchema(), 'settings')
};

// ------------------ FILE UTILS ------------------

const ensureDataDir = () => {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
};

const readLegacyJson = (fileName) => {
  try {
    const filePath = path.join(DATA_DIR, fileName);
    if (!fs.existsSync(filePath)) return [];
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.error("⚠️ Failed to read legacy JSON:", fileName);
    return [];
  }
};

const normalizeDoc = (doc) => {
  const now = new Date().toISOString();
  return {
    id: doc.id || crypto.randomUUID(),
    createdAt: doc.createdAt || now,
    updatedAt: doc.updatedAt || now,
    ...doc
  };
};

// ------------------ COLLECTION CLASS ------------------

class Collection {
  constructor(model) {
    this.model = model;
  }

  async find(query = {}) {
    return this.model.find(query).lean();
  }

  async findOne(query = {}) {
    return this.model.findOne(query).lean();
  }

  async create(doc) {
    const payload = normalizeDoc(doc);
    const created = await this.model.create(payload);
    return created.toObject();
  }

  async updateOne(query, update) {
    const payload = { ...update, updatedAt: new Date().toISOString() };
    return this.model.findOneAndUpdate(query, payload, { new: true, lean: true });
  }

  async deleteOne(query) {
    const result = await this.model.deleteOne(query);
    return result.deletedCount > 0;
  }

  async deleteMany(query) {
    const result = await this.model.deleteMany(query);
    return result.deletedCount || 0;
  }
}

// ------------------ MIGRATION ------------------

let initialized = false;

const migrateLegacyDataIfNeeded = async () => {
  const migrations = [
    { model: Models.Users, fileName: 'users.json' },
    { model: Models.Links, fileName: 'links.json' },
    { model: Models.ClickLogs, fileName: 'clickLogs.json' },
    { model: Models.BioPages, fileName: 'bioPages.json' },
    { model: Models.Settings, fileName: 'settings.json' }
  ];

  for (const migration of migrations) {
    const existing = await migration.model.countDocuments();
    if (existing > 0) continue;

    const legacyRows = readLegacyJson(migration.fileName).map(normalizeDoc);

    if (legacyRows.length > 0) {
      console.log(`📦 Migrating ${migration.fileName} → MongoDB`);
      await migration.model.insertMany(legacyRows, { ordered: false });
    }
  }
};

// ------------------ INIT DB ------------------

const initDatabase = async () => {
  if (initialized) return;

  try {
    ensureDataDir();

    await mongoose.connect(MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });

    console.log("✅ Connected to MongoDB");

    await migrateLegacyDataIfNeeded();

    initialized = true;
  } catch (error) {
    console.error("❌ MongoDB connection failed:", error.message);
    process.exit(1);
  }
};

// ------------------ EXPORT ------------------

module.exports = {
  initDatabase,
  Users: new Collection(Models.Users),
  Links: new Collection(Models.Links),
  ClickLogs: new Collection(Models.ClickLogs),
  BioPages: new Collection(Models.BioPages),
  Settings: new Collection(Models.Settings)
};