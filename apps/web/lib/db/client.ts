import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '@prisma/client';
import path from 'path';
import { fileURLToPath } from 'url';

function getDbPath(): string {
  const url = process.env.SQLITE_DATABASE_URL || process.env.DATABASE_URL;
  if (url) {
    if (url.startsWith('file:')) {
      return url.replace('file:', '');
    }
    if (!url.startsWith('postgresql') && !url.startsWith('postgres') && !url.startsWith('mysql')) {
      return url;
    }
  }
  return path.resolve(process.cwd(), 'dev.db');
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createPrismaClient(): PrismaClient {
  const dbPath = getDbPath();
  console.log('[Prisma] Using database at:', dbPath);
  
  const adapter = new PrismaBetterSqlite3({
    url: `file:${dbPath}`,
  });
  
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export default prisma;
