import { BrowserWindow } from 'electron'
import { AppError } from '../errors'

// Printing goes through the Windows printer driver: it works with thermal printers
// that ship a driver, regular printers and "Microsoft Print to PDF" for testing.
// The page is rendered in an invisible window that never loads remote content.
function createHiddenWindow(): BrowserWindow {
  return new BrowserWindow({
    show: false,
    webPreferences: { javascript: true, sandbox: true, contextIsolation: true }
  })
}

export async function listPrinters(): Promise<string[]> {
  const window = createHiddenWindow()
  try {
    const printers = await window.webContents.getPrintersAsync()
    return printers.map((printer) => printer.name)
  } finally {
    window.destroy()
  }
}

const MICRONS_PER_PX = 264.583 // at 96 dpi

export async function printHtml(
  html: string,
  printerName: string,
  paperWidthMm: number
): Promise<void> {
  const window = createHiddenWindow()
  try {
    await window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)

    // A receipt is as long as its content. It is measured once the logo and the
    // fonts are ready (measured too early, the page came out shorter than the
    // receipt and the printer cut off the totals). The feed before the cut is part
    // of the receipt itself (see renderReceiptHtml), not blank page: drivers drop it.
    const heightPx: number = await window.webContents.executeJavaScript(`
      Promise.all([
        document.fonts.ready,
        ...Array.from(document.images).map((image) => image.decode().catch(() => undefined))
      ]).then(() => Math.ceil(document.documentElement.getBoundingClientRect().height))
    `)
    const pageSize = {
      width: paperWidthMm * 1000,
      height: Math.max(Math.ceil(heightPx * MICRONS_PER_PX) + 2_000, 50_000)
    }

    await new Promise<void>((resolve, reject) => {
      window.webContents.print(
        {
          silent: true,
          deviceName: printerName,
          printBackground: false,
          margins: { marginType: 'none' },
          pageSize
        },
        (success, failureReason) => {
          if (success) resolve()
          else reject(new AppError(`No se pudo imprimir: ${failureReason || 'error de impresora'}`))
        }
      )
    })
  } finally {
    window.destroy()
  }
}
