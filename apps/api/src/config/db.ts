import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { MongoMemoryServer, MongoMemoryReplSet } from 'mongodb-memory-server';
import { env } from './env.js';

let memoryServer: MongoMemoryServer | MongoMemoryReplSet | null = null;
let supportsTransactions = false;

export function dbSupportsTransactions(): boolean {
  return supportsTransactions;
}

function resolveDownloadDir(): string | undefined {
  if (process.env.MONGOMS_DOWNLOAD_DIR) return process.env.MONGOMS_DOWNLOAD_DIR;
  const workspaceCache = path.resolve(process.cwd(), '../../node_modules/.cache/mongodb-memory-server');
  if (fs.existsSync(workspaceCache)) return workspaceCache;
  return undefined;
}

export async function connectDatabase(customUri?: string): Promise<void> {
  if (mongoose.connection.readyState === 1) {
    return;
  }

  const useInMemory = !customUri && (env.useInMemoryDb || !env.mongodbUri);
  let uri = customUri || (useInMemory ? '' : env.mongodbUri);

  if (useInMemory) {
    const downloadDir = resolveDownloadDir();
    const binary = downloadDir ? { downloadDir } : undefined;
    try {
      const replSet = await MongoMemoryReplSet.create({
        binary,
        replSet: { count: 1, storageEngine: 'wiredTiger' },
      });
      memoryServer = replSet;
      uri = replSet.getUri();
      supportsTransactions = true;
    } catch {
      const standalone = await MongoMemoryServer.create({ binary });
      memoryServer = standalone;
      uri = standalone.getUri();
      supportsTransactions = false;
    }
  } else if (uri) {
    supportsTransactions = uri.includes('mongodb+srv://') || uri.includes('replicaSet=');
  }

  mongoose.set('strictQuery', true);
  mongoose.connection.removeAllListeners('disconnected');
  mongoose.connection.removeAllListeners('reconnected');
  mongoose.connection.on('disconnected', () => {
    // Mongoose driver automatically retries server selection on transient drops
  });

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 8000,
    socketTimeoutMS: 45000,
    maxPoolSize: 10,
    minPoolSize: 1,
    heartbeatFrequencyMS: 10000,
  });
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
