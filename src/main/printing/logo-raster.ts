import { nativeImage } from 'electron'
import { dotsFor, type RasterImage } from './escpos'
import { logoSize, toRaster } from './raster'

// The saved logo (a PNG or JPEG data URL) as a 1-bit image for the printer.
// Returns null if it cannot be read: the receipt prints without the logo.
export function logoForPrinter(dataUrl: string, paperWidthMm: number): RasterImage | null {
  const image = nativeImage.createFromDataURL(dataUrl)
  if (image.isEmpty()) return null
  const original = image.getSize()
  const size = logoSize(original.width, original.height, dotsFor(paperWidthMm))
  const resized = image.resize({ width: size.width, height: size.height, quality: 'best' })
  const actual = resized.getSize()
  // toBitmap() is BGRA on Windows and Linux, RGBA on macOS.
  return toRaster(
    new Uint8Array(resized.toBitmap()),
    actual.width,
    actual.height,
    process.platform === 'darwin' ? 'rgba' : 'bgra'
  )
}
