import { useState } from 'react'
import type { Category } from '@shared/types'
import Button from '@renderer/components/ui/Button'
import CategoryFormDialog from '../components/CategoryFormDialog'
import { useCategories } from '../hooks/useCategories'

// null = dialog closed, 'new' = creating, a Category = editing that one.
type Editing = Category | 'new' | null

function CategoriesPage(): React.JSX.Element {
  const { data: categories, status, error, reload } = useCategories()
  const [editing, setEditing] = useState<Editing>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const toggleActive = async (category: Category): Promise<void> => {
    setActionError(null)
    const result = await window.api.categories.setActive(category.id, !category.isActive)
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

  if (status === 'loading') return <p className="text-slate-500">Cargando categorías…</p>
  if (status === 'error') return <p className="text-red-700">Error: {error}</p>

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-slate-600">
          Agrupan los productos en la pantalla de pedidos, en este orden.
        </p>
        <Button onClick={() => setEditing('new')}>+ Nueva categoría</Button>
      </div>

      {actionError && (
        <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-red-700">{actionError}</p>
      )}

      {categories.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-slate-300 p-10 text-center text-slate-500">
          Todavía no hay categorías. Crea la primera, por ejemplo &quot;Bebidas&quot;.
        </div>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-xl bg-white shadow-sm">
          {categories.map((category) => (
            <li key={category.id} className="flex items-center gap-4 px-5 py-4">
              <span
                className={`flex-1 text-lg font-medium ${category.isActive ? '' : 'text-slate-400 line-through'}`}
              >
                {category.name}
              </span>
              {!category.isActive && (
                <span className="rounded-full bg-cream px-3 py-1 text-sm text-slate-500">
                  Inactiva
                </span>
              )}
              <Button variant="secondary" onClick={() => setEditing(category)}>
                Editar
              </Button>
              <Button
                variant={category.isActive ? 'danger' : 'secondary'}
                onClick={() => toggleActive(category)}
              >
                {category.isActive ? 'Desactivar' : 'Activar'}
              </Button>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <CategoryFormDialog
          category={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  )
}

export default CategoriesPage
