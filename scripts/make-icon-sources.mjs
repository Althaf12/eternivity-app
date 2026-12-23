// Renders the source images @capacitor/assets turns into Android launcher icons and splash screens.
// Run: node scripts/make-icon-sources.mjs && npx capacitor-assets generate --android
import sharp from 'sharp'

const NIGHT = '#0b1020'
const NIGHT_TOP = '#24315e'
const SYMBOL = 'assets/symbol.png'

const tile = (size) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
<defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="${NIGHT_TOP}"/><stop offset="1" stop-color="${NIGHT}"/></linearGradient></defs>
<rect width="${size}" height="${size}" fill="url(#g)"/></svg>`)
const plain = (size, background) => ({ create: { width: size, height: size, channels: 4, background } })
const symbol = (size) => sharp(SYMBOL).resize(Math.round(size)).toBuffer()

const out = async (base, symbolSize, file) => {
  const layers = symbolSize ? [{ input: await symbol(symbolSize) }] : []
  await sharp(base).composite(layers).png().toFile(`assets/${file}`)
  console.log('wrote', file)
}

await out(tile(1024), 1024 * 0.66, 'icon-only.png')
// Adaptive icon: launchers crop to a circle or squircle, so keep the logo clear of the edge.
await out(plain(1024, '#0000'), 1024 * 0.6, 'icon-foreground.png')
await out(tile(1024), 0, 'icon-background.png')
await out(plain(2732, NIGHT), 2732 * 0.16, 'splash.png')
await out(plain(2732, NIGHT), 2732 * 0.16, 'splash-dark.png')
