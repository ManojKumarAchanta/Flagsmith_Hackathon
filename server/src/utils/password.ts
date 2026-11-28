import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

const SALT_BYTES = 16
const KEY_LENGTH = 64

/** Hashes a plaintext password using scrypt with a random per-user salt. */
export function hashPassword(password: string): string {
  const salt = randomBytes(SALT_BYTES).toString('hex')
  const derived = scryptSync(password, salt, KEY_LENGTH).toString('hex')
  return `${salt}:${derived}`
}

/** Verifies a plaintext password against a stored `salt:hash` string in constant time. */
export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(':')
  if (!salt || !expectedHex) return false
  const expectedBuffer = Buffer.from(expectedHex, 'hex')
  const actualBuffer = scryptSync(password, salt, expectedBuffer.length)
  return expectedBuffer.length === actualBuffer.length && timingSafeEqual(expectedBuffer, actualBuffer)
}
