import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  applyCors,
  getDb,
  getDbName,
  getEntriesCollection,
  isAdminProtectionEnabled,
  isArchiveInitialized,
  sendError,
} from './_lib/mongodb.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, OPTIONS');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const db = await getDb();
    await db.command({ ping: 1 });
    const collection = await getEntriesCollection();
    const [count, initialized] = await Promise.all([
      collection.countDocuments(),
      isArchiveInitialized(),
    ]);

    return res.status(200).json({
      ok: true,
      db: getDbName(),
      entriesCount: count,
      initialized,
      adminProtected: isAdminProtectionEnabled(),
    });
  } catch (err) {
    return sendError(res, err);
  }
}
