import { NavLink, Outlet } from 'react-router'

const tabs = [
  { to: 'business', label: 'Negocio' },
  { to: 'tables', label: 'Mesas' },
  { to: 'users', label: 'Usuarios' },
  { to: 'printing', label: 'Impresión' },
  { to: 'backup', label: 'Respaldo' }
]

function SettingsPage(): React.JSX.Element {
  return (
    <div>
      <h1 className="mb-6 text-3xl font-bold text-brand">Configuración</h1>

      <nav className="mb-6 flex gap-2 border-b border-slate-200">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) =>
              `-mb-px border-b-2 px-4 py-2.5 text-lg font-medium ${
                isActive
                  ? 'border-brand text-brand'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>

      <Outlet />
    </div>
  )
}

export default SettingsPage
