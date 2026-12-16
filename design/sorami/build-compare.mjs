// Run with node design/sorami/build-compare.mjs after editing a standalone concept.
import {readFileSync, writeFileSync} from 'node:fs'

const concepts = [
  ['Bloom', '02-bloom.html'],
  ['Relay', '03-relay.html'],
  ['Kumo', '04-kumo.html'],
  ['After Hours', '05-afterhours.html'],
  ['Folio', '06-folio.html']
]
const fontRules = []
const templates = []
const initializers = []
for (const [name, file] of concepts) {
  const source = readFileSync(new URL(file, import.meta.url), 'utf8')
  const [, css] = source.match(/<style>([\s\S]*?)<\/style>/)
  const [, body, script] = source.match(/<body>([\s\S]*?)<script>([\s\S]*?)<\/script>/)
  const credits = [...source.matchAll(/<!--[\s\S]*?-->/g)].filter(([c]) => !body.includes(c)).map(([c]) => c)
  // Install font faces once at document scope. Each concept uses unique family names.
  const scoped = css.replace(/@font-face\s*\{[^}]*\}/g, font => {
    fontRules.push(font)
    return ''
  }).replaceAll(':root', ':host')
  templates.push(`<template data-name="${name}">
${credits.join('\n')}
<style>
${scoped}
.site { max-block-size:var(--preview-limit,825px) }
</style>
${body}
</template>`)

  // Keep selectors, focus and keyboard events inside this design. The real page
  // owns visibility, while hiding a concept should stop only its own audio.
  const code = script
    .replaceAll("document.addEventListener('visibilitychange'", "window.document.addEventListener('visibilitychange'")
    .replaceAll('document.hidden', 'window.document.hidden')
    .replaceAll("window.addEventListener('pagehide'", "document.addEventListener('pagehide'")
  initializers.push(`function initialize(document) {
${code}
}`)
}

const tabs = concepts.map(([name], i) =>
  `<button data-id="${i}" aria-controls="design-${i}" aria-pressed="false"><span>${'ABCDE'[i]}</span>${name}</button>`)
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sorami 空見 · Compare five designs</title>
<style>
${fontRules.join('\n')}
*{box-sizing:border-box}
body{margin:0}
#compare{container-type:inline-size;max-width:1660px;margin-inline:auto;color:var(--foreground,CanvasText);font-family:var(--font-sans,system-ui);--edge:var(--border,color-mix(in srgb,currentColor 20%,transparent));--ring-color:var(--ring,Highlight)}
menu{list-style:none;display:flex;align-items:stretch;justify-content:space-between;margin:0 0 10px;padding:0;gap:12px;min-height:48px;border-bottom:1px solid var(--edge)}
button{appearance:none;background:none;border:none;color:inherit;padding:0 2px;display:flex;align-items:center;justify-content:center;gap:.55em;cursor:pointer;font:inherit;font-weight:500;line-height:1.3;font-size:clamp(13px,1.35cqw,17px);position:relative;white-space:nowrap;touch-action:manipulation}
button[aria-pressed=true]{font-weight:720}
button[aria-pressed=true]::after{content:"";position:absolute;inset:auto 0 -1px;height:2px;background:currentColor}
button[aria-pressed=false]{opacity:.75}
button:hover,button:focus-visible{opacity:1}
button span{font-variant-numeric:tabular-nums;font-size:.8em;letter-spacing:.02em;font-weight:500;line-height:1;opacity:.7}
button:focus-visible{outline:2px solid var(--ring-color);outline-offset:-2px}
#device{gap:.4em;margin-left:auto;min-width:44px}
#device svg{width:1.35em;height:1.35em}
#device span{font:inherit;opacity:1}
#window{margin-inline:auto}
#window.phone{max-width:390px}
[hidden]{display:none!important}
#compare menu{padding-right:32px}
@container(max-width:690px){button span,#device span{display:none}button{font-size:13px}menu{gap:1em}}
@container(max-width:500px){#device{display:none}menu{gap:.3em}button{font-size:clamp(11px,3.35cqw,15px);padding:0 1px}}
@container(max-width:360px){menu{gap:2px}button{font-size:clamp(10px,3.28cqw,12px);padding:0}}
</style>
</head>
<body>
<div id="compare">
<menu aria-label="Sorami design options">
${tabs.join('\n')}
<button id="device" aria-label="Toggle phone width" aria-pressed="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="5.5" y="1.7" width="13" height="20.6" rx="2"/><path d="M10 19h4"/></svg><span>Phone</span></button>
</menu>
<div id="window">
${concepts.map(([name],i) => `<section id="design-${i}" aria-label="${name} concept" hidden></section>`).join('\n')}
</div>
</div>
${templates.join('\n')}
<script>
(() => {
  const init = [
${initializers.join(',\n')}
  ]
  const root = document.getElementById('compare')
  const panel = document.getElementById('window')
  const phone = document.getElementById('device')
  const buttons = [...root.querySelectorAll('[data-id]')]
  const designs = [...panel.children]
  const templates = document.querySelectorAll('template[data-name]')
  let current

  function hideCurrent() {
    current?.shadowRoot.dispatchEvent(new Event('pagehide'))
  }
  function select(index) {
    const next = designs[index]
    if (current === next) return
    const view = current?.shadowRoot.querySelector('nav [aria-current]')?.dataset.view ?? 'home'
    hideCurrent()
    buttons.forEach((button, i) => {
      button.setAttribute('aria-pressed', String(index === i))
      designs[i].hidden = i !== index
    })
    current = next
    if (!next.shadowRoot) {
      const scope = next.attachShadow({mode:'open'})
      scope.append(templates[index].content.cloneNode(true))
      init[index](scope)
    }
    const nav = next.shadowRoot.querySelector('nav [data-view="' + view + '"]')
    if (nav && !nav.hasAttribute('aria-current')) {
      nav.click()
      buttons[index].focus({preventScroll:true})
    }
  }
  buttons.forEach((button,i) => button.addEventListener('click', () => select(i)))
  phone.addEventListener('click', () => {
    phone.setAttribute('aria-pressed', String(panel.classList.toggle('phone')))
  })
  if (self === top) {
    const resize = () => panel.style.setProperty('--preview-limit', Math.max(180, innerHeight-panel.getBoundingClientRect().top) + 'px')
    resize()
    window.addEventListener('resize', resize)
  }
  window.addEventListener('pagehide', hideCurrent)
  select(0)
})()
</script>
</body>
</html>
`
writeFileSync(new URL('index.html', import.meta.url), html)
