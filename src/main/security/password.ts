import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'crypto'

// scrypt is built into Node and is deliberately slow and memory-hungry: checking one
// password takes milliseconds, but trying millions of guesses against a stolen
// database becomes impractical. The random salt makes two equal passwords produce
// different hashes, so one cracked hash does not reveal the others.
const KEY_LENGTH = 64
const OPTIONS: ScryptOptions = { N: 16384, r: 8, p: 1 }

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, OPTIONS, (error, key) =>
      error ? reject(error) : resolve(key)
    )
  })
}

// Stored format: "scrypt$<salt>$<hash>", both in base64.
// scripts/reset-password.mjs writes the same format: keep both in sync.
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await deriveKey(password, salt)
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algorithm, saltBase64, hashBase64] = stored.split('$')
  if (algorithm !== 'scrypt' || !saltBase64 || !hashBase64) return false

  const expected = Buffer.from(hashBase64, 'base64')
  const actual = await deriveKey(password, Buffer.from(saltBase64, 'base64'))
  // Constant-time comparison: does not leak how many characters matched.
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}
