// Drive headless Chrome over CDP: visit each desktop screen, run extract.js, save data.json (+ embedded images).
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const BASE = 'http://localhost:5173'
const EXTRACT = readFileSync(new URL('./extract.js', import.meta.url), 'utf8')
const W = 1440, H = 900
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new', '--remote-debugging-port=9335', `--window-size=${W},${H}`, '--hide-scrollbars', '--user-data-dir=' + fileURLToPath(new URL('./.chrome-profile', import.meta.url)), 'about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let targets
for (let i = 0; i < 120; i++) { try { targets = await (await fetch('http://127.0.0.1:9335/json')).json(); break } catch { await sleep(250) } }
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl)
await new Promise((r) => (ws.onopen = r))
let id = 0; const pending = new Map(); const errs = []
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id) }
  if (d.method === 'Runtime.exceptionThrown') errs.push(d.params.exceptionDetails.exception?.description?.split('\n')[0]) }
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || JSON.stringify(r.result.exceptionDetails)); return r.result?.result?.value }
const size = (h) => send('Emulation.setDeviceMetricsOverride', { width: W, height: h, deviceScaleFactor: 1, mobile: false })
await send('Runtime.enable'); await size(H)
const go = async (path, wait = 1600) => {
  await size(H); await send('Page.navigate', { url: BASE + path })
  // wait for the app to render (cold dev-server loads can take a few seconds), then let animations settle
  for (let i = 0; i < 60 && !(await ev(`!!document.querySelector('main') && document.readyState === 'complete'`).catch(() => false)); i++) await sleep(250)
  await sleep(wait)
}
const setVal = (sel, v) => `(()=>{const el=document.querySelector(${JSON.stringify(sel)});const p=Object.getPrototypeOf(el);Object.getOwnPropertyDescriptor(p,'value').set.call(el,${JSON.stringify(v)});el.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`
const click = (text, scope = 'button') => `(()=>{const b=[...document.querySelectorAll(${JSON.stringify(scope)})].find(b=>b.textContent.trim()===${JSON.stringify(text)});b.click();return 1})()`

const screens = []
async function shot(name, { full = false } = {}) {
  await ev(`document.querySelectorAll('.snap-x').forEach(e=>e.scrollTo({left:0,behavior:'instant'})); document.activeElement?.blur?.(); 1`)
  if (full) {
    const h = await ev(`(()=>{const m=document.querySelector('main');const r=m.getBoundingClientRect();return Math.ceil(r.top+m.scrollHeight+(innerHeight-r.bottom))})()`)
    if (h > H) { await size(h); await sleep(800) }
  }
  await ev(`(()=>{const s=document.createElement('style');s.id='freeze';s.textContent='*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}';document.head.appendChild(s);return 1})()`)
  await sleep(150)
  const tree = await ev(EXTRACT)
  screens.push({ name, ...tree })
  console.log(name, `${tree.w}x${tree.h}`)
}

await go('/login'); await ev('localStorage.clear(); 1'); await go('/login')
await shot('Login')
await go('/register')
await shot('Register')
await ev(`(()=>{${['First Name|Juan', 'Last Name|Dela Cruz', 'Phone Number|9171234567', 'Email Address|juan@example.com', 'Password|tara123'].map((p) => { const [k, v] = p.split('|'); return setVal(`[placeholder="${k}"]`, v) }).join(';')};return 1})()`)
await ev(`document.querySelector('form button[type=submit]').click(); 1`); await sleep(1600)
await shot('Events', { full: true })
await ev(click('4')); await ev(setVal('[placeholder="Where to?"]', 'Boracay')); await sleep(600)
await shot('Events - Filtered', { full: true })
await go('/events/boracay-trip')
await ev(click('Join')); await sleep(600)
await shot('Event Page', { full: true })
await go('/places/hotel-malay')
await shot('Place Page - Hotel in Malay', { full: true })
await go('/explore', 2000)
await shot('Explore - Map')
for (const [id, n] of [['hotel-malay', 'Hotel in Malay'], ['prisma', 'Prisma'], ['secret-beach', 'Secret Beach'], ['cagban-beach', 'Cagban Beach'], ['tambisaan-beach', 'Tambisaan Beach']]) {
  await go('/explore?place=' + id, 2000); await shot('Explore - ' + n)
}
await go('/host')
await shot('Hosting Page', { full: true })
await go('/messages')
await shot('Messages')
await go('/messages/james', 1200)
await ev(setVal('[aria-label=Message]', 'Hey James! Siargao next month?')); await ev(`document.querySelector('[aria-label=Send]').click(); 1`); await sleep(1600)
await shot('Chat')
await go('/profile')
await shot('Profile Page', { full: true })
await go('/users/james')
await shot('Profile Page - James', { full: true })

// embed images
const srcs = new Set(); const walk = (n) => { if (n.t === 'img') srcs.add(n.src); n.kids?.forEach(walk) }
screens.forEach((s) => s.kids.forEach(walk))
const images = {}
for (const s of srcs) {
  if (s.startsWith('data:')) { images[s] = s.split(',')[1]; continue }
  const buf = Buffer.from(await (await fetch(s)).arrayBuffer()); images[s] = buf.toString('base64')
}
const json = JSON.stringify({ screens, images })
// The plugin's status window carries the data and hands it to code.js. "<\/" keeps the JSON from closing the <script>.
const shell = JSON.parse(readFileSync(new URL('./ui-shell.json', import.meta.url), 'utf8'))
// Figma's sandbox rejects source that looks like `import(`, `import //` or an HTML comment, so escape those too.
const safe = json.split('</').join('<\\/').split('import').join('imp\\u006frt').split('<!--').join('\\u003c!--').split('-->').join('--\\u003e')
writeFileSync(new URL('../ui.html', import.meta.url), shell.head + safe + shell.tail)
console.log('wrote figma-plugin/ui.html')
console.log('images', srcs.size, 'errors', errs.length ? errs : 'none')
ws.close(); chrome.kill(); process.exit(0)
