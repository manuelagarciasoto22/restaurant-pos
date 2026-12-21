import { useAppStore } from '@renderer/app/app.store'
import BusinessLogo from '@renderer/components/layout/BusinessLogo'

// Centered card with the business name, shared by the login and first-run screens.
function AuthCard({
  subtitle,
  children
}: {
  subtitle: string
  children: React.ReactNode
}): React.JSX.Element {
  const business = useAppStore((state) => state.business)
  const version = useAppStore((state) => state.version)

  return (
    <div className="flex h-full flex-col items-center justify-center bg-brand p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-2xl">
        <BusinessLogo variant="card" />
        <h1 className="mt-2 text-center text-3xl font-bold text-brand">{business?.name}</h1>
        <p className="mt-1 mb-8 text-center text-slate-500">{subtitle}</p>
        {children}
      </div>
      <p className="mt-6 text-sm text-white/70">Versión {version}</p>
    </div>
  )
}

export default AuthCard
