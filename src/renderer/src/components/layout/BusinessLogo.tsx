import { Mountain } from 'lucide-react'
import { useAppStore } from '@renderer/app/app.store'

// The business logo, or a generic icon while there is none. On the dark sidebar
// the logo sits on a white tile so dark logos stay visible.
function BusinessLogo({ variant }: { variant: 'sidebar' | 'card' }): React.JSX.Element {
  const logo = useAppStore((state) => state.business?.logo ?? null)

  if (!logo) {
    return (
      <Mountain
        className={variant === 'sidebar' ? 'h-10 w-10' : 'mx-auto h-12 w-12 text-brand'}
        strokeWidth={1.5}
        aria-hidden
      />
    )
  }
  if (variant === 'sidebar') {
    return (
      <span className="flex h-24 w-24 items-center justify-center rounded-2xl bg-white p-2">
        <img src={logo} alt="" className="max-h-full max-w-full object-contain" />
      </span>
    )
  }
  return <img src={logo} alt="" className="mx-auto max-h-28 max-w-48 object-contain" />
}

export default BusinessLogo
