import { useState } from 'react'
import { formatMoney } from '@shared/money'
import type { Modifier } from '@shared/types'
import Button from '@renderer/components/ui/Button'
import { useIpcQuery } from '@renderer/hooks/useIpcQuery'
import ModifierFormDialog from '../components/ModifierFormDialog'
import { useCategories } from '../hooks/useCategories'

const noModifiers: Modifier[] = []

// null = dialog closed, 'new' = creating, a modifier = editing that one.
type Editing = Modifier | 'new' | null

// Extras and indications ("+ queso", "sin cebolla"), offered per category.
function ModifiersPage(): React.JSX.Element {
  const modifiers = useIpcQuery(window.api.modifiers.list, noModifiers)
  const categories = useCategories()
  const [editing, setEditing] = useState<Editing>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  if (modifiers.status === 'loading' || categories.status === 'loading') {
    return <p className="text-slate-500">Cargando adiciones…</p>
  }
  if (modifiers.status === 'error' || categories.status === 'error') {
    return <p className="text-red-700">Error: {modifiers.error ?? categories.error}</p>
  }

  const categoryName = new Map(categories.data.map((category) => [category.id, category.name]))

  const toggleActive = async (modifier: Modifier): Promise<void> => {
    setActionError(null)
    const result = await window.api.modifiers.setActive(modifier.id, !modifier.isActive)
    if (!result.ok) setActionError(result.error)
    else await modifiers.reload()
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-4">
        <p className="text-slate-600">
          Adiciones con precio (queso extra) o indicaciones sin costo (sin cebolla). En el pedido
          aparecen con el botón &quot;Adiciones&quot; de cada producto de estas categorías, donde
          también se puede escribir otra con su valor.
        </p>
        <Button className="shrink-0" onClick={() => setEditing('new')}>
          + Nueva adición
        </Button>
      </div>

      {actionError && (
        <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-red-700">{actionError}</p>
      )}

      {modifiers.data.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-cream-dark p-10 text-center text-slate-500">
          Todavía no hay adiciones. Crea la primera, por ejemplo &quot;Extra queso&quot; o &quot;Sin
          cebolla&quot;.
        </div>
      ) : (
        <ul className="divide-y divide-cream-dark rounded-xl bg-white shadow-sm">
          {modifiers.data.map((modifier) => (
            <li key={modifier.id} className="flex items-center gap-4 px-5 py-4">
              <div className="min-w-0 flex-1">
                <div
                  className={`text-lg font-medium ${modifier.isActive ? '' : 'text-slate-400 line-through'}`}
                >
                  {modifier.name}
                </div>
                <div className="truncate text-sm text-slate-500">
                  {modifier.categoryIds.length === 0
                    ? 'Sin categorías: no se ofrece en ningún producto'
                    : modifier.categoryIds.map((id) => categoryName.get(id)).join(', ')}
                </div>
              </div>
              <span className="font-semibold tabular-nums">
                {modifier.price > 0 ? `+ ${formatMoney(modifier.price)}` : 'Sin costo'}
              </span>
              {!modifier.isActive && (
                <span className="rounded-full bg-cream px-3 py-1 text-sm text-slate-500">
                  Inactiva
                </span>
              )}
              <Button variant="secondary" onClick={() => setEditing(modifier)}>
                Editar
              </Button>
              <Button
                variant={modifier.isActive ? 'danger' : 'secondary'}
                onClick={() => toggleActive(modifier)}
              >
                {modifier.isActive ? 'Desactivar' : 'Activar'}
              </Button>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <ModifierFormDialog
          modifier={editing === 'new' ? undefined : editing}
          categories={categories.data}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null)
            await modifiers.reload()
          }}
        />
      )}
    </div>
  )
}

export default ModifiersPage
