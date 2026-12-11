const DEFAULT_PIN_SALT = 'xh_lux_pin_salt_9f3c2a7b1e';
const DEFAULT_PIN_HASH_HEX =
  'a577c4d8ae083feb87be53f616cd9f71fd7541a171722f845519f6edd4a5a41b';
const PBKDF2_ITERATIONS = 25000;

const STATIC_SESSION_KEY = 'xh_admin_static_session_v1';
const STATIC_PIN_OVERRIDE_KEY = 'xh_admin_static_pin_v1';
const STATIC_LOCK_KEY = 'xh_admin_static_lock_v1';
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

interface LockRecord {
  count: number;
  resetAt: number;
}

interface StoredPinHash {
  salt: string;
  hash: string;
}

function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function derivePinHashHex(pin: string, salt: string): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Secure browser cryptography requires HTTPS or localhost.');
  }
  const encoder = new TextEncoder();
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: encoder.encode(salt),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return Array.from(new Uint8Array(derivedBits))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function getLockRecord(): LockRecord | null {
  try {
    const raw = localStorage.getItem(STATIC_LOCK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LockRecord>;
    if (typeof parsed.count === 'number' && typeof parsed.resetAt === 'number') {
      return { count: parsed.count, resetAt: parsed.resetAt };
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function setLockRecord(record: LockRecord | null): void {
  try {
    if (!record) {
      localStorage.removeItem(STATIC_LOCK_KEY);
    } else {
      localStorage.setItem(STATIC_LOCK_KEY, JSON.stringify(record));
    }
  } catch {
    // Ignore storage errors
  }
}

function getActiveStaticCredential(): StoredPinHash {
  try {
    const raw = localStorage.getItem(STATIC_PIN_OVERRIDE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredPinHash>;
      if (typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
        return { salt: parsed.salt, hash: parsed.hash };
      }
    }
  } catch {
    // Ignore storage errors
  }
  return { salt: DEFAULT_PIN_SALT, hash: DEFAULT_PIN_HASH_HEX };
}

export function hasValidStaticAdminSession(): boolean {
  try {
    const raw = sessionStorage.getItem(STATIC_SESSION_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { exp?: number };
    if (typeof parsed.exp === 'number' && parsed.exp > Date.now()) {
      return true;
    }
    sessionStorage.removeItem(STATIC_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
  return false;
}

export function clearStaticAdminSession(): void {
  try {
    sessionStorage.removeItem(STATIC_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

export async function verifyStaticAdminPin(
  pin: string
): Promise<{ ok: boolean; error?: string }> {
  const cleaned = pin.trim();
  if (!/^\d{4,12}$/.test(cleaned)) {
    return { ok: false, error: 'Please enter a valid numeric PIN.' };
  }

  const now = Date.now();
  const lock = getLockRecord();
  if (lock && lock.resetAt > now && lock.count >= 12) {
    return {
      ok: false,
      error: 'Too many attempts. Please wait a few minutes before trying again.',
    };
  }

  try {
    const cred = getActiveStaticCredential();
    const candidateHex = await derivePinHashHex(cleaned, cred.salt);
    if (!constantTimeHexEqual(candidateHex, cred.hash)) {
      const nextCount = lock && lock.resetAt > now ? lock.count + 1 : 1;
      setLockRecord({ count: nextCount, resetAt: now + 15 * 60 * 1000 });
      return { ok: false, error: 'Invalid admin PIN. Access denied.' };
    }

    setLockRecord(null);
    try {
      sessionStorage.setItem(
        STATIC_SESSION_KEY,
        JSON.stringify({ exp: Date.now() + SESSION_TTL_MS })
      );
    } catch {
      // Ignore sessionStorage errors
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Unable to verify admin PIN on this browser.',
    };
  }
}

export async function updateStaticAdminPin(
  newPin: string
): Promise<{ ok: boolean; error?: string }> {
  const cleaned = newPin.trim();
  if (!/^\d{4,12}$/.test(cleaned)) {
    return { ok: false, error: 'New PIN must be 4 to 12 digits.' };
  }
  try {
    const saltBytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(saltBytes);
    const salt = Array.from(saltBytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const hash = await derivePinHashHex(cleaned, salt);
    localStorage.setItem(STATIC_PIN_OVERRIDE_KEY, JSON.stringify({ salt, hash }));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to update admin PIN.',
    };
  }
}
