import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { MongoClient, type Collection, type Db } from 'mongodb';
import type { MediaType, MuseumConfig, MuseumKind, OstEntry } from '../../src/types/ost';

const DEFAULT_DB_NAME = 'museum_of_ost';
const ALLOWED_MEDIA_TYPES = new Set<MediaType>(['Film', 'Series', 'Anime', 'Game', 'Other']);
const ALLOWED_MUSEUM_KINDS = new Set<MuseumKind>(['ost', 'classical', 'song']);

interface MetaDocument {
  _id: string;
  initialized?: boolean;
  museums?: MuseumConfig[];
  updatedAt: string;
}

type StoredEntryDocument = OstEntry & { _id?: unknown };

const globalForMongo = globalThis as typeof globalThis & {
  __museumMongoClientPromise?: Promise<MongoClient>;
  __museumMongoIndexesReady?: boolean;
};

export function getDbName(): string {
  return process.env.MONGODB_DB?.trim() || DEFAULT_DB_NAME;
}

export async function getClient(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error('MONGODB_URI environment variable is not configured.');
  }

  if (!globalForMongo.__museumMongoClientPromise) {
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
    });
    globalForMongo.__museumMongoClientPromise = client.connect().catch((err) => {
      globalForMongo.__museumMongoClientPromise = undefined;
      throw err;
    });
  }

  return globalForMongo.__museumMongoClientPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getClient();
  return client.db(getDbName());
}

export async function getEntriesCollection(): Promise<Collection<StoredEntryDocument>> {
  const db = await getDb();
  const collection = db.collection<StoredEntryDocument>('entries');

  if (!globalForMongo.__museumMongoIndexesReady) {
    await collection.createIndex({ id: 1 }, { unique: true });
    await collection.createIndex({ createdAt: -1 });
    globalForMongo.__museumMongoIndexesReady = true;
  }

  return collection;
}

export async function getMetaCollection(): Promise<Collection<MetaDocument>> {
  const db = await getDb();
  return db.collection<MetaDocument>('meta');
}

export async function isArchiveInitialized(): Promise<boolean> {
  const meta = await getMetaCollection();
  const doc = await meta.findOne({ _id: 'archive' });
  return Boolean(doc?.initialized);
}

export async function markArchiveInitialized(): Promise<void> {
  const meta = await getMetaCollection();
  await meta.updateOne(
    { _id: 'archive' },
    { $set: { initialized: true, updatedAt: new Date().toISOString() } },
    { upsert: true },
  );
}

export function stripMongoId(doc: StoredEntryDocument): OstEntry {
  const { _id: _ignored, ...entry } = doc;
  return entry;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

function asNullableNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return null;
}

export function sanitizeMuseum(input: unknown): MuseumConfig | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as Record<string, unknown>;
  const id = asString(raw.id).trim();
  const name = asString(raw.name).trim();
  if (!id || !name) return null;

  const kindCandidate = asString(raw.kind) as MuseumKind;
  const kind: MuseumKind = ALLOWED_MUSEUM_KINDS.has(kindCandidate) ? kindCandidate : 'song';
  const now = new Date().toISOString();

  return {
    id,
    name,
    subtitle: asString(raw.subtitle).trim(),
    catalogPrefix: (asString(raw.catalogPrefix).trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'MUS').slice(0, 6),
    kind,
    accentHue: typeof raw.accentHue === 'number' && Number.isFinite(raw.accentHue) ? raw.accentHue : 38,
    defaultGenres: asStringArray(raw.defaultGenres),
    createdAt: asString(raw.createdAt) || now,
  };
}

export async function getStoredMuseums(): Promise<MuseumConfig[] | null> {
  const meta = await getMetaCollection();
  const doc = await meta.findOne({ _id: 'museums' });
  if (!doc || !Array.isArray(doc.museums)) return null;
  const clean = doc.museums.map(sanitizeMuseum).filter((m): m is MuseumConfig => m !== null);
  return clean.length > 0 ? clean : null;
}

export async function saveStoredMuseums(museums: MuseumConfig[]): Promise<void> {
  const meta = await getMetaCollection();
  await meta.updateOne(
    { _id: 'museums' },
    { $set: { museums, updatedAt: new Date().toISOString() } },
    { upsert: true },
  );
}

export function sanitizeEntry(input: unknown): OstEntry | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as Record<string, unknown>;
  const id = asString(raw.id).trim();
  const title = asString(raw.title).trim();
  if (!id || !title) return null;

  const mediaCandidate = asString(raw.mediaType) as MediaType;
  const mediaType: MediaType = ALLOWED_MEDIA_TYPES.has(mediaCandidate) ? mediaCandidate : 'Film';
  const now = new Date().toISOString();

  return {
    id,
    museumId: asString(raw.museumId).trim() || 'ost',
    catalogNumber: asString(raw.catalogNumber),
    title,
    sourceTitle: asString(raw.sourceTitle),
    year: asNullableNumber(raw.year),
    composer: asString(raw.composer),
    album: asString(raw.album),
    durationMs: asNullableNumber(raw.durationMs),
    artworkUrl: asString(raw.artworkUrl),
    accentHue: typeof raw.accentHue === 'number' && Number.isFinite(raw.accentHue) ? raw.accentHue : 36,
    spotifyTrackId: asString(raw.spotifyTrackId),
    spotifyUrl: asString(raw.spotifyUrl),
    sceneContext: asString(raw.sceneContext),
    sceneTimestamp: asString(raw.sceneTimestamp),
    songMeaning: asString(raw.songMeaning),
    lyrics: asString(raw.lyrics),
    era: asString(raw.era),
    majorWork: asString(raw.majorWork),
    makingOfContext: asString(raw.makingOfContext),
    soundDescription: asString(raw.soundDescription),
    sheetMusicUrl: asString(raw.sheetMusicUrl),
    sheetMusicNote: asString(raw.sheetMusicNote),
    moods: asStringArray(raw.moods),
    genres: asStringArray(raw.genres),
    instruments: asStringArray(raw.instruments),
    keySignature: asString(raw.keySignature),
    mediaType,
    playlistSource: asString(raw.playlistSource),
    createdAt: asString(raw.createdAt) || now,
    updatedAt: asString(raw.updatedAt) || now,
  };
}

export function applyCors(req: VercelRequest, res: VercelResponse): boolean {
  const allowedRaw = process.env.ALLOWED_ORIGIN?.trim() ?? '';
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';

  if (allowedRaw) {
    const allowedList = allowedRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (allowedList.includes('*')) {
      res.setHeader('Access-Control-Allow-Origin', '*');
    } else if (origin && allowedList.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Admin-Token');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return true;
  }
  return false;
}

export function isAdminProtectionEnabled(): boolean {
  return Boolean(process.env.ADMIN_TOKEN?.trim());
}

export function requireAdmin(req: VercelRequest, res: VercelResponse): boolean {
  const expected = process.env.ADMIN_TOKEN?.trim();
  if (!expected) return true;

  const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
  const bearer = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
  const headerToken = typeof req.headers['x-admin-token'] === 'string' ? req.headers['x-admin-token'].trim() : '';
  const provided = bearer || headerToken;

  if (!provided) {
    res.status(401).json({ error: 'Admin token required to modify the archive.' });
    return false;
  }

  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    res.status(401).json({ error: 'Invalid admin token.' });
    return false;
  }

  return true;
}

export function sendError(res: VercelResponse, err: unknown): void {
  const message = err instanceof Error ? err.message : 'Internal server error';
  const status = message.includes('MONGODB_URI') ? 503 : 500;
  res.status(status).json({ error: message });
}
