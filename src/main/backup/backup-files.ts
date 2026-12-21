import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'fs'
import { join } from 'path'
import Database from 'better-sqlite3'
import type { BackupFile, BackupReason } from '@shared/types'

// File handling for backups, without Electron, so it can be tested with Vitest.
// Names look like "restaurant-2026-10-25_14-30-05-auto.db": sorting by name is
// sorting by date, and the reason is readable in the file explorer too.

const PREFIX = 'restaurant-'
const NAME_PATTERN =
  /^restaurant-(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})-(\d{2})(?:-([a-z-]+))?\.db$/
const REASONS: BackupReason[] = ['auto', 'manual', 'antes-de-actualizar', 'antes-de-restaurar']

const pad = (n: number): string => String(n).padStart(2, '0')

export function backupFileName(date: Date, reason: BackupReason): string {
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  const time = `${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`
  return `${PREFIX}${day}_${time}-${reason}.db`
}

// VACUUM INTO writes a consistent, compact copy while the app keeps running:
// unlike copying the file, it includes what is still in the WAL file.
export function createBackup(
  sqlite: Database.Database,
  dir: string,
  reason: BackupReason,
  now = new Date()
): string {
  mkdirSync(dir, { recursive: true })
  let path = join(dir, backupFileName(now, reason))
  // Two backups in the same second (e.g. manual right after auto) must not collide.
  for (let n = 2; existsSync(path); n++) {
    path = join(dir, backupFileName(now, reason).replace(/\.db$/, `-${n}.db`))
  }
  sqlite.prepare('VACUUM INTO ?').run(path)
  return path
}

// Newest first. Only files with our name pattern: never touches anything else
// the user keeps in that folder.
export function listBackups(dir: string): BackupFile[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .map((fileName) => ({
      fileName,
      match: NAME_PATTERN.exec(fileName.replace(/-\d+\.db$/, '.db'))
    }))
    .filter((entry): entry is { fileName: string; match: RegExpExecArray } => entry.match !== null)
    .map(({ fileName, match }) => {
      const [, y, mo, d, h, mi, s, reason] = match
      const created = new Date(+y, +mo - 1, +d, +h, +mi, +s)
      return {
        fileName,
        reason: REASONS.includes(reason as BackupReason) ? (reason as BackupReason) : null,
        sizeBytes: statSync(join(dir, fileName)).size,
        createdAt: created.toISOString()
      }
    })
    .sort((a, b) => b.fileName.localeCompare(a.fileName))
}

// Keeps the newest `keep` backups and deletes the older ones.
export function rotateBackups(dir: string, keep: number): string[] {
  const old = listBackups(dir).slice(keep)
  for (const backup of old) rmSync(join(dir, backup.fileName))
  return old.map((backup) => backup.fileName)
}

export function needsAutoBackup(dir: string, now = new Date(), maxAgeHours = 24): boolean {
  const newest = listBackups(dir)[0]
  if (!newest) return true
  return now.getTime() - new Date(newest.createdAt).getTime() >= maxAgeHours * 3_600_000
}

// A problem with the chosen file, with a message for the user.
export class InvalidBackupError extends Error {}

// Before replacing the real database, make sure the file is a healthy POS database
// that this version of the app understands.
export function validateBackupFile(path: string, knownMigrations: number): void {
  if (!existsSync(path)) throw new InvalidBackupError('El archivo no existe')
  let backup: Database.Database
  try {
    backup = new Database(path, { readonly: true, fileMustExist: true })
  } catch {
    throw new InvalidBackupError('El archivo no es una base de datos válida')
  }
  try {
    const integrity = backup.pragma('integrity_check', { simple: true })
    if (integrity !== 'ok') throw new InvalidBackupError('El archivo está dañado')

    const tables = backup
      .prepare("select name from sqlite_master where type = 'table'")
      .all()
      .map((row) => (row as { name: string }).name)
    if (!tables.includes('business_settings') || !tables.includes('__drizzle_migrations')) {
      throw new InvalidBackupError('El archivo no es una copia de este POS')
    }

    const applied = (
      backup.prepare('select count(*) as n from __drizzle_migrations').get() as { n: number }
    ).n
    if (applied > knownMigrations) {
      throw new InvalidBackupError(
        'La copia es de una versión más nueva del POS. Actualiza la aplicación primero.'
      )
    }
  } catch (error) {
    if (error instanceof InvalidBackupError) throw error
    // Anything SQLite itself complains about ("file is not a database"...).
    throw new InvalidBackupError('El archivo no es una base de datos válida')
  } finally {
    backup.close()
  }
}

// Puts the backup in place of the database. The database connection must be
// closed first; the WAL files belong to the old database and are removed.
export function replaceDatabaseFile(dbPath: string, backupPath: string): void {
  rmSync(`${dbPath}-wal`, { force: true })
  rmSync(`${dbPath}-shm`, { force: true })
  copyFileSync(backupPath, dbPath)
}
