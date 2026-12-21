type DialogProps = {
  title: string
  size?: 'md' | 'lg'
  onClose: () => void
  children: React.ReactNode
}

function Dialog({ title, size = 'md', onClose, children }: DialogProps): React.JSX.Element {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-brand-dark/50 p-4"
      onMouseDown={(event) => {
        // Close when clicking the dark background, not the dialog itself.
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`w-full rounded-xl bg-white p-6 shadow-xl ${size === 'lg' ? 'max-w-xl' : 'max-w-md'}`}
      >
        <h2 className="mb-5 text-xl font-bold">{title}</h2>
        {children}
      </div>
    </div>
  )
}

export default Dialog
