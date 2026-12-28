import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { OstEntry } from '../../src/types/ost';
import {
  applyCors,
  getEntriesCollection,
  isAdminProtectionEnabled,
  isArchiveInitialized,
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

  try {
    const collection = await getEntriesCollection();

    if (req.method === 'GET') {
      const [docs, initialized] = await Promise.all([
        collection.find({}).sort({ createdAt: -1 }).toArray(),
        isArchiveInitialized(),
      ]);

      return res.status(200).json({
        entries: docs.map(stripMongoId),
        initialized,
        adminProtected: isAdminProtectionEnabled(),
        source: 'mongodb',
      });
    }

    if (req.method === 'POST') {
      if (!requireAdmin(req, res)) return;

      const body = parseBody(req.body);
      const rawItems =
        body && typeof body === 'object' && Array.isArray((body as { entries?: unknown[] }).entries)
          ? (body as { entries: unknown[] }).entries
          : [body];

      const entries: OstEntry[] = [];
      for (const item of rawItems) {
        const clean = sanitizeEntry(item);
        if (clean) entries.push(clean);
      }

      if (entries.length === 0) {
        return res.status(400).json({ error: 'No valid exhibit entries provided.' });
      }

      await collection.bulkWrite(
        entries.map((entry) => ({
          replaceOne: {
            filter: { id: entry.id },
            replacement: entry,
            upsert: true,
          },
        })),
        { ordered: false },
      );
      await markArchiveInitialized();

      return res.status(201).json({ count: entries.length, entries });
    }

    if (req.method === 'PUT') {
      if (!requireAdmin(req, res)) return;

      const body = parseBody(req.body);
      if (
        !body ||
        typeof body !== 'object' ||
        !Array.isArray((body as { entries?: unknown[] }).entries)
      ) {
        return res.status(400).json({ error: 'Expected JSON body with an entries array.' });
      }

      const rawList = (body as { entries: unknown[] }).entries;
      const entries: OstEntry[] = [];
      const seenIds = new Set<string>();
      for (const item of rawList) {
        const clean = sanitizeEntry(item);
        if (clean && !seenIds.has(clean.id)) {
          seenIds.add(clean.id);
          entries.push(clean);
        }
      }

      if (entries.length === 0) {
        await collection.deleteMany({});
      } else {
        await collection.deleteMany({ id: { $nin: Array.from(seenIds) } });
        await collection.bulkWrite(
          entries.map((entry) => ({
            replaceOne: {
              filter: { id: entry.id },
              replacement: entry,
              upsert: true,
            },
          })),
          { ordered: false },
        );
      }
      await markArchiveInitialized();

      return res.status(200).json({ count: entries.length, entries });
    }

    res.setHeader('Allow', 'GET, POST, PUT, OPTIONS');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return sendError(res, err);
  }
}
