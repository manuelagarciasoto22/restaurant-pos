import { useState } from 'react'
import { formatAmount, parseMoney } from '@shared/money'
import type { Category, Modifier } from '@shared/types'
import Button from '@renderer/components/ui/Button'
import Dialog from '@renderer/components/ui/Dialog'
import Field, { inputClass } from '@renderer/components/ui/Field'

type ModifierFormDialogProps = {
  // Without a modifier the dialog creates a new one; with one, it edits it.
  modifier?: Modifier
  categories: Category[]
  onClose: () => void
  onSaved: () => void
}

function ModifierFormDialog({
  modifier,
  categories,
  onClose,
  onSaved
}: ModifierFormDialogProps): React.JSX.Element {
  const [name, setName] = useState(modifier?.name ?? '')
  const [priceText, setPriceText] = useState(modifier?.price ? formatAmount(modifier.price) : '')
  const [categoryIds, setCategoryIds] = useState<string[]>(modifier?.categoryIds ?? [])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const toggleCategory = (id: string): void =>
    setCategoryIds((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id]
    )

  const save = async (): Promise<void> => {
    // Blank price = an indication without cost ("Sin cebolla").
    const price = priceText.trim() ? parseMoney(priceText) : 0
    if (price === null) {
      setError('Escribe el valor en pesos, sin centavos. Ej: 4.000')
      return
    }
    setBusy(true)
    setError(null)
    const input = { name, price, categoryIds }
    const result = modifier
      ? await window.api.modifiers.update(modifier.id, input)
      : await window.api.modifiers.create(input)
    setBusy(false)
    if (!result.ok) setError(result.error)
    else onSaved()
  }

  const visibleCategories = categories.filter(
    (category) => category.isActive || categoryIds.includes(category.id)
  )

  return (
    <Dialog title={modifier ? 'Editar adición' : 'Nueva adición'} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
        className="space-y-4"
      >
        <Field label="Nombre" htmlFor="modifier-name">
          <input
            id="modifier-name"
            autoFocus
            autoComplete="off"
            maxLength={40}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Extra tocineta, Sin cebolla, Término medio…"
            className={inputClass}
          />
        </Field>

        <Field label="Precio adicional (opcional)" htmlFor="modifier-price">
          <input
            id="modifier-price"
            inputMode="numeric"
            autoComplete="off"
            value={priceText}
            onChange={(event) => setPriceText(event.target.value)}
            placeholder="Vacío = sin costo"
            className={`${inputClass} max-w-48`}
          />
        </Field>

        <fieldset>
          <legend className="mb-2 font-medium">Se ofrece en estas categorías</legend>
          {visibleCategories.length === 0 ? (
            <p className="text-sm text-slate-500">Primero crea categorías.</p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {visibleCategories.map((category) => (
                <label
                  key={category.id}
                  className="flex items-center gap-2 rounded-lg bg-cream px-3 py-2 font-medium"
                >
                  <input
                    type="checkbox"
                    checked={categoryIds.includes(category.id)}
                    onChange={() => toggleCategory(category.id)}
                    className="h-5 w-5 accent-brand"
                  />
                  {category.name}
                </label>
              ))}
            </div>
          )}
        </fieldset>

        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-red-700">{error}</p>}

        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={busy}>
            Guardar
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

export default ModifierFormDialog
