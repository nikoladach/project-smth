import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { pool } from '../db.js';
import { env } from '../env.js';
import { logger } from '../logger.js';

// application-layer envelope encryption for the sensitive (patient-record) fields
//
// a master Key-Encryption-Key (KEK) comes from env (DATA_ENCRYPTION_KEY, 32 bytes base64), it NEVER touches the database
// each user gets a random 256-bit Data-Encryption-Key (DEK), only the DEK wrapped (encrypted) under the KEK is stored, in user_data_keys
// field values get encrypted with the owner's DEK using AES-256-GCM (authenticated encryption so its tamper-evident), a DB dump on its own is useless without the KEK
// rotating the KEK only needs DEKs re-wrapped, not all the data re-encrypted

const ALG = 'aes-256-gcm';
const IV_LEN = 12;
const TAG_LEN = 16;
const PREFIX = 'enc.v1.';

function resolveKek(): Buffer {
  const b64 = env.DATA_ENCRYPTION_KEY;
  if (b64) {
    const buf = Buffer.from(b64, 'base64');
    if (buf.length !== 32) {
      // eslint-disable-next-line no-console
      console.error('DATA_ENCRYPTION_KEY must decode to exactly 32 bytes (got', buf.length, ')');
      process.exit(1);
    }
    return buf;
  }
  // env validation guarantees a key is present in production, this branch is dev/test only so we derive a stable clearly-insecure key so local data round-trips
  logger.warn('DATA_ENCRYPTION_KEY not set — using an INSECURE development KEK (do not use in prod)');
  return createHash('sha256').update('dietary-companion-dev-kek').digest();
}

const KEK = resolveKek();

function gcmEncrypt(key: Buffer, plaintext: Buffer): Buffer {
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv(ALG, key, iv);
  const ct = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, ct, tag]); // iv || ciphertext || tag
}

function gcmDecrypt(key: Buffer, blob: Buffer): Buffer {
  const iv = blob.subarray(0, IV_LEN);
  const tag = blob.subarray(blob.length - TAG_LEN);
  const ct = blob.subarray(IV_LEN, blob.length - TAG_LEN);
  const decipher = createDecipheriv(ALG, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]);
}

// decrypted DEKs are cached in-process so we dont unwrap on every field op
// they only ever live in memory, the DB holds the wrapped form
const dekCache = new Map<string, Buffer>();

export function evictDek(userId: string): void {
  dekCache.delete(userId);
}

async function getOrCreateDek(userId: string): Promise<Buffer> {
  const cached = dekCache.get(userId);
  if (cached) return cached;

  const existing = await pool.query<{ wrapped_dek: Buffer }>(
    'SELECT wrapped_dek FROM user_data_keys WHERE user_id = $1',
    [userId],
  );
  if (existing.rows[0]) {
    const dek = gcmDecrypt(KEK, existing.rows[0].wrapped_dek);
    dekCache.set(userId, dek);
    return dek;
  }

  const dek = randomBytes(32);
  const wrapped = gcmEncrypt(KEK, dek);
  const inserted = await pool.query<{ wrapped_dek: Buffer }>(
    `INSERT INTO user_data_keys (user_id, wrapped_dek) VALUES ($1, $2)
     ON CONFLICT (user_id) DO NOTHING
     RETURNING wrapped_dek`,
    [userId, wrapped],
  );
  if (inserted.rows[0]) {
    dekCache.set(userId, dek);
    return dek;
  }
  // lost an insert race so read the winner's key
  const reread = await pool.query<{ wrapped_dek: Buffer }>(
    'SELECT wrapped_dek FROM user_data_keys WHERE user_id = $1',
    [userId],
  );
  const dek2 = gcmDecrypt(KEK, reread.rows[0]!.wrapped_dek);
  dekCache.set(userId, dek2);
  return dek2;
}

// encrypt a field value under the owning user's DEK, returns a self-describing token (enc.v1.<base64>)
export async function encryptFor(userId: string, plaintext: string): Promise<string> {
  const dek = await getOrCreateDek(userId);
  return PREFIX + gcmEncrypt(dek, Buffer.from(plaintext, 'utf8')).toString('base64');
}

// decrypt a token produced by encryptFor
// values without the prefix are treated as legacy plaintext and returned unchanged so reads stay correct before/after a backfill and for any un-migrated row
export async function decryptFor(userId: string, value: string): Promise<string> {
  if (!value.startsWith(PREFIX)) return value;
  const blob = Buffer.from(value.slice(PREFIX.length), 'base64');
  const dek = await getOrCreateDek(userId);
  return gcmDecrypt(dek, blob).toString('utf8');
}

export function isEncrypted(value: string): boolean {
  return value.startsWith(PREFIX);
}
