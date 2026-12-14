import { useSyncExternalStore } from 'react'

// Light / dark mode. The class on <html> is the source of truth: index.html sets it
// before the first paint, and everything else (CSS tokens, maps) follows it.
// Until someone picks a mode, it follows the device's setting.

export type Theme = 'light' | 'dark'

const KEY = 'tara-theme'
const root = document.documentElement
const system = matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()

const saved = (): Theme | null => {
  try { const t = localStorage.getItem(KEY); return t === 'dark' || t === 'light' ? t : null } catch { return null }
}

function apply(t: Theme) {
  root.classList.toggle('dark', t === 'dark')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#171612' : '#EBB923')
  listeners.forEach((l) => l())
}

export const getTheme = (): Theme => (root.classList.contains('dark') ? 'dark' : 'light')

export function setTheme(t: Theme) {
  try { localStorage.setItem(KEY, t) } catch { /* private mode: still switch for this visit */ }
  apply(t)
}

// follow the device while the user hasn't chosen
system.addEventListener('change', (e) => { if (!saved()) apply(e.matches ? 'dark' : 'light') })
apply(getTheme()) // sync theme-color with what index.html picked

export function subscribeTheme(cb: () => void) {
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribeTheme, getTheme)
  return { theme, toggle: () => setTheme(theme === 'dark' ? 'light' : 'dark') }
}
