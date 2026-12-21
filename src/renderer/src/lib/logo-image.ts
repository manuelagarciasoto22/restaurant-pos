// Turns the image the user picks into a small data URL that fits in the database:
// at most 512 px on its longest side, PNG to keep transparent backgrounds. If the
// PNG is still too big (a large photo), it falls back to WebP.
const MAX_SIDE = 512
const MAX_LENGTH = 900_000

export async function prepareLogo(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Escoge un archivo de imagen')

  // Read as a data URL: the app's security policy only allows images from the app
  // itself or data URLs, not blob: links.
  const image = await loadImage(await readAsDataUrl(file))
  const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No se pudo procesar la imagen')
  context.drawImage(image, 0, 0, canvas.width, canvas.height)

  const png = canvas.toDataURL('image/png')
  if (png.length <= MAX_LENGTH) return png
  const webp = canvas.toDataURL('image/webp', 0.85)
  if (webp.length <= MAX_LENGTH) return webp
  throw new Error('La imagen es muy grande. Prueba con una más sencilla.')
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('No se pudo leer el archivo'))
    reader.readAsDataURL(file)
  })
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('No se pudo abrir esa imagen'))
    image.src = url
  })
}
