import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { getOrCreateSettings } from '../models/Settings.js';

async function upsertUser({ name, username, email, password }) {
  if (!password) {
    throw new Error(`Missing password env var for ${name}. Set SEED_${username.toUpperCase()}_PASSWORD.`);
  }
  const existing = await User.findOne({ username });
  if (existing) {
    existing.name = name;
    existing.email = email;
    existing.isActive = true;
    await existing.save();
    return { user: existing, created: false };
  }
  const user = await User.create({
    name,
    username,
    email,
    password,
    role: 'admin',
    isActive: true,
  });
  return { user, created: true };
}

async function seed() {
  await connectDB();

  const yashResult = await upsertUser({
    name: 'Yash',
    username: 'yash',
    email: process.env.SEED_YASH_EMAIL || 'yash@portertracker.local',
    password: process.env.SEED_YASH_PASSWORD,
  });

  const vaibhavResult = await upsertUser({
    name: 'Vaibhav',
    username: 'vaibhav',
    email: process.env.SEED_VAIBHAV_EMAIL || 'vaibhav@portertracker.local',
    password: process.env.SEED_VAIBHAV_PASSWORD,
  });

  await getOrCreateSettings();

  console.log(
    `Seed complete: Yash (${yashResult.created ? 'created' : 'updated'}), Vaibhav (${
      vaibhavResult.created ? 'created' : 'updated'
    }), default Settings initialized.`
  );

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
