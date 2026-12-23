// Renders the source images @capacitor/assets turns into Android launcher icons and splash screens.
// Run: node scripts/make-icon-sources.mjs && npx capacitor-assets generate --android
import sharp from 'sharp'

const NIGHT = '#0b1020'
const BRASS = '#d4a55a'
// The portal's infinity mark, drawn in a 32x32 box.
const MARK = 'M16 16c-2.6-3.9-5-5.8-7.6-5.8a5.8 5.8 0 0 0 0 11.6c2.6 0 5-1.9 7.6-5.8Zm0 0c2.6 3.9 5 5.8 7.6 5.8a5.8 5.8 0 0 0 0-11.6c-2.6 0-5 1.9-7.6 5.8Z'

const mark = (size, scale, bg) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">
${bg ? `<rect width="32" height="32" fill="${bg}"/>` : ''}
<g transform="translate(16 16) scale(${scale}) translate(-16 -16)">
<path d="${MARK}" fill="none" stroke="${BRASS}" stroke-width="2.4" stroke-linejoin="round"/></g></svg>`

const out = async (svg, file) => {
  await sharp(Buffer.from(svg)).png().toFile(`assets/${file}`)
  console.log('wrote', file)
}

await out(mark(1024, 0.78, NIGHT), 'icon-only.png')
// Adaptive icon: the launcher crops to the middle ~66%, so keep the mark small.
await out(mark(1024, 0.62, null), 'icon-foreground.png')
await out(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" fill="${NIGHT}"/></svg>`, 'icon-background.png')
await out(mark(2732, 0.22, NIGHT), 'splash.png')
await out(mark(2732, 0.22, NIGHT), 'splash-dark.png')
