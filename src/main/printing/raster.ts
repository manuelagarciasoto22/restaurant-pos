import type { RasterImage } from './escpos'

// Turns a color image into the 1-bit picture a thermal printer prints: each pixel
// becomes a black dot or nothing. Floyd-Steinberg dithering keeps grays and
// gradients of a logo recognizable. Transparent pixels count as white paper.
// `pixels` is 4 bytes per pixel; `order` says where red, green and blue are
// (Electron's nativeImage gives BGRA on Windows).
export function toRaster(
  pixels: Uint8Array,
  width: number,
  height: number,
  order: 'rgba' | 'bgra' = 'rgba'
): RasterImage {
  const r = order === 'rgba' ? 0 : 2
  const b = order === 'rgba' ? 2 : 0
  // Gray level of each pixel over white paper, 0 = black, 255 = white.
  const gray = new Float32Array(width * height)
  for (let i = 0; i < width * height; i++) {
    const p = i * 4
    const luminance = 0.299 * pixels[p + r] + 0.587 * pixels[p + 1] + 0.114 * pixels[p + b]
    const alpha = pixels[p + 3] / 255
    gray[i] = 255 - alpha * (255 - luminance)
  }

  const widthDots = Math.ceil(width / 8) * 8
  const bytesPerRow = widthDots / 8
  const data = new Uint8Array(bytesPerRow * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const black = gray[i] < 128
      if (black) data[y * bytesPerRow + (x >> 3)] |= 0x80 >> (x & 7)
      const error = gray[i] - (black ? 0 : 255)
      if (x + 1 < width) gray[i + 1] += (error * 7) / 16
      if (y + 1 < height) {
        if (x > 0) gray[i + width - 1] += (error * 3) / 16
        gray[i + width] += (error * 5) / 16
        if (x + 1 < width) gray[i + width + 1] += error / 16
      }
    }
  }
  return { widthDots, height, data }
}

// Size of the logo on paper: at most 60 % of the printable width and 25 mm high
// (18 mm on 58 mm paper), keeping its proportions.
export function logoSize(
  imageWidth: number,
  imageHeight: number,
  printableDots: number
): { width: number; height: number } {
  const maxWidth = Math.floor(printableDots * 0.6)
  const maxHeight = printableDots >= 576 ? 200 : 144
  const scale = Math.min(maxWidth / imageWidth, maxHeight / imageHeight)
  return {
    width: Math.max(8, Math.round(imageWidth * scale)),
    height: Math.max(1, Math.round(imageHeight * scale))
  }
}
