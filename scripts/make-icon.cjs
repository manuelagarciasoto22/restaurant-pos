// Renders the app icon from the SVG below into the PNG files the build uses.
// Run it with Electron (it needs a browser to draw the SVG):
//
//   npx electron scripts/make-icon.cjs
//
// electron-builder turns build/icon.png into the Windows .ico when packaging.

/* eslint-disable @typescript-eslint/no-require-imports -- plain CommonJS script */
const { app, BrowserWindow } = require('electron')
const { writeFileSync } = require('fs')
const { join } = require('path')

const SIZE = 512

// Brand green (styles.css --color-brand: #104c3b), a plate with a fork and a knife.
const svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect x="16" y="16" width="480" height="480" rx="108" fill="#104c3b"/>
  <circle cx="256" cy="268" r="128" fill="none" stroke="#ffffff" stroke-width="22"/>
  <circle cx="256" cy="268" r="84" fill="none" stroke="#ffffff" stroke-opacity="0.45" stroke-width="10"/>
  <g fill="#ffffff">
    <rect x="86" y="96" width="14" height="96" rx="7"/>
    <rect x="110" y="96" width="14" height="96" rx="7"/>
    <rect x="134" y="96" width="14" height="96" rx="7"/>
    <path d="M86 180 h62 v22 a31 31 0 0 1 -31 31 a31 31 0 0 1 -31 -31 z"/>
    <rect x="106" y="220" width="22" height="200" rx="11"/>
    <path d="M390 96 c34 18 44 74 30 134 l-10 0 l0 190 a11 11 0 0 1 -22 0 z"/>
  </g>
</svg>`

app.whenReady().then(async () => {
  const window = new BrowserWindow({
    show: false,
    width: SIZE,
    height: SIZE,
    frame: false,
    transparent: true,
    useContentSize: true,
    webPreferences: { offscreen: true }
  })
  const html = `<html><body style="margin:0;background:transparent">${svg}</body></html>`
  await window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
  await new Promise((resolve) => setTimeout(resolve, 300))

  const image = (await window.webContents.capturePage()).resize({ width: SIZE, height: SIZE })
  const png = image.toPNG()
  const root = join(__dirname, '..')
  writeFileSync(join(root, 'build', 'icon.png'), png)
  writeFileSync(join(root, 'resources', 'icon.png'), png)
  console.log(`Icon written: build/icon.png and resources/icon.png (${SIZE}x${SIZE})`)
  app.quit()
})
