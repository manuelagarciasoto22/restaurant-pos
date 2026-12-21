import { randomUUID } from 'crypto'
import { z } from 'zod'
import { userCreateSchema, userUpdateSchema } from '@shared/schemas/user.schema'
import type { Role, User } from '@shared/types'
import type { AppDatabase } from '../database/client'
import { AppError } from '../errors'
import {
  countOtherActiveAdmins,
  existsUsername,
  findAllRoles,
  findAllUsers,
  findRoleById,
  findUserById,
  insertUser,
  updateUser
} from '../repositories/users.repository'
import { hashPassword } from '../security/password'
import { requireSession } from '../security/session'

const idSchema = z.string().min(1)

export function listUsers(db: AppDatabase): User[] {
  return findAllUsers(db)
}

export function listRoles(db: AppDatabase): Role[] {
  return findAllRoles(db)
}

export async function createUser(db: AppDatabase, input: unknown): Promise<User> {
  const data = userCreateSchema.parse(input)
  getExistingRole(db, data.roleId)
  assertUsernameAvailable(db, data.username)

  const now = new Date().toISOString()
  const id = randomUUID()
  insertUser(db, {
    id,
    roleId: data.roleId,
    name: data.name,
    username: data.username,
    passwordHash: await hashPassword(data.password),
    isActive: true,
    createdAt: now,
    updatedAt: now
  })
  return getExistingUser(db, id)
}

export async function editUser(db: AppDatabase, id: unknown, input: unknown): Promise<User> {
  const current = getExistingUser(db, idSchema.parse(id))
  const data = userUpdateSchema.parse(input)
  const role = getExistingRole(db, data.roleId)
  assertUsernameAvailable(db, data.username, current.id)

  if (role.id !== current.roleId) {
    // Changing your own role could lock you out of this very screen.
    if (current.id === requireSession().id) throw new AppError('No puedes cambiar tu propio rol')
    if (current.roleCode === 'ADMIN') assertNotLastAdmin(db, current.id)
  }

  updateUser(db, current.id, {
    name: data.name,
    username: data.username,
    roleId: role.id,
    ...(data.password ? { passwordHash: await hashPassword(data.password) } : {}),
    updatedAt: new Date().toISOString()
  })
  return getExistingUser(db, current.id)
}

// Users are never deleted: orders and cash shifts record who did them.
export function setUserActive(db: AppDatabase, id: unknown, isActive: unknown): User {
  const current = getExistingUser(db, idSchema.parse(id))
  const active = z.boolean().parse(isActive)

  if (!active) {
    if (current.id === requireSession().id) throw new AppError('No puedes desactivarte a ti mismo')
    if (current.roleCode === 'ADMIN') assertNotLastAdmin(db, current.id)
  }

  updateUser(db, current.id, { isActive: active, updatedAt: new Date().toISOString() })
  return getExistingUser(db, current.id)
}

function getExistingUser(db: AppDatabase, id: string): User {
  const user = findUserById(db, id)
  if (!user) throw new AppError('El usuario no existe')
  return user
}

function getExistingRole(db: AppDatabase, id: string): Role {
  const role = findRoleById(db, id)
  if (!role) throw new AppError('El rol no existe')
  return role
}

function assertUsernameAvailable(db: AppDatabase, username: string, exceptId?: string): void {
  if (existsUsername(db, username, exceptId)) {
    throw new AppError(`El usuario "${username}" ya existe`)
  }
}

// Without an active administrator nobody could manage users or settings again.
function assertNotLastAdmin(db: AppDatabase, userId: string): void {
  if (countOtherActiveAdmins(db, userId) === 0) {
    throw new AppError('Debe quedar al menos un administrador activo')
  }
}
