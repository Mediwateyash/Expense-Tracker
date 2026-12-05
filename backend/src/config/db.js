import dns from 'node:dns';
import mongoose from 'mongoose';

export async function connectDB(uri) {
  const mongoUri = uri || process.env.MONGODB_URI;
  if (!mongoUri) {
    throw new Error('MONGODB_URI environment variable is required');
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
