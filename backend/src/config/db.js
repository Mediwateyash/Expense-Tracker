import dns from 'node:dns';
import mongoose from 'mongoose';

export function normalizeMongoUri(raw) {
  if (!raw) return '';
  let value = String(raw).trim();
  if (/^MONGODB_URI\s*=/i.test(value)) {
    value = value.replace(/^MONGODB_URI\s*=\s*/i, '').trim();
  }
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }
  return value;
}

export async function connectDB(uri) {
  const mongoUri = normalizeMongoUri(uri || process.env.MONGODB_URI);
  if (!mongoUri) {
    throw new Error('MONGODB_URI environment variable is required');
  }
  if (!/^mongodb(\+srv)?:\/\//i.test(mongoUri)) {
    throw new Error(
      'Invalid MONGODB_URI format: value must start with "mongodb://" or "mongodb+srv://" (check Render Environment Variables for extra text or missing scheme).'
    );
  }
  mongoose.set('strictQuery', true);
  try {
    return await mongoose.connect(mongoUri);
  } catch (err) {
    // On some Windows networks, Node's c-ares SRV lookup gets ECONNREFUSED; retry with public DNS resolvers.
    if (
      mongoUri.startsWith('mongodb+srv://') &&
      (err.syscall === 'querySrv' || /querySrv|EREFUSED|ECONNREFUSED|ESERVFAIL/i.test(err.message))
    ) {
      dns.setServers(['8.8.8.8', '1.1.1.1']);
      return await mongoose.connect(mongoUri);
    }
    throw err;
  }
}
