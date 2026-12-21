import { NavLink, Outlet } from 'react-router'
import {
  ClipboardList,
  Armchair,
  Boxes,
  ChartColumn,
  House,
  LogOut,
  Package,
  Receipt,
  Settings,
  Wallet,
  type LucideIcon
} from 'lucide-react'
import type { Permission } from '@shared/permissions'
import { useAppStore } from '@renderer/app/app.store'
import TopBar from './TopBar'
import BusinessLogo from './BusinessLogo'

// Each entry appears only for roles with its permission (none = everyone).
// Hiding it is convenience; the main process rejects the actions anyway.
const menu: { to: string; label: string; icon: LucideIcon; permission?: Permission }[] = [
  { to: '/home', label: 'Inicio', icon: House },
  { to: '/tables', label: 'Mesas', icon: Armchair, permission: 'order.create' },
  { to: '/sales', label: 'Ventas', icon: Receipt, permission: 'order.charge' },
  { to: '/cash', label: 'Caja', icon: Wallet, permission: 'cash.open' },
  { to: '/products', label: 'Productos', icon: Package, permission: 'products.manage' },
  { to: '/inventory', label: 'Inventario', icon: Boxes, permission: 'inventory.manage' },
  { to: '/reports', label: 'Reportes', icon: ChartColumn, permission: 'reports.view' },
  { to: '/settings', label: 'Configuración', icon: Settings, permission: 'settings.manage' }
]

function AppLayout(): React.JSX.Element {
  const business = useAppStore((state) => state.business)
  const version = useAppStore((state) => state.version)
  const session = useAppStore((state) => state.session)
  const logout = useAppStore((state) => state.logout)

  // Without tables (a bar) the same screen lists the open bills: "Cuentas".
  const useTables = business?.useTables ?? true
  const visibleMenu = menu
    .filter((item) => !item.permission || session?.permissions.includes(item.permission))
    .map((item) =>
      item.to === '/tables' && !useTables
        ? { ...item, label: 'Cuentas', icon: ClipboardList }
        : item
    )

  return (
    <div className="flex h-full">
      <aside className="flex w-60 shrink-0 flex-col bg-brand text-white">
        <div className="flex flex-col items-center px-5 pt-6 pb-8 text-center">
          <BusinessLogo variant="sidebar" />
          <div className="mt-2 text-2xl leading-tight font-bold">{business?.name}</div>
        </div>

        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3">
          {visibleMenu.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-4 py-3 text-lg font-medium transition-colors ${
                  isActive ? 'bg-accent text-brand-dark' : 'text-white/85 hover:bg-white/10'
                }`
              }
            >
              <Icon className="h-5 w-5 shrink-0" aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-3 border-t border-white/15 px-5 py-4">
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold">{session?.name}</div>
            <div className="text-sm text-white/70">{session?.roleName}</div>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
            className="rounded-lg p-2 text-white/80 hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="px-5 pb-3 text-xs text-white/50">Versión {version}</div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="flex-1 overflow-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

export default AppLayout
