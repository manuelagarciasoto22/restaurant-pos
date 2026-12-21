import { useState } from 'react'
import type { DiningTable } from '@shared/types'
import Button from '@renderer/components/ui/Button'
import { useTables } from '@renderer/modules/tables/hooks/useTables'
import TableFormDialog from '../components/TableFormDialog'

// null = dialog closed, 'new' = creating, a table = editing that one.
type Editing = DiningTable | 'new' | null

function TablesSettingsPage(): React.JSX.Element {
  const { data: tables, status, error, reload } = useTables()
  const [editing, setEditing] = useState<Editing>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const toggleActive = async (table: DiningTable): Promise<void> => {
    setActionError(null)
    const result = await window.api.tables.setActive(table.id, !table.isActive)
    if (!result.ok) {
      setActionError(result.error)
      return
    }
    await reload()
  }

  const handleSaved = async (): Promise<void> => {
    setEditing(null)
    await reload()
  }

  if (status === 'loading') return <p className="text-slate-500">Cargando mesas…</p>
  if (status === 'error') return <p className="text-red-700">Error: {error}</p>

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-slate-600">Aparecen en la pantalla de Mesas en este orden.</p>
        <Button onClick={() => setEditing('new')}>+ Nueva mesa</Button>
      </div>

      {actionError && (
        <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-red-700">{actionError}</p>
      )}

      {tables.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-slate-300 p-10 text-center text-slate-500">
          Todavía no hay mesas. Crea la primera, por ejemplo &quot;Mesa 1&quot;.
        </div>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-xl bg-white shadow-sm">
          {tables.map((table) => (
            <li key={table.id} className="flex items-center gap-4 px-5 py-4">
              <span
                className={`flex-1 text-lg font-medium ${table.isActive ? '' : 'text-slate-400 line-through'}`}
              >
                {table.name}
              </span>
              {table.zone && (
                <span className="rounded-full bg-cream px-3 py-1 text-sm text-brand-dark">
                  {table.zone}
                </span>
              )}
              {table.capacity && <span className="text-slate-500">{table.capacity} personas</span>}
              {!table.isActive && (
                <span className="rounded-full bg-cream px-3 py-1 text-sm text-slate-500">
                  Inactiva
                </span>
              )}
              <Button variant="secondary" onClick={() => setEditing(table)}>
                Editar
              </Button>
              <Button
                variant={table.isActive ? 'danger' : 'secondary'}
                onClick={() => toggleActive(table)}
              >
                {table.isActive ? 'Desactivar' : 'Activar'}
              </Button>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <TableFormDialog
          table={editing === 'new' ? undefined : editing}
          zones={[...new Set(tables.map((t) => t.zone).filter((z) => z !== null))]}
          onClose={() => setEditing(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  )
}

export default TablesSettingsPage
