export const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-lg outline-none focus:border-brand focus:ring-2 focus:ring-brand/30'

type FieldProps = {
  label: string
  htmlFor: string
  error?: string
  children: React.ReactNode
}

// Label + input + error message, the same way in every form.
function Field({ label, htmlFor, error, children }: FieldProps): React.JSX.Element {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block font-medium">
        {label}
      </label>
      {children}
      {error && <p className="mt-1.5 text-sm text-red-700">{error}</p>}
    </div>
  )
}

export default Field
