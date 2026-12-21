// primary: main actions (green). accent: charge and priority actions (mustard).
// dangerSolid: the confirm button of destructive dialogs.
type Variant = 'primary' | 'accent' | 'secondary' | 'danger' | 'dangerSolid'
type Size = 'md' | 'lg'

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant
  size?: Size
}

const variantClasses: Record<Variant, string> = {
  primary: 'bg-brand text-white hover:bg-brand-dark',
  accent: 'bg-accent text-brand-dark font-bold hover:bg-accent-dark',
  secondary: 'bg-white text-slate-800 ring-1 ring-slate-300 hover:bg-cream',
  danger: 'bg-white text-red-700 ring-1 ring-red-300 hover:bg-red-50',
  dangerSolid: 'bg-red-600 text-white hover:bg-red-700'
}

const sizeClasses: Record<Size, string> = {
  md: 'px-4 py-2.5 text-base',
  lg: 'px-6 py-3.5 text-lg'
}

function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: ButtonProps): React.JSX.Element {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...props}
    />
  )
}

export default Button
