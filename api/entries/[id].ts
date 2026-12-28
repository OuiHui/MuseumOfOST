import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  applyCors,
  getEntriesCollection,
  markArchiveInitialized,
  requireAdmin,
  sanitizeEntry,
  sendError,
  stripMongoId,
} from '../_lib/mongodb.js';

function parseBody(body: unknown): unknown {
  if (typeof body === 'string') {
    try {
      return JSON.parse(body);
    } catch {
      return null;
    }
  }
  return body;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (applyCors(req, res)) return;

  const idParam = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
  const id = typeof idParam === 'string' ? idParam.trim() : '';
  if (!id) {
    return res.status(400).json({ error: 'Missing exhibit id.' });
  }

  try {
    const collection = await getEntriesCollection();

    if (req.method === 'GET') {
      const doc = await collection.findOne({ id });
      if (!doc) return res.status(404).json({ error: 'Exhibit not found.' });
      return res.status(200).json({ entry: stripMongoId(doc) });
    }

    if (req.method === 'PUT' || req.method === 'PATCH') {
      if (!requireAdmin(req, res)) return;

      const body = parseBody(req.body);
      const clean = sanitizeEntry(
        body && typeof body === 'object' ? { ...(body as Record<string, unknown>), id } : null,
      );
      if (!clean) {
        return res.status(400).json({ error: 'Invalid exhibit payload.' });
      }

      await collection.replaceOne({ id }, clean, { upsert: true });
      await markArchiveInitialized();
      return res.status(200).json({ entry: clean });
    }

    if (req.method === 'DELETE') {
      if (!requireAdmin(req, res)) return;

      const result = await collection.deleteOne({ id });
      await markArchiveInitialized();
      return res.status(200).json({ deleted: result.deletedCount > 0, id });
    }

    res.setHeader('Allow', 'GET, PUT, PATCH, DELETE, OPTIONS');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return sendError(res, err);
  }
}
