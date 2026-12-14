import crypto from 'node:crypto';
import { config } from './config.js';
import { parseCookies } from './utils.js';

export const SESSION_COOKIE_NAME = 'aether_sid';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function signToken(rawToken) {
  const sig = crypto
    .createHmac('sha256', config.sessionSecret)
    .update(rawToken)
    .digest('hex');
  return `${rawToken}.${sig}`;
}

function verifySignedToken(signedValue) {
  if (!signedValue || !signedValue.includes('.')) return null;
  const idx = signedValue.lastIndexOf('.');
  const rawToken = signedValue.slice(0, idx);
  const sig = signedValue.slice(idx + 1);
  const expectedSig = crypto
    .createHmac('sha256', config.sessionSecret)
    .update(rawToken)
    .digest('hex');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  return rawToken;
}

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function createSessionCookieHeader(signedToken, maxAgeSeconds = Math.floor(SESSION_TTL_MS / 1000)) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(signedToken)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (config.siteUrl.startsWith('https://')) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function clearSessionCookieHeader() {
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export async function createUserSession(db, userId) {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  await db.run('INSERT INTO sessions (user_id, token_hash, expires_at) VALUES (?, ?, ?)', [
    userId,
    tokenHash,
    expiresAt,
  ]);
  return signToken(rawToken);
}

export async function destroyUserSession(db, req) {
  const cookies = parseCookies(req.headers.cookie);
  const signed = cookies[SESSION_COOKIE_NAME];
  const rawToken = verifySignedToken(signed);
  if (rawToken) {
    await db.run('DELETE FROM sessions WHERE token_hash = ?', [hashToken(rawToken)]);
  }
}

export async function getCurrentUser(db, req) {
  const cookies = parseCookies(req.headers.cookie);
  const signed = cookies[SESSION_COOKIE_NAME];
  const rawToken = verifySignedToken(signed);
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);
  const row = await db.get(
    `SELECT u.id, u.username, u.email, u.role, u.created_at, s.expires_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?`,
    [tokenHash]
  );
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await db.run('DELETE FROM sessions WHERE token_hash = ?', [tokenHash]);
    return null;
  }
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    role: row.role,
    created_at: row.created_at,
  };
}
