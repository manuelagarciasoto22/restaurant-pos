import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import Database from 'better-sqlite3'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  backupFileName,
  createBackup,
  listBackups,
  needsAutoBackup,
  replaceDatabaseFile,
  rotateBackups,
  validateBackupFile
} from './backup-files'

let dir: string

// A tiny database with the tables a real POS database always has.
function createPosDatabase(path: string, migrations = 3, name = 'Los Helechos'): Database.Database {
  const db = new Database(path)
  db.exec(`
    create table business_settings (id text primary key, name text);
    create table __drizzle_migrations (id integer primary key, hash text);
  `)
  db.prepare("insert into business_settings values ('default', ?)").run(name)
  for (let i = 0; i < migrations; i++) {
    db.prepare('insert into __drizzle_migrations (hash) values (?)').run(`m${i}`)
  }
  return db
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'pos-backup-'))
})

afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

describe('backupFileName', () => {
  it('sorts by date and shows the reason', () => {
    expect(backupFileName(new Date(2026, 9, 5, 9, 3, 7), 'auto')).toBe(
      'restaurant-2026-10-05_09-03-07-auto.db'
    )
  })
})

describe('createBackup + listBackups', () => {
  it('writes a usable copy and lists it', () => {
    const db = createPosDatabase(join(dir, 'live.db'))
    const backups = join(dir, 'backups')
    createBackup(db, backups, 'manual', new Date(2026, 9, 25, 14, 30, 5))
    db.close()

    const [backup] = listBackups(backups)
    expect(backup.fileName).toBe('restaurant-2026-10-25_14-30-05-manual.db')
    expect(backup.reason).toBe('manual')

    const copy = new Database(join(backups, backup.fileName), { readonly: true })
    expect(copy.prepare('select name from business_settings').get()).toEqual({
      name: 'Los Helechos'
    })
    copy.close()
  })

  it('does not overwrite two backups made in the same second', () => {
    const db = createPosDatabase(join(dir, 'live.db'))
    const now = new Date(2026, 9, 25, 14, 30, 5)
    createBackup(db, dir, 'manual', now)
    createBackup(db, dir, 'manual', now)
    db.close()
    expect(listBackups(dir)).toHaveLength(2)
  })

  it('ignores files that are not backups', () => {
    writeFileSync(join(dir, 'fotos.zip'), 'x')
    writeFileSync(join(dir, 'restaurant.db'), 'x')
    expect(listBackups(dir)).toEqual([])
  })
})

describe('rotateBackups', () => {
  it('keeps the newest ones and leaves other files alone', () => {
    const db = createPosDatabase(join(dir, 'live.db'))
    for (let day = 1; day <= 9; day++) createBackup(db, dir, 'auto', new Date(2026, 9, day, 22))
    db.close()

    const deleted = rotateBackups(dir, 7)
    expect(deleted).toEqual([
      'restaurant-2026-10-02_22-00-00-auto.db',
      'restaurant-2026-10-01_22-00-00-auto.db'
    ])
    expect(listBackups(dir)).toHaveLength(7)
    expect(readdirSync(dir)).toContain('live.db')
  })
})

describe('needsAutoBackup', () => {
  it('is needed with no backups or when the newest is a day old', () => {
    expect(needsAutoBackup(dir)).toBe(true)
    const db = createPosDatabase(join(dir, 'live.db'))
    createBackup(db, dir, 'auto', new Date(2026, 9, 25, 8, 0, 0))
    db.close()
    expect(needsAutoBackup(dir, new Date(2026, 9, 25, 20, 0, 0))).toBe(false)
    expect(needsAutoBackup(dir, new Date(2026, 9, 26, 8, 0, 0))).toBe(true)
  })
})

describe('validateBackupFile', () => {
  it('accepts a healthy POS database', () => {
    createPosDatabase(join(dir, 'ok.db')).close()
    expect(() => validateBackupFile(join(dir, 'ok.db'), 10)).not.toThrow()
  })

  it('rejects a file that is not a database', () => {
    writeFileSync(join(dir, 'fake.db'), 'esto no es una base de datos')
    expect(() => validateBackupFile(join(dir, 'fake.db'), 10)).toThrow('no es una base de datos')
  })

  it('rejects a database from another program', () => {
    const other = new Database(join(dir, 'other.db'))
    other.exec('create table clientes (id integer)')
    other.close()
    expect(() => validateBackupFile(join(dir, 'other.db'), 10)).toThrow(
      'no es una copia de este POS'
    )
  })

  it('rejects a backup from a newer version of the app', () => {
    createPosDatabase(join(dir, 'newer.db'), 12).close()
    expect(() => validateBackupFile(join(dir, 'newer.db'), 10)).toThrow('versión más nueva')
  })
})

describe('replaceDatabaseFile', () => {
  it('puts the backup in place and drops the old WAL files', () => {
    createPosDatabase(join(dir, 'backup.db'), 3, 'Restaurado').close()
    createPosDatabase(join(dir, 'live.db'), 3, 'Actual').close()
    writeFileSync(join(dir, 'live.db-wal'), 'old')

    replaceDatabaseFile(join(dir, 'live.db'), join(dir, 'backup.db'))

    expect(readdirSync(dir)).not.toContain('live.db-wal')
    const live = new Database(join(dir, 'live.db'), { readonly: true })
    expect(live.prepare('select name from business_settings').get()).toEqual({ name: 'Restaurado' })
    live.close()
  })
})
