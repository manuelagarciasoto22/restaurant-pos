import { and, asc, count, eq, ne } from 'drizzle-orm'
import type { Permission } from '@shared/permissions'
import type { Role, User } from '@shared/types'
import type { AppDatabase } from '../database/client'
import { rolePermissions, roles, users } from '../database/schema'

// Only for authentication: the one place where the hash leaves the database.
export type UserWithHash = User & { passwordHash: string; recoveryCodeHash: string | null }

type UserRow = typeof users.$inferInsert

const userColumns = {
  id: users.id,
  roleId: users.roleId,
  roleCode: roles.code,
  roleName: roles.name,
  name: users.name,
  username: users.username,
  isActive: users.isActive,
  createdAt: users.createdAt,
  updatedAt: users.updatedAt
}

export function countUsers(db: AppDatabase): number {
  return db.select({ value: count() }).from(users).get()?.value ?? 0
}

export function findAllUsers(db: AppDatabase): User[] {
  return db
    .select(userColumns)
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.id))
    .orderBy(asc(users.name))
    .all()
}

export function findUserById(db: AppDatabase, id: string): User | undefined {
  return db
    .select(userColumns)
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.id))
    .where(eq(users.id, id))
    .get()
}

export function findUserWithHashByUsername(
  db: AppDatabase,
  username: string
): UserWithHash | undefined {
  return db
    .select({
      ...userColumns,
      passwordHash: users.passwordHash,
      recoveryCodeHash: users.recoveryCodeHash
    })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.id))
    .where(eq(users.username, username))
    .get()
}

export function existsUsername(db: AppDatabase, username: string, exceptId = ''): boolean {
  const row = db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.username, username), ne(users.id, exceptId)))
    .get()
  return row !== undefined
}

// Active administrators other than exceptId: used to never lose the last one.
export function countOtherActiveAdmins(db: AppDatabase, exceptId: string): number {
  return (
    db
      .select({ value: count() })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(and(eq(roles.code, 'ADMIN'), eq(users.isActive, true), ne(users.id, exceptId)))
      .get()?.value ?? 0
  )
}

export function insertUser(db: AppDatabase, user: UserRow): void {
  db.insert(users).values(user).run()
}

export function updateUser(db: AppDatabase, id: string, changes: Partial<UserRow>): void {
  db.update(users).set(changes).where(eq(users.id, id)).run()
}

export function findAllRoles(db: AppDatabase): Role[] {
  return db.select().from(roles).orderBy(asc(roles.name)).all()
}

export function findRoleById(db: AppDatabase, id: string): Role | undefined {
  return db.select().from(roles).where(eq(roles.id, id)).get()
}

export function findRoleByCode(db: AppDatabase, code: Role['code']): Role | undefined {
  return db.select().from(roles).where(eq(roles.code, code)).get()
}

export function findPermissionsByRole(db: AppDatabase, roleId: string): Permission[] {
  return db
    .select({ permission: rolePermissions.permission })
    .from(rolePermissions)
    .where(eq(rolePermissions.roleId, roleId))
    .all()
    .map((row) => row.permission as Permission)
}
