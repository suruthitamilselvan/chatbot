const dns = require('dns');
const mongoose = require('mongoose');
const env = require('./env');

async function connectDatabase() {
  mongoose.set('strictQuery', true);

  try {
    await mongoose.connect(env.mongoUri, {
      serverSelectionTimeoutMS: 8000,
    });
  } catch (err) {
    const isSrvLookupError =
      env.mongoUri.startsWith('mongodb+srv://') &&
      /querySrv/i.test(err.message || '');

    if (!isSrvLookupError) {
      throw err;
    }

    // Node's c-ares resolver on Windows can refuse SRV queries against local DNS;
    // retry with public DNS resolvers before failing.
    dns.setServers(['8.8.8.8', '1.1.1.1']);
    await mongoose.connect(env.mongoUri, {
      serverSelectionTimeoutMS: 8000,
    });
  }

  console.log(`MongoDB connected: ${mongoose.connection.host}`);
}

module.exports = connectDatabase;
