import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { MuseumConfig } from '../src/types/ost';
import {
  applyCors,
  getStoredMuseums,
  requireAdmin,
  sanitizeMuseum,
  saveStoredMuseums,
  sendError,
} from './_lib/mongodb.js';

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
    if (req.method === 'GET') {
      const museums = await getStoredMuseums();
      return res.status(200).json({ museums: museums ?? [], initialized: Boolean(museums) });
    }

    if (req.method === 'PUT') {
      if (!requireAdmin(req, res)) return;

      const body = parseBody(req.body);
      if (
        !body ||
        typeof body !== 'object' ||
        !Array.isArray((body as { museums?: unknown[] }).museums)
      ) {
        return res.status(400).json({ error: 'Expected JSON body with a museums array.' });
      }

      const rawList = (body as { museums: unknown[] }).museums;
      const seen = new Set<string>();
      const museums: MuseumConfig[] = [];
      for (const item of rawList) {
        const clean = sanitizeMuseum(item);
        if (clean && !seen.has(clean.id)) {
          seen.add(clean.id);
          museums.push(clean);
        }
      }

      if (museums.length === 0) {
        return res.status(400).json({ error: 'At least one valid museum is required.' });
      }

      await saveStoredMuseums(museums);
      return res.status(200).json({ museums });
    }

    res.setHeader('Allow', 'GET, PUT, OPTIONS');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return sendError(res, err);
  }
}
