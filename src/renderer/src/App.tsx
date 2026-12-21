import { useEffect } from 'react'
import { RouterProvider } from 'react-router'
import { useAppStore } from './app/app.store'
import { router } from './app/router'
import LoginPage from './modules/auth/pages/LoginPage'
import SetupAdminPage from './modules/auth/pages/SetupAdminPage'

function App(): React.JSX.Element {
  const status = useAppStore((state) => state.status)
  const error = useAppStore((state) => state.error)
  const needsSetup = useAppStore((state) => state.needsSetup)
  const session = useAppStore((state) => state.session)
  const load = useAppStore((state) => state.load)

  useEffect(() => {
    load()
  }, [load])

  if (status === 'error') {
    return (
      <div className="flex h-full items-center justify-center text-xl text-red-700">
        Error: {error}
      </div>
    )
  }

  if (status !== 'ready') {
    return (
      <div className="flex h-full items-center justify-center text-xl text-slate-500">
        Cargando…
      </div>
    )
  }

  if (needsSetup) return <SetupAdminPage />
  if (!session) return <LoginPage />
  return <RouterProvider router={router} />
}

export default App
