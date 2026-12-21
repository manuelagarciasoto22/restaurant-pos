import { useState } from 'react'
import type { Role, User } from '@shared/types'
import { useAppStore } from '@renderer/app/app.store'
import Button from '@renderer/components/ui/Button'
import { useIpcQuery } from '@renderer/hooks/useIpcQuery'
import RecoveryCodeCard from '../components/RecoveryCodeCard'
import UserFormDialog from '../components/UserFormDialog'

// null = dialog closed, 'new' = creating, a user = editing that one.
type Editing = User | 'new' | null

const noUsers: User[] = []
const noRoles: Role[] = []

function UsersSettingsPage(): React.JSX.Element {
  const users = useIpcQuery(window.api.users.list, noUsers)
  const roles = useIpcQuery(window.api.users.roles, noRoles)
  const currentUserId = useAppStore((state) => state.session?.id)
  const [editing, setEditing] = useState<Editing>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const toggleActive = async (user: User): Promise<void> => {
    setActionError(null)
    const result = await window.api.users.setActive(user.id, !user.isActive)
    if (!result.ok) {
      setActionError(result.error)
      return
    }
    await users.reload()
  }

  const handleSaved = async (): Promise<void> => {
    setEditing(null)
    await users.reload()
  }

  if (users.status === 'loading' || roles.status === 'loading') {
    return <p className="text-slate-500">Cargando usuarios…</p>
  }
  if (users.status === 'error' || roles.status === 'error') {
    return <p className="text-red-700">Error: {users.error ?? roles.error}</p>
  }

  return (
    <div>
      <RecoveryCodeCard />

      <div className="mb-4 flex items-center justify-between">
        <p className="text-slate-600">Cada persona entra con su propio usuario y contraseña.</p>
        <Button onClick={() => setEditing('new')}>+ Nuevo usuario</Button>
      </div>

      {actionError && (
        <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-red-700">{actionError}</p>
      )}

      <ul className="divide-y divide-slate-200 rounded-xl bg-white shadow-sm">
        {users.data.map((user) => (
          <li key={user.id} className="flex items-center gap-4 px-5 py-4">
            <div className="flex-1">
              <div
                className={`text-lg font-medium ${user.isActive ? '' : 'text-slate-400 line-through'}`}
              >
                {user.name}
                {user.id === currentUserId && (
                  <span className="ml-2 text-sm font-normal text-slate-500">(tú)</span>
                )}
              </div>
              <div className="text-sm text-slate-500">{user.username}</div>
            </div>
            <span className="rounded-full bg-cream px-3 py-1 text-sm font-medium text-slate-700">
              {user.roleName}
            </span>
            {!user.isActive && (
              <span className="rounded-full bg-cream px-3 py-1 text-sm text-slate-500">
                Inactivo
              </span>
            )}
            <Button variant="secondary" onClick={() => setEditing(user)}>
              Editar
            </Button>
            <Button
              variant={user.isActive ? 'danger' : 'secondary'}
              onClick={() => toggleActive(user)}
            >
              {user.isActive ? 'Desactivar' : 'Activar'}
            </Button>
          </li>
        ))}
      </ul>

      {editing && (
        <UserFormDialog
          user={editing === 'new' ? undefined : editing}
          roles={roles.data}
          onClose={() => setEditing(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  )
}

export default UsersSettingsPage
