import { useState } from 'react'
import { Link } from 'react-router'
import { formatMoney } from '@shared/money'
import type { ProductListItem } from '@shared/types'
import Button from '@renderer/components/ui/Button'
import ProductFormDialog from '../components/ProductFormDialog'
import { useCategories } from '../hooks/useCategories'
import { useProducts } from '../hooks/useProducts'

// null = dialog closed, 'new' = creating, a product = editing that one.
type Editing = ProductListItem | 'new' | null

const ALL = 'all'

function ProductListPage(): React.JSX.Element {
  const products = useProducts()
  const categories = useCategories()
  const [filter, setFilter] = useState<string>(ALL)
  const [editing, setEditing] = useState<Editing>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const toggleActive = async (product: ProductListItem): Promise<void> => {
    setActionError(null)
    const result = await window.api.products.setActive(product.id, !product.isActive)
    if (!result.ok) {
      setActionError(result.error)
      return
    }
    await products.reload()
  }

  const handleSaved = async (): Promise<void> => {
    setEditing(null)
    await products.reload()
  }

  if (products.status === 'loading' || categories.status === 'loading') {
    return <p className="text-slate-500">Cargando productos…</p>
  }
  if (products.status === 'error' || categories.status === 'error') {
    return <p className="text-red-700">Error: {products.error ?? categories.error}</p>
  }

  // A product needs a category, so there is nothing to do without one.
  if (!categories.data.some((category) => category.isActive)) {
    return (
      <div className="rounded-xl border-2 border-dashed border-slate-300 p-10 text-center text-slate-500">
        Para crear productos primero necesitas una categoría activa.{' '}
        <Link to="../categories" className="font-semibold text-brand underline">
          Ir a Categorías
        </Link>
      </div>
    )
  }

  const visible =
    filter === ALL ? products.data : products.data.filter((p) => p.categoryId === filter)

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          <FilterChip active={filter === ALL} onClick={() => setFilter(ALL)}>
            Todas
          </FilterChip>
          {categories.data.map((category) => (
            <FilterChip
              key={category.id}
              active={filter === category.id}
              onClick={() => setFilter(category.id)}
            >
              {category.name}
            </FilterChip>
          ))}
        </div>
        <Button className="shrink-0" onClick={() => setEditing('new')}>
          + Nuevo producto
        </Button>
      </div>

      {actionError && (
        <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-red-700">{actionError}</p>
      )}

      {visible.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-slate-300 p-10 text-center text-slate-500">
          {products.data.length === 0
            ? 'Todavía no hay productos. Crea el primero.'
            : 'No hay productos en esta categoría.'}
        </div>
      ) : (
        <table className="w-full overflow-hidden rounded-xl bg-white text-left shadow-sm">
          <thead className="bg-cream text-sm text-slate-500 uppercase">
            <tr>
              <th className="px-5 py-3 font-semibold">Producto</th>
              <th className="px-5 py-3 font-semibold">Categoría</th>
              <th className="px-5 py-3 text-right font-semibold">Precio</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {visible.map((product) => (
              <tr key={product.id} className={product.isActive ? '' : 'text-slate-400'}>
                <td className="px-5 py-4">
                  <div className={`text-lg font-medium ${product.isActive ? '' : 'line-through'}`}>
                    {product.name}
                  </div>
                  {product.sku && <div className="text-sm text-slate-500">{product.sku}</div>}
                </td>
                <td className="px-5 py-4">{product.categoryName}</td>
                <td className="px-5 py-4 text-right text-lg font-semibold tabular-nums">
                  {formatMoney(product.price)}
                </td>
                <td className="px-5 py-4">
                  <div className="flex justify-end gap-2">
                    <Button variant="secondary" onClick={() => setEditing(product)}>
                      Editar
                    </Button>
                    <Button
                      variant={product.isActive ? 'danger' : 'secondary'}
                      onClick={() => toggleActive(product)}
                    >
                      {product.isActive ? 'Desactivar' : 'Activar'}
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {editing && (
        <ProductFormDialog
          product={editing === 'new' ? undefined : editing}
          categories={categories.data}
          onClose={() => setEditing(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  )
}

type FilterChipProps = {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}

function FilterChip({ active, onClick, children }: FilterChipProps): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-4 py-2 font-medium transition-colors ${
        active ? 'bg-accent text-brand-dark' : 'bg-white text-slate-700 ring-1 ring-cream-dark'
      }`}
    >
      {children}
    </button>
  )
}

export default ProductListPage
