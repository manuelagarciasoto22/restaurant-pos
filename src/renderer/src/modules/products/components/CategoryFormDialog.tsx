import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { categoryInputSchema, type CategoryInput } from '@shared/schemas/category.schema'
import type { Category } from '@shared/types'
import Button from '@renderer/components/ui/Button'
import Dialog from '@renderer/components/ui/Dialog'

type CategoryFormDialogProps = {
  // Without a category the dialog creates a new one; with one, it renames it.
  category?: Category
  onClose: () => void
  onSaved: () => void
}

function CategoryFormDialog({
  category,
  onClose,
  onSaved
}: CategoryFormDialogProps): React.JSX.Element {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting }
  } = useForm<CategoryInput>({
    resolver: zodResolver(categoryInputSchema),
    defaultValues: { name: category?.name ?? '' }
  })

  const onSubmit = async (input: CategoryInput): Promise<void> => {
    const result = category
      ? await window.api.categories.rename(category.id, input)
      : await window.api.categories.create(input)

    // Errors only the main process can detect (e.g. a duplicated name) come back here.
    if (!result.ok) {
      setError('name', { message: result.error })
      return
    }
    onSaved()
  }

  return (
    <Dialog title={category ? 'Editar categoría' : 'Nueva categoría'} onClose={onClose}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <label htmlFor="category-name" className="mb-1.5 block font-medium">
          Nombre
        </label>
        <input
          id="category-name"
          autoFocus
          autoComplete="off"
          className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-lg outline-none focus:border-brand focus:ring-2 focus:ring-brand/30"
          {...register('name')}
        />
        {errors.name && <p className="mt-1.5 text-sm text-red-700">{errors.name.message}</p>}

        <div className="mt-6 flex justify-end gap-3">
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

export default CategoryFormDialog
