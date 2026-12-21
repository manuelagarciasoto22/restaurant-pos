import { createHashRouter, Navigate } from 'react-router'
import AppLayout from '@renderer/components/layout/AppLayout'
import TablesPage from '@renderer/modules/tables/pages/TablesPage'
import HomePage from '@renderer/modules/home/pages/HomePage'
import ProductsPage from '@renderer/modules/products/pages/ProductsPage'
import CategoriesPage from '@renderer/modules/products/pages/CategoriesPage'
import ProductListPage from '@renderer/modules/products/pages/ProductListPage'
import ModifiersPage from '@renderer/modules/products/pages/ModifiersPage'
import CashPage from '@renderer/modules/cash/pages/CashPage'
import OrderPage from '@renderer/modules/orders/pages/OrderPage'
import SalesPage from '@renderer/modules/sales/pages/SalesPage'
import ReportsPage from '@renderer/modules/reports/pages/ReportsPage'
import InventoryPage from '@renderer/modules/inventory/pages/InventoryPage'
import PrintingSettingsPage from '@renderer/modules/settings/pages/PrintingSettingsPage'
import BackupSettingsPage from '@renderer/modules/settings/pages/BackupSettingsPage'
import SettingsPage from '@renderer/modules/settings/pages/SettingsPage'
import BusinessSettingsPage from '@renderer/modules/settings/pages/BusinessSettingsPage'
import TablesSettingsPage from '@renderer/modules/settings/pages/TablesSettingsPage'
import UsersSettingsPage from '@renderer/modules/settings/pages/UsersSettingsPage'

// Hash router (#/products): the installed app loads index.html from disk (file://),
// where normal paths like /products would point to files that don't exist.
export const router = createHashRouter([
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <Navigate to="/home" replace /> },
      { path: 'home', element: <HomePage /> },
      { path: 'tables', element: <TablesPage /> },
      { path: 'orders/:orderId', element: <OrderPage /> },
      {
        path: 'products',
        element: <ProductsPage />,
        children: [
          { index: true, element: <Navigate to="categories" replace /> },
          { path: 'categories', element: <CategoriesPage /> },
          { path: 'items', element: <ProductListPage /> },
          { path: 'options', element: <ModifiersPage /> }
        ]
      },
      { path: 'cash', element: <CashPage /> },
      { path: 'sales', element: <SalesPage /> },
      { path: 'reports', element: <ReportsPage /> },
      { path: 'inventory', element: <InventoryPage /> },
      {
        path: 'settings',
        element: <SettingsPage />,
        children: [
          { index: true, element: <Navigate to="business" replace /> },
          { path: 'business', element: <BusinessSettingsPage /> },
          { path: 'tables', element: <TablesSettingsPage /> },
          { path: 'users', element: <UsersSettingsPage /> },
          { path: 'printing', element: <PrintingSettingsPage /> },
          { path: 'backup', element: <BackupSettingsPage /> }
        ]
      }
    ]
  }
])
