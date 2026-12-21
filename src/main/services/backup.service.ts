import { app, BrowserWindow, dialog, shell } from 'electron'
import { join } from 'path'
import { z } from 'zod'
import { backupSettingsSchema } from '@shared/schemas/business.schema'
import type { BackupOverview, BackupReason, Business } from '@shared/types'
import { countKnownMigrations, getDatabasePath, type AppDatabase } from '../database/client'
import { AppError } from '../errors'
import {
  createBackup,
  InvalidBackupError,
  listBackups,
  needsAutoBackup,
  replaceDatabaseFile,
  rotateBackups,
  validateBackupFile
} from '../backup/backup-files'
import { findUserWithHashByUsername } from '../repositories/users.repository'
import { updateBusiness } from '../repositories/settings.repository'
import { verifyPassword } from '../security/password'
import { requireSession } from '../security/session'
import { getBusiness } from './settings.service'

export function getDefaultBackupDir(): string {
  return join(app.getPath('userData'), 'backups')
}

function getBackupDir(business: Pick<Business, 'backupDir'>): string {
  return business.backupDir ?? getDefaultBackupDir()
}

export function getBackupOverview(db: AppDatabase): BackupOverview {
  const business = getBusiness(db)
  const dir = getBackupDir(business)
  return { dir, isDefaultDir: business.backupDir === null, backups: listBackups(dir) }
}

export function backupNow(db: AppDatabase, reason: BackupReason): string {
  const business = getBusiness(db)
  const dir = getBackupDir(business)
  try {
    const path = createBackup(db.$client, dir, reason)
    rotateBackups(dir, business.backupKeep)
    return path
  } catch (error) {
    console.error('[backup] failed:', error)
    throw new AppError(
      `No se pudo crear la copia en ${dir}. Revisa que la carpeta exista y se pueda escribir (si es una USB, que esté conectada).`
    )
  }
}

// Called at startup and every hour: at most one automatic copy per day.
export function runAutoBackupIfDue(db: AppDatabase): void {
  const business = getBusiness(db)
  if (!business.autoBackup || !needsAutoBackup(getBackupDir(business))) return
  try {
    backupNow(db, 'auto')
  } catch (error) {
    // A missing USB drive must never stop the restaurant from selling.
    console.error('[backup] automatic backup skipped:', error)
  }
}

export function editBackupSettings(db: AppDatabase, input: unknown): Business {
  const data = backupSettingsSchema.parse(input)
  updateBusiness(db, { ...data, updatedAt: new Date().toISOString() })
  return getBusiness(db)
}

export async function chooseBackupDir(): Promise<string | null> {
  const window = BrowserWindow.getFocusedWindow()
  const options = {
    title: 'Carpeta para las copias de seguridad',
    properties: ['openDirectory', 'createDirectory'] as ('openDirectory' | 'createDirectory')[]
  }
  const result = window
    ? await dialog.showOpenDialog(window, options)
    : await dialog.showOpenDialog(options)
  return result.canceled ? null : (result.filePaths[0] ?? null)
}

export async function openBackupDir(db: AppDatabase): Promise<void> {
  const error = await shell.openPath(getBackupDir(getBusiness(db)))
  if (error) throw new AppError('No se pudo abrir la carpeta. ¿Ya se creó alguna copia?')
}

const restoreSchema = z.object({
  // A file from the list, or null to pick any file (e.g. from a USB drive).
  fileName: z.string().min(1).nullable(),
  password: z.string().min(1, 'Escribe tu contraseña')
})

// Replaces the whole database with a backup. Everything after that backup is lost,
// so: admin password, validation first, and a copy of the current state before.
export async function restoreBackup(
  db: AppDatabase,
  input: unknown
): Promise<{ restored: boolean }> {
  const session = requireSession()
  const { fileName, password } = restoreSchema.parse(input)
  const user = findUserWithHashByUsername(db, session.username)
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    throw new AppError('Contraseña incorrecta')
  }

  let sourcePath: string
  if (fileName) {
    const overview = getBackupOverview(db)
    if (!overview.backups.some((backup) => backup.fileName === fileName)) {
      throw new AppError('Esa copia ya no existe')
    }
    sourcePath = join(overview.dir, fileName)
  } else {
    const window = BrowserWindow.getFocusedWindow()
    const options = {
      title: 'Elige la copia de seguridad',
      filters: [{ name: 'Copias del POS', extensions: ['db'] }],
      properties: ['openFile'] as 'openFile'[]
    }
    const picked = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options)
    if (picked.canceled || !picked.filePaths[0]) return { restored: false }
    sourcePath = picked.filePaths[0]
  }

  try {
    validateBackupFile(sourcePath, countKnownMigrations())
  } catch (error) {
    if (error instanceof InvalidBackupError) throw new AppError(error.message)
    throw error
  }

  // So the restore itself can be undone by restoring this copy.
  backupNow(db, 'antes-de-restaurar')

  db.$client.close()
  replaceDatabaseFile(getDatabasePath(), sourcePath)

  // The open connection is gone: restart so everything loads from the restored file.
  setTimeout(() => {
    if (app.isPackaged) app.relaunch()
    app.exit(0)
  }, 1500)
  return { restored: true }
}

// Runs before applying the migrations of a new version (PDF §21: "antes de una
// actualización, backup automático"). The settings table may not have the backup
// columns yet, so it is read with plain SQL and falls back to the default folder.
export function backupBeforeUpdate(db: AppDatabase): void {
  let dir = getDefaultBackupDir()
  try {
    const row = db.$client
      .prepare("select backup_dir from business_settings where id = 'default'")
      .get() as { backup_dir: string | null } | undefined
    if (row?.backup_dir) dir = row.backup_dir
  } catch {
    // Older database without the column: the default folder it is.
  }
  try {
    createBackup(db.$client, dir, 'antes-de-actualizar')
  } catch (error) {
    if (dir === getDefaultBackupDir()) throw error
    // The configured folder (e.g. a USB drive) is not available: use the default one.
    createBackup(db.$client, getDefaultBackupDir(), 'antes-de-actualizar')
  }
}
