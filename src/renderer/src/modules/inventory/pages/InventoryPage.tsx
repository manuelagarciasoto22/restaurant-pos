import { useState } from 'react'
import { Link } from 'react-router'
import type { InventoryItem } from '@shared/types'
import Button from '@renderer/components/ui/Button'
import { inputClass } from '@renderer/components/ui/Field'
import { useIpcQuery } from '@renderer/hooks/useIpcQuery'
import MovementDialog, { type MovementKind } from '../components/MovementDialog'
import MovementsDialog from '../components/MovementsDialog'
import { stockLevel, stockLevelLabels, stockLevelStyles } from '../lib/stock'

const noProducts: InventoryItem[] = []

type Action = { product: InventoryItem; kind: MovementKind } | null

function InventoryPage(): React.JSX.Element {
  const inventory = useIpcQuery(window.api.inventory.list, noProducts)
  const [onlyLow, setOnlyLow] = useState(false)
  const [search, setSearch] = useState('')
  const [action, setAction] = useState<Action>(null)
  const [history, setHistory] = useState<InventoryItem | null>(null)

  if (inventory.status === 'loading') return <p className="text-slate-500">Cargando inventario…</p>
  if (inventory.status === 'error') return <p className="text-red-700">Error: {inventory.error}</p>

  const products = inventory.data.filter((product) => product.isActive)
  const lowCount = products.filter((product) => stockLevel(product) !== 'ok').length
  const term = search.trim().toLowerCase()
  const visible = products
    .filter((product) => !onlyLow || stockLevel(product) !== 'ok')
    .filter((product) => !term || product.name.toLowerCase().includes(term))

  const replaceProduct = (updated: InventoryItem): void => {
    inventory.setData(
      inventory.data.map((product) => (product.id === updated.id ? updated : product))
    )
    setAction(null)
  }

  if (products.length === 0) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold text-brand">Inventario</h1>
        <div className="rounded-xl border-2 border-dashed border-slate-300 p-10 text-center text-slate-500">
          Ningún producto controla inventario todavía. Actívalo en{' '}
          <Link to="/products/items" className="font-semibold text-brand underline">
            Productos
          </Link>{' '}
          con la casilla &quot;Controlar inventario&quot;.
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold text-brand">Inventario</h1>
        <div className="flex items-center gap-3">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar producto"
            className={`${inputClass} max-w-56`}
          />
          <button
            type="button"
            onClick={() => setOnlyLow(!onlyLow)}
            className={`rounded-full px-4 py-2 font-medium whitespace-nowrap ${
              onlyLow
                ? 'bg-accent text-brand-dark'
                : 'bg-white text-slate-700 ring-1 ring-cream-dark'
            }`}
          >
            Bajo stock ({lowCount})
          </button>
        </div>
      </div>

      <table className="w-full overflow-hidden rounded-xl bg-white text-left shadow-sm">
        <thead className="bg-cream text-sm text-slate-500 uppercase">
          <tr>
            <th className="px-5 py-3 font-semibold">Producto</th>
            <th className="px-5 py-3 text-right font-semibold">Stock</th>
            <th className="px-5 py-3 font-semibold">Estado</th>
            <th className="px-5 py-3" />
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {visible.map((product) => {
            const level = stockLevel(product)
            return (
              <tr key={product.id}>
                <td className="px-5 py-3">
                  <button
                    type="button"
                    onClick={() => setHistory(product)}
                    className="text-left text-lg font-medium hover:text-brand"
                  >
                    {product.name}
                  </button>
                  <div className="text-sm text-slate-500">
                    {product.categoryName}
                    {product.minStock !== null && ` · mínimo ${product.minStock}`}
                  </div>
                </td>
                <td className="px-5 py-3 text-right text-2xl font-bold tabular-nums">
                  {product.stock}
                </td>
                <td className="px-5 py-3">
                  <span
                    className={`rounded-full px-3 py-1 text-sm font-semibold ${stockLevelStyles[level]}`}
                  >
                    {stockLevelLabels[level]}
                  </span>
                </td>
                <td className="px-5 py-3">
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="secondary"
                      onClick={() => setAction({ product, kind: 'PURCHASE' })}
                    >
                      + Entrada
                    </Button>
                    <Button
                      variant={product.counted ? 'secondary' : 'primary'}
                      onClick={() => setAction({ product, kind: 'COUNT' })}
                    >
                      {product.counted ? 'Conteo' : 'Conteo inicial'}
                    </Button>
                    <Button variant="danger" onClick={() => setAction({ product, kind: 'WASTE' })}>
                      Desperdicio
                    </Button>
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {visible.length === 0 && (
        <p className="text-slate-500">No hay productos que coincidan con el filtro.</p>
      )}
      <p className="text-sm text-slate-500">
        Toca el nombre de un producto para ver su historial. Las ventas se descuentan solas al
        cobrar.
      </p>

      {action && (
        <MovementDialog
          product={action.product}
          kind={action.kind}
          isFirstCount={!action.product.counted}
          onSaved={replaceProduct}
          onClose={() => setAction(null)}
        />
      )}
      {history && <MovementsDialog product={history} onClose={() => setHistory(null)} />}
    </div>
  )
}

export default InventoryPage
