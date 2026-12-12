import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt);
const KEY_LENGTH = 64;

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = (await scryptAsync(password, salt, KEY_LENGTH)) as Buffer;
  return `scrypt$${salt}$${derivedKey.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }

  const [, salt, originalHex] = parts;
  if (!salt || !originalHex) {
    return false;
  }

  const originalBuffer = Buffer.from(originalHex, 'hex');
  const derivedKey = (await scryptAsync(password, salt, originalBuffer.length)) as Buffer;

  if (derivedKey.length !== originalBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(derivedKey, originalBuffer);
}
