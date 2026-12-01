import mongoose from 'mongoose';

let memoryServer = null;

const globalCache = globalThis.__bcMongooseCache || {
  conn: null,
  promise: null
};
globalThis.__bcMongooseCache = globalCache;

export async function connectDB() {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }
  if (globalCache.promise) {
    return globalCache.promise;
  }

  const isProdOrServerless =
    process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  const useMemory = !isProdOrServerless && process.env.USE_IN_MEMORY_DB === 'true';

  if (isProdOrServerless && !process.env.MONGO_URI) {
    throw new Error('MONGO_URI environment variable is required in production/serverless mode.');
  }

  let uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/bloodconnect';

  globalCache.promise = (async () => {
    if (useMemory) {
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      memoryServer = await MongoMemoryServer.create();
      uri = memoryServer.getUri();
      console.warn('[DB] Running with in-memory MongoDB (development/demo mode only).');
    }

    mongoose.set('strictQuery', true);
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000
    });
    console.log(`[DB] Connected to MongoDB (${useMemory ? 'in-memory' : 'configured URI'})`);
    globalCache.conn = mongoose.connection;
    return mongoose.connection;
  })();

  try {
    return await globalCache.promise;
  } catch (err) {
    globalCache.promise = null;
    throw err;
  }
}

export async function disconnectDB() {
  globalCache.conn = null;
  globalCache.promise = null;
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
