import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { formatAmount } from '@shared/money'
import { productInputSchema, type ProductInput } from '@shared/schemas/product.schema'
import type { Category, Product } from '@shared/types'
import Button from '@renderer/components/ui/Button'
import Dialog from '@renderer/components/ui/Dialog'
import Field, { inputClass } from '@renderer/components/ui/Field'
import { moneyText, optionalMoneyText } from '@renderer/lib/form'

// The form works with the text the cashier types ("32.000") and converts it to
// integer pesos (32000) before sending. The main process only ever receives numbers
// and validates them again with productInputSchema.
const productFormSchema = productInputSchema.extend({
  price: moneyText,
  cost: optionalMoneyText,
  minStock: z.string().transform((text, ctx) => {
    const trimmed = text.trim()
    if (!trimmed) return null
    if (!/^\d+$/.test(trimmed)) {
      ctx.addIssue({ code: 'custom', message: 'Escribe un número entero, por ejemplo 5' })
      return z.NEVER
    }
    return Number(trimmed)
  })
})

type ProductFormValues = z.input<typeof productFormSchema>

type ProductFormDialogProps = {
  // Without a product the dialog creates a new one; with one, it edits it.
  product?: Product
  categories: Category[]
  onClose: () => void
  onSaved: () => void
}

function ProductFormDialog({
  product,
  categories,
  onClose,
  onSaved
}: ProductFormDialogProps): React.JSX.Element {
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors, isSubmitting }
  } = useForm<ProductFormValues, unknown, ProductInput>({
    resolver: zodResolver(productFormSchema),
    defaultValues: {
      categoryId: product?.categoryId ?? '',
      name: product?.name ?? '',
      price: product ? formatAmount(product.price) : '',
      cost: product?.cost != null ? formatAmount(product.cost) : '',
      sku: product?.sku ?? '',
      description: product?.description ?? '',
      trackInventory: product?.trackInventory ?? false,
      minStock: product?.minStock != null ? String(product.minStock) : ''
    }
  })
  const trackInventory = useWatch({ control, name: 'trackInventory' })

  // Inactive categories are hidden, except the one this product is already in.
  const categoryOptions = categories.filter(
    (category) => category.isActive || category.id === product?.categoryId
  )

  const onSubmit = async (input: ProductInput): Promise<void> => {
    const result = product
      ? await window.api.products.update(product.id, input)
      : await window.api.products.create(input)

    // Errors only the main process can detect (duplicated name or code).
    if (!result.ok) {
      setError('root', { message: result.error })
      return
    }
    onSaved()
  }

  return (
    <Dialog title={product ? 'Editar producto' : 'Nuevo producto'} size="lg" onClose={onClose}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <Field label="Nombre" htmlFor="product-name" error={errors.name?.message}>
          <input
            id="product-name"
            autoFocus
            autoComplete="off"
            className={inputClass}
            {...register('name')}
          />
        </Field>

        <Field label="Categoría" htmlFor="product-category" error={errors.categoryId?.message}>
          <select id="product-category" className={inputClass} {...register('categoryId')}>
            <option value="">Elige una categoría…</option>
            {categoryOptions.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Precio de venta" htmlFor="product-price" error={errors.price?.message}>
            <input
              id="product-price"
              inputMode="numeric"
              autoComplete="off"
              placeholder="32.000"
              className={inputClass}
              {...register('price')}
            />
          </Field>
          <Field label="Costo (opcional)" htmlFor="product-cost" error={errors.cost?.message}>
            <input
              id="product-cost"
              inputMode="numeric"
              autoComplete="off"
              placeholder="14.000"
              className={inputClass}
              {...register('cost')}
            />
          </Field>
        </div>

        <div className="rounded-lg bg-cream p-4">
          <label className="flex items-center gap-3 font-medium">
            <input
              type="checkbox"
              className="h-5 w-5 accent-brand"
              {...register('trackInventory')}
            />
            Controlar inventario
          </label>
          <p className="mt-1 text-sm text-slate-500">
            Se descuenta al cobrar. Las cantidades se cargan en la pantalla de Inventario.
          </p>
          {trackInventory && (
            <div className="mt-3">
              <Field
                label="Avisar cuando queden (opcional)"
                htmlFor="product-min-stock"
                error={errors.minStock?.message}
              >
                <input
                  id="product-min-stock"
                  inputMode="numeric"
                  placeholder="5"
                  className={`${inputClass} max-w-32`}
                  {...register('minStock')}
                />
              </Field>
            </div>
          )}
        </div>

        <Field label="Código / SKU (opcional)" htmlFor="product-sku" error={errors.sku?.message}>
          <input id="product-sku" autoComplete="off" className={inputClass} {...register('sku')} />
        </Field>

        <Field
          label="Descripción (opcional)"
          htmlFor="product-description"
          error={errors.description?.message}
        >
          <textarea
            id="product-description"
            rows={2}
            className={inputClass}
            {...register('description')}
          />
        </Field>

        {errors.root && (
          <p className="rounded-lg bg-red-50 px-4 py-3 text-red-700">{errors.root.message}</p>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            Guardar
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

export default ProductFormDialog
