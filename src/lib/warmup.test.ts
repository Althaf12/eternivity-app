import { describe, expect, it } from 'vitest'
import { assetsFromHtml } from './warmup'

const html = `<!doctype html><html><head>
<link rel="icon" href="/favicon.svg" />
<script type="module" crossorigin src="/assets/index-BB4MiByA.js"></script>
<link rel="modulepreload" crossorigin href="/assets/vendor-x1.js">
<link rel="stylesheet" crossorigin href="/assets/index-6apQWsuH.css">
<link rel="stylesheet" href="https://fonts.example.com/f.css">
<script src="https://evil.com/x.js"></script>
<script src="http://cricket.eternivity.com/plain.js"></script>
<script>inline()</script>
</head></html>`

describe('assetsFromHtml', () => {
  it('finds same-host scripts, modulepreloads and stylesheets with their crossorigin mode', () => {
    expect(assetsFromHtml(html, 'https://cricket.eternivity.com/')).toEqual([
      { url: 'https://cricket.eternivity.com/assets/index-BB4MiByA.js', as: 'script' },
      { url: 'https://cricket.eternivity.com/assets/vendor-x1.js', as: 'script' },
      { url: 'https://cricket.eternivity.com/assets/index-6apQWsuH.css', as: 'style' },
    ])
  })

  it('returns nothing for a page without assets', () => {
    expect(assetsFromHtml('<html></html>', 'https://tasks.eternivity.com/')).toEqual([])
  })
})
