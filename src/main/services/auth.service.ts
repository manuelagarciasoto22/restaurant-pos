import { randomUUID } from 'crypto'
import {
  loginSchema,
  newRecoveryCodeSchema,
  recoverPasswordSchema,
  setupAdminSchema
} from '@shared/schemas/user.schema'
import type { SessionUser, SetupAdminResult, User } from '@shared/types'
import type { AppDatabase } from '../database/client'
import { AppError } from '../errors'
import {
  countUsers,
  existsUsername,
  findPermissionsByRole,
  findRoleByCode,
  findUserById,
  findUserWithHashByUsername,
  insertUser,
  updateUser
} from '../repositories/users.repository'
import { hashPassword, verifyPassword } from '../security/password'
import { generateRecoveryCode, normalizeRecoveryCode } from '../security/recovery-code'
import { getSession, requireSession, setSession } from '../security/session'

// Same message for a wrong username and a wrong password, so nobody can use the
// login screen to find out which usernames exist.
const INVALID_LOGIN = 'Usuario o contraseña incorrectos'
const INVALID_RECOVERY = 'Usuario o código de recuperación incorrectos'

// A valid hash of a random password, checked when the username does not exist so
// that both failures take the same time.
const DUMMY_HASH_PROMISE = hashPassword(randomUUID())

// No users yet means a fresh installation: the app asks to create the administrator.
// There is no default "admin/admin" account that someone could forget to change.
export function needsSetup(db: AppDatabase): boolean {
  return countUsers(db) === 0
}

export async function setupAdmin(db: AppDatabase, input: unknown): Promise<SetupAdminResult> {
  const data = setupAdminSchema.parse(input)
  if (!needsSetup(db)) throw new AppError('El administrador ya fue creado')

  const adminRole = findRoleByCode(db, 'ADMIN')
  if (!adminRole) throw new Error('ADMIN role is missing from the seed')
  if (existsUsername(db, data.username)) throw new AppError('Ese usuario ya existe')

  const now = new Date().toISOString()
  const id = randomUUID()
  const recoveryCode = generateRecoveryCode()
  insertUser(db, {
    id,
    roleId: adminRole.id,
    name: data.name,
    username: data.username,
    passwordHash: await hashPassword(data.password),
    recoveryCodeHash: await hashRecoveryCode(recoveryCode),
    isActive: true,
    createdAt: now,
    updatedAt: now
  })
  return { session: startSession(db, getUserOrFail(db, id)), recoveryCode }
}

// "¿Olvidaste tu contraseña?" without internet: the user proves who they are with
// the code they wrote down. The code works once; a new one is returned to replace it.
export async function recoverPassword(
  db: AppDatabase,
  input: unknown
): Promise<{ recoveryCode: string }> {
  const { username, recoveryCode, password } = recoverPasswordSchema.parse(input)
  const user = findUserWithHashByUsername(db, username)

  // Same time and same message whether the user, the code or both are wrong.
  const storedHash = user?.recoveryCodeHash ?? (await DUMMY_HASH_PROMISE)
  const codeOk = await verifyPassword(normalizeRecoveryCode(recoveryCode), storedHash)
  if (!user || !user.recoveryCodeHash || !codeOk) throw new AppError(INVALID_RECOVERY)
  // A deactivated user stays deactivated: only an administrator can bring them back.
  if (!user.isActive) throw new AppError('Este usuario está desactivado')

  const newCode = generateRecoveryCode()
  updateUser(db, user.id, {
    passwordHash: await hashPassword(password),
    recoveryCodeHash: await hashRecoveryCode(newCode),
    updatedAt: new Date().toISOString()
  })
  return { recoveryCode: newCode }
}

// Replaces the logged-in user's recovery code (the old one stops working).
export async function createRecoveryCode(
  db: AppDatabase,
  input: unknown
): Promise<{ recoveryCode: string }> {
  const session = requireSession()
  const { password } = newRecoveryCodeSchema.parse(input)
  const user = findUserWithHashByUsername(db, session.username)
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    throw new AppError('Contraseña incorrecta')
  }

  const recoveryCode = generateRecoveryCode()
  updateUser(db, user.id, {
    recoveryCodeHash: await hashRecoveryCode(recoveryCode),
    updatedAt: new Date().toISOString()
  })
  return { recoveryCode }
}

export function hasRecoveryCode(db: AppDatabase): boolean {
  const session = requireSession()
  return Boolean(findUserWithHashByUsername(db, session.username)?.recoveryCodeHash)
}

// Stored like a password: whoever reads the database cannot use the code.
function hashRecoveryCode(code: string): Promise<string> {
  return hashPassword(normalizeRecoveryCode(code))
}

export async function login(db: AppDatabase, input: unknown): Promise<SessionUser> {
  const { username, password } = loginSchema.parse(input)
  const user = findUserWithHashByUsername(db, username)

  const passwordOk = await verifyPassword(
    password,
    user?.passwordHash ?? (await DUMMY_HASH_PROMISE)
  )
  if (!user || !passwordOk) throw new AppError(INVALID_LOGIN)
  if (!user.isActive) throw new AppError('Este usuario está desactivado')

  return startSession(db, user)
}

export function logout(): void {
  setSession(null)
}

export function currentUser(): SessionUser | null {
  return getSession()
}

function startSession(db: AppDatabase, user: User): SessionUser {
  const session: SessionUser = {
    id: user.id,
    name: user.name,
    username: user.username,
    roleCode: user.roleCode,
    roleName: user.roleName,
    permissions: findPermissionsByRole(db, user.roleId)
  }
  setSession(session)
  return session
}

function getUserOrFail(db: AppDatabase, id: string): User {
  const user = findUserById(db, id)
  if (!user) throw new Error(`user ${id} was just inserted but not found`)
  return user
}
