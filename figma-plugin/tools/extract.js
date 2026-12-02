// Runs inside the page. Walks the rendered DOM and returns a Figma-ready layer tree (absolute px coords).
(() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1
  const cx = cv.getContext('2d', { willReadFrequently: true })
  const cache = {}
  const col = (c) => {
    if (!c || c === 'transparent' || c === 'none') return null
    if (c in cache) return cache[c]
    cx.fillStyle = '#010203'; cx.fillStyle = c
    if (cx.fillStyle === '#010203' && c !== '#010203') return (cache[c] = null)
    cx.clearRect(0, 0, 1, 1); cx.fillRect(0, 0, 1, 1)
    const d = cx.getImageData(0, 0, 1, 1).data
    return (cache[c] = d[3] === 0 ? null : { r: d[0] / 255, g: d[1] / 255, b: d[2] / 255, a: +(d[3] / 255).toFixed(3) })
  }
  const COLRE = /(rgba?\([^)]*\)|oklab\([^)]*\)|oklch\([^)]*\)|color\([^)]*\)|hsla?\([^)]*\)|#[0-9a-fA-F]{3,8}\b|transparent)/g
  const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')
  const px = (v) => parseFloat(v) || 0
  const splitTop = (s) => { const out = []; let depth = 0, cur = ''; for (const ch of s) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && !depth) { out.push(cur); cur = '' } else cur += ch } if (cur.trim()) out.push(cur); return out.map((x) => x.trim()) }

  const shadows = (s, z) => {
    if (!s || s === 'none') return []
    return splitTop(s).map((layer) => {
      const c = (layer.match(COLRE) || [])[0]; const color = col(c)
      if (!color) return null
      const nums = layer.replace(c, '').replace('inset', '').trim().split(/\s+/).map(px)
      const [x = 0, y = 0, blur = 0, spread = 0] = nums
      if (!x && !y && !blur && !spread) return null
      return { inset: layer.includes('inset'), color, x: x * z, y: y * z, blur: blur * z, spread: spread * z }
    }).filter(Boolean)
  }

  const gradient = (s) => {
    if (!s || !s.startsWith('linear-gradient')) return null
    const inner = s.slice(s.indexOf('(') + 1, s.lastIndexOf(')'))
    const parts = splitTop(inner)
    let dir = 'bottom'
    if (/^to |deg|in /.test(parts[0]) && !new RegExp(COLRE.source).test(parts[0])) { const m = parts[0].match(/to (top|bottom|left|right)/); if (m) dir = m[1]; else { const d = parts[0].match(/(-?[\d.]+)deg/); if (d) dir = { 0: 'top', 90: 'right', 180: 'bottom', 270: 'left' }[(+d[1] % 360 + 360) % 360] || 'bottom' } parts.shift() }
    const stops = parts.map((p, i, all) => {
      const c = (p.match(COLRE) || [])[0]
      const pos = p.match(/([\d.]+)%/)
      return { color: col(c) || { r: 0, g: 0, b: 0, a: 0 }, position: pos ? +pos[1] / 100 : all.length > 1 ? i / (all.length - 1) : 0 }
    })
    return stops.length >= 2 ? { dir, stops } : null
  }

  const radius = (cs, z, r) => {
    const cap = Math.min(r.width, r.height) / 2
    return ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map((k) => Math.min(cap, px(cs[`border${k}Radius`]) * z))
  }

  const box = (r) => ({ x: r.left, y: r.top, w: r.width, h: r.height })
  const inter = (a, b) => { const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y); return { x, y, w: Math.min(a.x + a.w, b.x + b.w) - x, h: Math.min(a.y + a.h, b.y + b.h) - y } }
  const visible = (b, clip) => { const i = inter(b, clip); return i.w > 0.5 && i.h > 0.5 }

  const nameOf = (el) => el.getAttribute('aria-label') || el.getAttribute('alt') || el.getAttribute('role') || (el.id ? `#${el.id}` : el.tagName.toLowerCase())

  const fontOf = (cs, z) => ({
    family: cs.fontFamily.split(',')[0].replace(/["']/g, '').trim(),
    size: +(px(cs.fontSize) * z).toFixed(2),
    weight: +cs.fontWeight || 400,
    italic: cs.fontStyle === 'italic',
    color: col(cs.color) || { r: 0, g: 0, b: 0, a: 1 },
    ls: cs.letterSpacing === 'normal' ? 0 : px(cs.letterSpacing) * z,
    lh: cs.lineHeight === 'normal' ? null : px(cs.lineHeight) * z,
    align: ['center', 'right', 'end'].includes(cs.textAlign) ? (cs.textAlign === 'end' ? 'right' : cs.textAlign) : 'left',
  })
  const transform = (t, cs) => cs.textTransform === 'uppercase' ? t.toUpperCase() : cs.textTransform === 'lowercase' ? t.toLowerCase() : t

  // `run` is a list of adjacent text nodes (React often splits "5 events" into several)
  const textNode = (run, cs, z, clip, out) => {
    const pre = /pre/.test(cs.whiteSpace)
    let t = run.map((n) => n.textContent).join('')
    t = pre ? t.replace(/[ \t]+/g, ' ').trim() : t.replace(/\s+/g, ' ').trim()
    if (!t) return
    const range = document.createRange(); range.setStart(run[0], 0); const last = run[run.length - 1]; range.setEnd(last, last.length)
    const rects = [...range.getClientRects()].filter((q) => q.width > 0 && q.height > 0)
    if (!rects.length) return
    const x1 = Math.min(...rects.map((q) => q.left)), y1 = Math.min(...rects.map((q) => q.top))
    const x2 = Math.max(...rects.map((q) => q.right)), y2 = Math.max(...rects.map((q) => q.bottom))
    const b = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 }
    if (!visible(b, clip)) return
    const lines = new Set(rects.map((q) => Math.round(q.top))).size
    out.push({ t: 'text', ...b, text: transform(t, cs), multi: lines > 1 || t.includes('\n'), font: fontOf(cs, z), op: 1 })
  }

  const svgNode = (el, r, cs) => {
    const c = el.cloneNode(true)
    c.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    c.setAttribute('width', r.width); c.setAttribute('height', r.height)
    c.removeAttribute('class'); c.removeAttribute('style')
    const color = col(cs.color); const h = color ? hex(color) : '#000000'
    let s = c.outerHTML.replace(/currentColor/g, h)
    if (!c.getAttribute('fill') && !/fill=/.test(s.slice(0, s.indexOf('>')))) s = s.replace('<svg', '<svg fill="none"')
    return { t: 'svg', ...box(r), svg: s, op: +cs.opacity }
  }

  const ellipse = (b, fill, stroke, sw) => ({ t: 'box', ...b, name: 'circle', bg: fill, radius: [b.w / 2, b.w / 2, b.w / 2, b.w / 2], border: stroke ? { color: stroke, w: [sw, sw, sw, sw] } : null, kids: [] })

  const formControl = (el, cs, z, r, out) => {
    const tag = el.tagName, type = (el.getAttribute('type') || 'text').toLowerCase()
    if (tag === 'INPUT' && type === 'radio') {
      const brand = col('#ebb923')
      out.push(ellipse(box(r), { r: 1, g: 1, b: 1, a: 1 }, el.checked ? brand : col('#767676'), 1.2 * z))
      if (el.checked) { const d = r.width * 0.55; out.push(ellipse({ x: r.left + (r.width - d) / 2, y: r.top + (r.height - d) / 2, w: d, h: d }, brand, null, 0)) }
      return true
    }
    if (tag === 'INPUT' && type === 'range') {
      const min = +el.min || 0, max = +el.max || 100, pct = (+el.value - min) / (max - min || 1)
      const s = 18 * z
      out.push({ ...ellipse({ x: r.left + pct * (r.width - s), y: r.top + (r.height - s) / 2, w: s, h: s }, { r: 1, g: 1, b: 1, a: 1 }, col('#e0e0e0'), 1), shadow: [{ color: { r: 0, g: 0, b: 0, a: 0.18 }, x: 0, y: 2 * z, blur: 6 * z, spread: 0 }], name: 'thumb' })
      return true
    }
    if (tag === 'INPUT' && ['hidden', 'file', 'checkbox'].includes(type)) return true
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
      let text = tag === 'SELECT' ? el.options[el.selectedIndex]?.text ?? '' : el.value
      let font = fontOf(cs, z)
      if (!text && el.placeholder) { text = el.placeholder; font = { ...font, color: col(getComputedStyle(el, '::placeholder').color) || font.color } }
      if (type === 'password' && el.value) text = '•'.repeat(el.value.length)
      if (!text) return true
      const padL = (px(cs.paddingLeft) + px(cs.borderLeftWidth)) * z
      const padT = (px(cs.paddingTop) + px(cs.borderTopWidth)) * z
      const lh = font.size * 1.2
      const y = tag === 'TEXTAREA' ? r.top + padT : r.top + (r.height - lh) / 2
      out.push({ t: 'text', x: r.left + padL, y, w: r.width - padL * 2, h: lh, text, multi: tag === 'TEXTAREA', font: { ...font, align: 'left' }, op: 1, input: true })
      return true
    }
    return false
  }

  const pseudo = (el, which, r, z, out) => {
    const ps = getComputedStyle(el, which)
    if (!ps || ps.content === 'none' || ps.position !== 'absolute') return
    const bg = col(ps.backgroundColor); if (!bg) return
    if (/^0(\s|$)/.test(ps.scale)) return
    const L = px(ps.left), R = px(ps.right), B = px(ps.bottom), H = px(ps.height)
    if (!H) return
    const h = H * z
    out.push({ t: 'box', name: which.replace('::', ''), x: r.left + L * z, y: r.bottom - B * z - h, w: r.width - (L + R) * z, h, bg, radius: radius(ps, z, { width: 999, height: h }), kids: [] })
  }

  // Where a click on this element goes, for prototype links. Paths are app routes; the plugin maps them to frames.
  const hot = (el) => {
    if (el.tagName === 'A' && el.getAttribute('href')) return { go: el.getAttribute('href') }
    if (el.tagName !== 'BUTTON') return null
    const label = el.getAttribute('aria-label') || '', text = el.textContent.trim(), path = location.pathname
    if (label === 'Back') return { back: true }
    if (label === 'Log out') return { go: '/login' }
    if (el.type === 'submit' && /^(login|sign up)$/i.test(text)) return { go: '/' }
    if (path === '/explore') {
      if (label === 'Close') return { go: '/explore' }
      const listName = el.querySelector('span > span')?.textContent
      if (el.closest('aside') && listName) return { place: listName }
      if (label && !['Clear search', 'Filters'].includes(label)) return { place: label }
    }
    if (path === '/' && el.closest('aside') && text === '4') return { go: '/?filtered' }
    if (path === '/' && text === 'Clear all') return { go: '/' }
    if (path.startsWith('/places/') && text === 'Host') return { go: '/host' }
    return null
  }

  const visit = (el, out, clip) => {
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return
    if (el.tagName === 'DATALIST' || el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.tagName === 'TEMPLATE') return
    const r = el.getBoundingClientRect(); const z = el.currentCSSZoom || 1
    const b = box(r)
    const contents = cs.display === 'contents'
    if (!contents && (r.width === 0 || r.height === 0) && cs.overflow !== 'visible') return
    if (!contents && r.width > 0 && r.height > 0 && !visible(b, clip) && cs.position !== 'fixed') {
      // elements outside the clip can still have visible descendants only if they don't clip; skip clipping ones
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') return
    }
    if (el instanceof SVGSVGElement) { if (visible(b, clip)) out.push(svgNode(el, r, cs)); return }
    if (el.tagName === 'IMG') {
      if (r.width && r.height && visible(b, clip)) out.push({ t: 'img', ...b, name: el.alt || 'image', src: el.currentSrc || el.src, fit: cs.objectFit, radius: radius(cs, z, r), op: +cs.opacity, border: borderOf(cs, z) })
      return
    }

    const bg = col(cs.backgroundColor)
    const grad = gradient(cs.backgroundImage)
    const border = borderOf(cs, z)
    const shadow = shadows(cs.boxShadow, z)
    const clips = !contents && (cs.overflowX !== 'visible' || cs.overflowY !== 'visible')
    const op = +cs.opacity
    let target = out, nextClip = clip
    const link = contents || !r.width || !r.height || !visible(b, clip) ? null : hot(el)
    if (!contents && (bg || grad || border || shadow.length || clips || op < 1 || link)) {
      const node = { t: 'box', ...b, name: nameOf(el), bg, grad, radius: radius(cs, z, r), border, shadow, clip: clips, op, kids: [] }
      if (link) node.link = link
      out.push(node); target = node.kids
      if (clips) nextClip = inter(clip, b)
    }
    if (formControl(el, cs, z, r, target)) return
    pseudo(el, '::before', r, z, target)
    let run = []
    const flush = () => { if (run.length) textNode(run, cs, z, nextClip, target); run = [] }
    for (const ch of el.childNodes) {
      if (ch.nodeType === 3) run.push(ch)
      else if (ch.nodeType === 1) { flush(); visit(ch, target, nextClip) }
    }
    flush()
    pseudo(el, '::after', r, z, target)
  }

  function borderOf(cs, z) {
    const sides = ['Top', 'Right', 'Bottom', 'Left']
    const w = sides.map((s) => (cs[`border${s}Style`] === 'none' ? 0 : px(cs[`border${s}Width`]) * z))
    if (!w.some((v) => v > 0)) return null
    const c = sides.map((s, i) => (w[i] ? col(cs[`border${s}Color`]) : null)).find(Boolean)
    if (!c) return null
    return { color: c, w }
  }

  const W = window.innerWidth, H = Math.max(document.documentElement.scrollHeight, window.innerHeight)
  const root = document.getElementById('root')
  const kids = []
  visit(root, kids, { x: 0, y: 0, w: W, h: H })
  return { w: W, h: window.innerHeight, kids }
})()
