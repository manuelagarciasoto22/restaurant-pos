import { useState } from 'react'
import type { OrderItem } from '@shared/types'
import Button from '@renderer/components/ui/Button'
import Dialog from '@renderer/components/ui/Dialog'
import { inputClass } from '@renderer/components/ui/Field'

type ItemNotesDialogProps = {
  item: OrderItem
  onSave: (notes: string | null) => Promise<void>
  onClose: () => void
}

// "Sin cebolla", "término medio"... for the kitchen (CU-02).
function ItemNotesDialog({ item, onSave, onClose }: ItemNotesDialogProps): React.JSX.Element {
  const [notes, setNotes] = useState(item.notes ?? '')
  const [busy, setBusy] = useState(false)

  return (
    <Dialog title={`Nota: ${item.productName}`} onClose={onClose}>
      <form
        onSubmit={async (event) => {
          event.preventDefault()
          setBusy(true)
          await onSave(notes.trim() || null)
          setBusy(false)
        }}
      >
        <input
          autoFocus
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Sin cebolla, término medio…"
          maxLength={100}
          className={inputClass}
        />
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={busy}>
            Guardar nota
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

export default ItemNotesDialog
