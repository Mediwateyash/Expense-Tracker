import 'dotenv/config';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';
import { getOrCreateSettings } from './models/Settings.js';

const PORT = process.env.PORT || 5000;

async function start() {
  await connectDB();
  await getOrCreateSettings();

  const app = createApp();
  app.listen(PORT, () => {
    console.log(`Porter & Delivery Earning Tracker API running on port ${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
