// Tara: Desktop version builder
// 1. Renames "Prototype" -> "Mobile version" and "Page 2" -> "Desktop version".
// 2. Rebuilds the desktop screens (captured from the running app) as editable layers on "Desktop version".
// Safe to re-run: it replaces the frames it created last time and leaves everything else alone.

const log = (...a) => console.log('[Tara]', ...a)
log('plugin started, loading screen data…')
figma.showUI(__html__, { width: 340, height: 150, title: 'Tara: Desktop version import' })
const status = (text, state) => figma.ui.postMessage({ type: 'status', text, state })

const ROWS = [
  ['Login', 'Register'],
  ['Events', 'Events - Filtered', 'Event Page', 'Place Page - Hotel in Malay'],
  ['Explore - Map', 'Explore - Hotel in Malay', 'Explore - Prisma', 'Explore - Secret Beach', 'Explore - Cagban Beach', 'Explore - Tambisaan Beach'],
  ['Hosting Page', 'Messages', 'Chat', 'Profile Page', 'Profile Page - James'],
]
const GAP_X = 160, GAP_Y = 240

const solid = (c) => ({ type: 'SOLID', color: { r: c.r, g: c.g, b: c.b }, opacity: c.a })
const GRAD = {
  right: [[1, 0, 0], [0, 1, 0]],
  left: [[-1, 0, 1], [0, 1, 0]],
  bottom: [[0, 1, 0], [-1, 0, 1]],
  top: [[0, -1, 1], [1, 0, 0]],
}

// ---- fonts ----
const WEIGHT = { 100: 'Thin', 200: 'Light', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'Medium', 700: 'Bold', 800: 'Bold', 900: 'Bold' }
const styleFor = (family, weight, italic) => {
  const w = Math.min(900, Math.max(100, Math.round(weight / 100) * 100))
  let name = WEIGHT[w]
  if (family === 'Inter' && w === 600) name = 'Semi Bold'
  if ((family === 'Roboto' || family === 'Inter') && w >= 800) name = 'Black'
  if (!italic) return name
  return name === 'Regular' ? 'Italic' : name + ' Italic'
}
const fontKey = (f) => `${f.family}|${f.weight}|${f.italic ? 1 : 0}`
const resolved = {}
async function tryLoad(fontName) { try { await figma.loadFontAsync(fontName); return true } catch (e) { return false } }
async function loadFont(f) {
  const key = fontKey(f)
  if (resolved[key]) return resolved[key]
  const families = [f.family, 'Helvetica Neue', 'Roboto', 'Inter'].filter((v, i, a) => a.indexOf(v) === i)
  const candidates = []
  for (const fam of families) {
    candidates.push({ family: fam, style: styleFor(fam, f.weight, f.italic) })
    if (f.italic) candidates.push({ family: fam, style: styleFor(fam, f.weight, false) })
  }
  candidates.push({ family: 'Inter', style: 'Regular' })
  for (const c of candidates) if (await tryLoad(c)) return (resolved[key] = c)
  throw new Error('No usable font found')
}

// ---- builders ----
let images = {}
const hashes = {}
const imageHash = (src) => {
  if (!images[src]) return null
  if (!hashes[src]) hashes[src] = figma.createImage(figma.base64Decode(images[src])).hash
  return hashes[src]
}

function applyBox(node, n) {
  if (n.radius) [node.topLeftRadius, node.topRightRadius, node.bottomRightRadius, node.bottomLeftRadius] = n.radius
  if (n.border) {
    node.strokes = [solid(n.border.color)]
    node.strokeAlign = 'INSIDE'
    const [t, r, b, l] = n.border.w
    if (t === r && r === b && b === l) node.strokeWeight = t
    else { node.strokeTopWeight = t; node.strokeRightWeight = r; node.strokeBottomWeight = b; node.strokeLeftWeight = l }
  }
  if (n.shadow && n.shadow.length) {
    node.effects = n.shadow.map((s) => ({ type: s.inset ? 'INNER_SHADOW' : 'DROP_SHADOW', color: s.color, offset: { x: s.x, y: s.y }, radius: s.blur, spread: s.spread, visible: true, blendMode: 'NORMAL' }))
  }
  if (n.op != null && n.op < 1) node.opacity = n.op
}

const size = (v) => Math.max(0.01, v)

// ---- prototype links ----
let hotspots = [], currentScreen = ''
const PLACES = { 'hotel-malay': 'Hotel in Malay', prisma: 'Prisma', 'secret-beach': 'Secret Beach', 'cagban-beach': 'Cagban Beach', 'tambisaan-beach': 'Tambisaan Beach' }
function screenFor(link) {
  if (link.place) return 'Explore - ' + link.place
  const p = link.go || ''
  if (p === '/login') return 'Login'
  if (p === '/register') return 'Register'
  if (p === '/') return 'Events'
  if (p === '/?filtered') return 'Events - Filtered'
  if (p.indexOf('/events/') === 0) return 'Event Page'
  if (p.indexOf('/places/') === 0) return 'Place Page - Hotel in Malay'
  if (p === '/explore') return 'Explore - Map'
  if (p.indexOf('/explore?place=') === 0) return PLACES[p.split('=')[1]] ? 'Explore - ' + PLACES[p.split('=')[1]] : 'Explore - Map'
  if (p.indexOf('/host') === 0) return 'Hosting Page'
  if (p === '/messages') return 'Messages'
  if (p.indexOf('/messages/') === 0) return 'Chat'
  if (p === '/profile') return 'Profile Page'
  if (p === '/users/james') return 'Profile Page - James'
  return null
}
async function wirePrototype(frames, page) {
  const SMART = { type: 'DISSOLVE', easing: { type: 'EASE_OUT' }, duration: 0.25 }
  let wired = 0
  for (const h of hotspots) {
    let action
    if (h.link.back) action = { type: 'BACK' }
    else {
      const dest = frames.get(screenFor(h.link))
      if (!dest || dest.name === h.screen) continue
      action = { type: 'NODE', destinationId: dest.id, navigation: 'NAVIGATE', transition: SMART, preserveScrollPosition: false }
    }
    const reactions = [{ trigger: { type: 'ON_CLICK' }, actions: [action] }]
    if (h.node.setReactionsAsync) await h.node.setReactionsAsync(reactions)
    else h.node.reactions = reactions
    h.node.name = (h.link.back ? '← Back' : '→ ' + screenFor(h.link)) + ' (' + h.node.name + ')'
    wired++
  }
  const start = frames.get('Login')
  if (start) page.flowStartingPoints = [{ nodeId: start.id, name: 'Tara Desktop' }]
  return wired
}

function make(n, parent, ox, oy) {
  if (n.t === 'box') {
    const f = figma.createFrame()
    f.name = n.name || 'box'
    f.resize(size(n.w), size(n.h))
    const fills = []
    if (n.bg) fills.push(solid(n.bg))
    if (n.grad) fills.push({ type: 'GRADIENT_LINEAR', gradientTransform: GRAD[n.grad.dir] || GRAD.bottom, gradientStops: n.grad.stops.map((s) => ({ position: Math.min(1, Math.max(0, s.position)), color: s.color })) })
    f.fills = fills
    f.clipsContent = !!n.clip
    applyBox(f, n)
    parent.appendChild(f)
    f.x = n.x - ox; f.y = n.y - oy
    if (n.link) hotspots.push({ node: f, link: n.link, screen: currentScreen })
    for (const k of n.kids) make(k, f, n.x, n.y)
    return
  }
  if (n.t === 'img') {
    const hash = imageHash(n.src); if (!hash) return
    const r = figma.createRectangle()
    r.name = n.name || 'image'
    r.resize(size(n.w), size(n.h))
    r.fills = [{ type: 'IMAGE', imageHash: hash, scaleMode: n.fit === 'contain' ? 'FIT' : 'FILL' }]
    applyBox(r, n)
    parent.appendChild(r)
    r.x = n.x - ox; r.y = n.y - oy
    return
  }
  if (n.t === 'svg') {
    let v
    try { v = figma.createNodeFromSvg(n.svg) } catch (e) { return }
    v.name = 'icon'
    if (n.op != null && n.op < 1) v.opacity = n.op
    parent.appendChild(v)
    v.x = n.x - ox; v.y = n.y - oy
    return
  }
  if (n.t === 'text') {
    const f = n.font
    const t = figma.createText()
    t.fontName = resolved[fontKey(f)]
    t.characters = n.text
    t.fontSize = Math.max(1, f.size)
    t.fills = [solid(f.color)]
    if (f.ls) t.letterSpacing = { unit: 'PIXELS', value: f.ls }
    parent.appendChild(t)
    const align = f.align === 'center' ? 'CENTER' : f.align === 'right' ? 'RIGHT' : 'LEFT'
    if (n.multi) {
      if (f.lh) t.lineHeight = { unit: 'PIXELS', value: f.lh }
      t.textAlignHorizontal = align
      t.resize(size(n.w + 3), size(n.h))
      t.textAutoResize = 'HEIGHT'
      t.x = n.x - ox - (align === 'CENTER' ? 1.5 : align === 'RIGHT' ? 3 : 0)
      t.y = n.y - oy
    } else {
      t.textAutoResize = 'WIDTH_AND_HEIGHT'
      t.textAlignHorizontal = align
      const cy = n.y + n.h / 2
      const x = align === 'CENTER' ? n.x + n.w / 2 - t.width / 2 : align === 'RIGHT' ? n.x + n.w - t.width : n.x
      t.x = x - ox
      t.y = cy - t.height / 2 - oy
    }
  }
}

async function build(data) {
  images = data.images
  const pages = figma.root.children
  const mobile = pages.find((p) => p.name === 'Prototype') || pages.find((p) => p.name === 'Mobile version')
  if (mobile) mobile.name = 'Mobile version'
  let desk = pages.find((p) => p.name === 'Page 2') || pages.find((p) => p.name === 'Desktop version')
  if (!desk) desk = figma.createPage()
  desk.name = 'Desktop version'
  await desk.loadAsync()
  await figma.setCurrentPageAsync(desk)
  for (const old of desk.children.slice()) if (old.getPluginData('tara-desktop') === '1') old.remove()

  // preload every font the screens use
  const fonts = new Map()
  const collect = (n) => { if (n.t === 'text') fonts.set(fontKey(n.font), n.font); if (n.kids) n.kids.forEach(collect) }
  data.screens.forEach((s) => s.kids.forEach(collect))
  status('Loading fonts…')
  for (const f of fonts.values()) await loadFont(f)
  log('fonts:', Object.values(resolved).map((f) => f.family + ' ' + f.style).join(', '))

  const byName = new Map(data.screens.map((s) => [s.name, s]))
  const placed = []
  hotspots = []
  let y = 0
  const rows = ROWS.map((r) => r.filter((n) => byName.has(n)))
  const leftovers = data.screens.filter((s) => !ROWS.some((r) => r.includes(s.name))).map((s) => s.name)
  if (leftovers.length) rows.push(leftovers)
  let done = 0
  for (const row of rows) {
    let x = 0, rowH = 0
    for (const name of row) {
      const s = byName.get(name)
      const frame = figma.createFrame()
      frame.name = name
      frame.resize(s.w, s.h)
      frame.fills = [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }]
      frame.clipsContent = true
      frame.x = x; frame.y = y
      frame.setPluginData('tara-desktop', '1')
      desk.appendChild(frame)
      currentScreen = name
      for (const k of s.kids) make(k, frame, 0, 0)
      placed.push(frame)
      x += s.w + GAP_X; rowH = Math.max(rowH, s.h)
      done++
      log(`built ${done}/${data.screens.length}: ${name}`)
      status(`Building ${done}/${data.screens.length}: ${name}`)
      await new Promise((r) => setTimeout(r, 0)) // let the window repaint
    }
    y += rowH + GAP_Y
  }
  status('Adding prototype links…')
  const wired = await wirePrototype(new Map(placed.map((f) => [f.name, f])), desk)
  log('prototype links:', wired)
  log('done')
  figma.viewport.scrollAndZoomIntoView(placed)
  const fallback = [...new Set(Object.values(resolved).map((f) => f.family))].filter((f) => f !== 'Helvetica Neue')
  status(`Done: ${placed.length} screens on "Desktop version".`, 'done')
  figma.notify(`Done: ${placed.length} desktop screens with ${wired} prototype links on "Desktop version". Press Present to try it.` + (fallback.length ? ` (Used ${fallback.join(', ')} where Helvetica Neue wasn't available.)` : ''), { timeout: 8000 })
}

figma.ui.onmessage = async (msg) => {
  if (msg.type !== 'data') return
  log(`received ${msg.data.screens.length} screens, ${Object.keys(msg.data.images).length} images`)
  try { await build(msg.data); setTimeout(() => figma.closePlugin(), 2500) }
  catch (e) {
    console.error(e)
    const m = 'Failed: ' + (e && e.message ? e.message : e)
    status(m, 'error'); figma.notify('Tara: ' + m, { error: true, timeout: 10000 })
  }
}
