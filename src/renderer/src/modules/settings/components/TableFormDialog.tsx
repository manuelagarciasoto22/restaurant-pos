import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { tableInputSchema, type TableInput } from '@shared/schemas/table.schema'
import type { DiningTable } from '@shared/types'
import Button from '@renderer/components/ui/Button'
import Dialog from '@renderer/components/ui/Dialog'
import Field, { inputClass } from '@renderer/components/ui/Field'

// The input gives text; the main process expects a whole number or null.
const tableFormSchema = tableInputSchema.extend({
  capacity: z.string().transform((text, ctx) => {
    const trimmed = text.trim()
    if (!trimmed) return null
    if (!/^\d+$/.test(trimmed)) {
      ctx.addIssue({ code: 'custom', message: 'Escribe un número entero, por ejemplo 4' })
      return z.NEVER
    }
    return Number(trimmed)
  })
})

type TableFormValues = z.input<typeof tableFormSchema>

type TableFormDialogProps = {
  // Without a table the dialog creates a new one; with one, it edits it.
  table?: DiningTable
  // Zones already used, offered as suggestions.
  zones?: string[]
  onClose: () => void
  onSaved: () => void
}

function TableFormDialog({
  table,
  zones = [],
  onClose,
  onSaved
}: TableFormDialogProps): React.JSX.Element {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting }
  } = useForm<TableFormValues, unknown, z.output<typeof tableFormSchema>>({
    resolver: zodResolver(tableFormSchema),
    defaultValues: {
      name: table?.name ?? '',
      capacity: table?.capacity != null ? String(table.capacity) : '',
      zone: table?.zone ?? ''
    }
  })

  const onSubmit = async (input: TableInput): Promise<void> => {
    const result = table
      ? await window.api.tables.update(table.id, input)
      : await window.api.tables.create(input)

    if (!result.ok) {
      setError('root', { message: result.error })
      return
    }
    onSaved()
  }

  return (
    <Dialog title={table ? 'Editar mesa' : 'Nueva mesa'} onClose={onClose}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <Field label="Nombre" htmlFor="table-name" error={errors.name?.message}>
          <input
            id="table-name"
            autoFocus
            autoComplete="off"
            placeholder="Mesa 1, Barra, Terraza A…"
            className={inputClass}
            {...register('name')}
          />
        </Field>

        <Field
          label="Capacidad (opcional)"
          htmlFor="table-capacity"
          error={errors.capacity?.message}
        >
          <input
            id="table-capacity"
            inputMode="numeric"
            autoComplete="off"
            placeholder="4"
            className={inputClass}
            {...register('capacity')}
          />
        </Field>

        <Field label="Zona (opcional)" htmlFor="table-zone" error={errors.zone?.message}>
          <input
            id="table-zone"
            autoComplete="off"
            list="table-zones"
            placeholder="Salón, Terraza, Segundo piso…"
            className={inputClass}
            {...register('zone')}
          />
          <datalist id="table-zones">
            {zones.map((zone) => (
              <option key={zone} value={zone} />
            ))}
          </datalist>
        </Field>
        {zones.length > 0 && (
          <p className="-mt-2 text-sm text-slate-500">Usadas: {zones.join(', ')}</p>
        )}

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

export default TableFormDialog
