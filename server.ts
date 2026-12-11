import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Server-side salted scrypt credential (plaintext digits never stored in source)
let activePinSalt = '5abf2749d5df6afffc2dc9e54d0ac50a';
let activePinHashHex =
  'a5cf892e5870bdb74eab6763508d888c40c1097c69776cab772f877d08411669c60d4553ac80b2c9d3f53b081b881da929c91c360e8c1fe12eadb8585aa1a063';

const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_COOKIE_NAME = 'xh_admin_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

// In-memory brute-force protection per IP
const failedAttempts = new Map<string, { count: number; resetAt: number }>();

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function verifyPinValue(candidate: string): boolean {
  const envPin = process.env.ADMIN_PIN?.trim();
  if (envPin) {
    const a = Buffer.from(candidate, 'utf8');
    const b = Buffer.from(envPin, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
  const derived = crypto.scryptSync(candidate, activePinSalt, 64);
  const stored = Buffer.from(activePinHashHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function createSignedToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      exp: Date.now() + SESSION_TTL_MS,
      nonce: crypto.randomBytes(8).toString('hex'),
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifySignedToken(token: string | undefined): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return parsed.role === 'admin' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    out[key] = decodeURIComponent(val);
  }
  return out;
}

function extractAdminToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME];
}

function isSameOriginOrXhr(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '') as string;
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [`${SESSION_COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/admin/session', (req: Request, res: Response) => {
    const token = extractAdminToken(req);
    const authenticated = verifySignedToken(token);
    res.json({ authenticated });
  });

  app.post('/api/admin/verify-pin', (req: Request, res: Response) => {
    if (!isSameOriginOrXhr(req)) {
      res.status(403).json({ ok: false, error: 'Forbidden request origin.' });
      return;
    }

    const ip = getClientIp(req);
    const now = Date.now();
    const record = failedAttempts.get(ip);
    if (record && record.resetAt > now && record.count >= 12) {
      res.status(429).json({
        ok: false,
        error: 'Too many attempts. Please wait a few minutes before trying again.',
      });
      return;
    }

    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (!/^\d{4,12}$/.test(pin)) {
      res.status(400).json({ ok: false, error: 'Please enter a valid numeric PIN.' });
      return;
    }

    if (!verifyPinValue(pin)) {
      const nextCount = record && record.resetAt > now ? record.count + 1 : 1;
      failedAttempts.set(ip, { count: nextCount, resetAt: now + 15 * 60 * 1000 });
      res.status(401).json({ ok: false, error: 'Invalid admin PIN. Access denied.' });
      return;
    }

    failedAttempts.delete(ip);
    const token = createSignedToken();
    setSessionCookie(req, res, token);
    res.json({ ok: true, token });
  });

  app.post('/api/admin/change-pin', (req: Request, res: Response) => {
    if (!isSameOriginOrXhr(req)) {
      res.status(403).json({ ok: false, error: 'Forbidden request origin.' });
      return;
    }
    const token = extractAdminToken(req);
    if (!verifySignedToken(token)) {
      res.status(401).json({ ok: false, error: 'Unauthorized.' });
      return;
    }
    if (process.env.ADMIN_PIN?.trim()) {
      res.status(400).json({
        ok: false,
        error: 'ADMIN_PIN is currently managed by environment configuration.',
      });
      return;
    }
    const newPin = typeof req.body?.newPin === 'string' ? req.body.newPin.trim() : '';
    if (!/^\d{4,12}$/.test(newPin)) {
      res.status(400).json({ ok: false, error: 'New PIN must be 4 to 12 digits.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(newPin, salt, 64).toString('hex');
    activePinSalt = salt;
    activePinHashHex = hash;
    res.json({ ok: true });
  });

  app.post('/api/admin/logout', (req: Request, res: Response) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  if (!IS_PROD) {
    process.env.DISABLE_HMR = 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`XH FASHION server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
