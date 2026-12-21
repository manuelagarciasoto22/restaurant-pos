import { app, shell, BrowserWindow, dialog } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import {
  countAppliedMigrations,
  countKnownMigrations,
  openDatabase,
  runMigrations,
  type AppDatabase
} from './database/client'
import { seedDatabase } from './database/seed'
import { registerSettingsIpc } from './ipc/settings.ipc'
import { registerCategoriesIpc } from './ipc/categories.ipc'
import { registerProductsIpc } from './ipc/products.ipc'
import { registerTablesIpc } from './ipc/tables.ipc'
import { registerAuthIpc } from './ipc/auth.ipc'
import { registerUsersIpc } from './ipc/users.ipc'
import { registerCashIpc } from './ipc/cash.ipc'
import { registerOrdersIpc } from './ipc/orders.ipc'
import { registerBillingIpc } from './ipc/billing.ipc'
import { registerPrintingIpc } from './ipc/printing.ipc'
import { registerBackupIpc } from './ipc/backup.ipc'
import { registerReportsIpc } from './ipc/reports.ipc'
import { registerInventoryIpc } from './ipc/inventory.ipc'
import { registerModifiersIpc } from './ipc/modifiers.ipc'
import { registerVoidIpc } from './ipc/void.ipc'
import { backupBeforeUpdate, runAutoBackupIfDue } from './services/backup.service'
import { handle } from './ipc/handle'

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    // A POS takes the whole screen of the restaurant's computer.
    mainWindow.maximize()
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// Same data folder in development and in the installed app, whatever the window
// title is: %APPDATA%/restaurant-pos. scripts/reset-password.mjs relies on it.
// POS_DATA_DIR points it elsewhere, to try the installed app without touching real data.
app.setPath('userData', process.env.POS_DATA_DIR ?? join(app.getPath('appData'), 'restaurant-pos'))

// Two copies of the POS writing to the same database must never run at once
// (e.g. someone double-clicks the icon twice). The second copy just focuses the first.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const mainWindow = BrowserWindow.getAllWindows()[0]
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })

  app.whenReady().then(startApp)
}

function startApp(): void {
  // Must match appId in electron-builder.yml (taskbar grouping, notifications).
  electronApp.setAppUserModelId('com.restaurantpos.app')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // A POS that runs without its database would take orders that are never saved,
  // so if the database cannot be opened or migrated the app refuses to start.
  let db: AppDatabase
  try {
    db = openDatabase()
    // A database that already has data and is about to get new migrations (a new
    // version of the app) is copied first, so an update can never lose the data.
    const applied = countAppliedMigrations(db)
    if (applied > 0 && applied < countKnownMigrations()) backupBeforeUpdate(db)
    runMigrations(db)
    seedDatabase(db)
  } catch (error) {
    dialog.showErrorBox(
      'Error al iniciar la base de datos',
      error instanceof Error ? error.message : String(error)
    )
    app.quit()
    return
  }

  // IPC handlers
  handle('app:get-version', 'public', () => app.getVersion())
  registerAuthIpc(db)
  registerUsersIpc(db)
  registerSettingsIpc(db)
  registerCategoriesIpc(db)
  registerProductsIpc(db)
  registerTablesIpc(db)
  registerCashIpc(db)
  registerOrdersIpc(db)
  registerBillingIpc(db)
  registerPrintingIpc(db)
  registerBackupIpc(db)
  registerReportsIpc(db)
  registerInventoryIpc(db)
  registerModifiersIpc(db)
  registerVoidIpc(db)

  // One automatic copy per day: checked now and then every hour while open.
  runAutoBackupIfDue(db)
  setInterval(() => runAutoBackupIfDue(db), 60 * 60 * 1000)

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
}

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
