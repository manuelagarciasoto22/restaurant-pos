import { randomInt } from 'crypto'

// No 0/O, 1/I/L: easy to read back from paper without mistakes.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const GROUPS = 4
const GROUP_LENGTH = 4

// 16 random characters from 31 symbols ≈ 79 bits: impossible to guess by trying.
// Formatted as "K7QM-3XRP-9FHT-2WBN" so it can be written down.
export function generateRecoveryCode(): string {
  const groups: string[] = []
  for (let g = 0; g < GROUPS; g++) {
    let group = ''
    for (let i = 0; i < GROUP_LENGTH; i++) group += ALPHABET[randomInt(ALPHABET.length)]
    groups.push(group)
  }
  return groups.join('-')
}

// What gets hashed and compared: uppercase, without dashes or spaces, so
// "k7qm 3xrp-9fht2wbn" matches "K7QM-3XRP-9FHT-2WBN".
export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[\s-]/g, '')
}
