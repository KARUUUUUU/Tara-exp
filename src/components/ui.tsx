import { useEffect, useRef, useState, useSyncExternalStore, type InputHTMLAttributes, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { Icon } from './Icon'
import { useStore } from '../store'
import { useTheme } from '../theme'
import type { User } from '../data'

// ---- page transitions ----
const TABS = ['/', '/explore', '/messages', '/profile']
const AUTH = ['/login', '/register']
let lastPath: string | null = null

type Transition = 'page-forward' | 'page-back' | 'page-up' | 'page-fade' | ''

/** Picks how a screen enters: tab ↔ tab fades, drilling in slides from the right,
 *  going back slides from the left, the Host form rises like a modal. */
function pickTransition(from: string | null, to: string, pop: boolean, desktop: boolean): Transition {
  if (from === null || from === to) return ''
  // On a wide screen sliding whole pages feels wrong; cross-fade instead (and keep the Messages split view still).
  if (desktop) return from.startsWith('/messages') && to.startsWith('/messages') ? '' : 'page-fade'
  if (AUTH.includes(to) || AUTH.includes(from)) return 'page-fade'
  if (TABS.includes(to) && TABS.includes(from)) return 'page-fade'
  if (to === '/host') return pop ? 'page-back' : 'page-up'
  return pop ? 'page-back' : 'page-forward'
}

// ---- desktop breakpoint (matches Tailwind's `lg`) ----
const DESKTOP_QUERY = '(min-width: 1024px)'
const subscribeDesktop = (cb: () => void) => { const m = matchMedia(DESKTOP_QUERY); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) }
// eslint-disable-next-line react-refresh/only-export-components
export function useDesktop() {
  return useSyncExternalStore(subscribeDesktop, () => matchMedia(DESKTOP_QUERY).matches)
}

/** App shell. Phones: full screen. Tablets: a 390px "device". Desktop (≥1024px): full-width site with a top nav.
 *  `zoom` scales the mobile-sized content up on desktop (see .desk-zoom); pages with their own desktop sizing turn it off. */
export function Screen({ children, nav = false, footer, className = '', zoom = true }: { children: ReactNode; nav?: boolean; footer?: ReactNode; className?: string; zoom?: boolean }) {
  const { pathname } = useLocation()
  const { me } = useStore()
  const desktop = useDesktop()
  const pop = useNavigationType() === 'POP'
  const [transition] = useState(() => pickTransition(lastPath, pathname, pop, desktop))
  useEffect(() => { lastPath = pathname }, [pathname])

  if (desktop) return (
    <div className="relative h-dvh flex flex-col bg-paper">
      {me && <TopNav />}
      <div className={`flex-1 min-h-0 flex flex-col ${transition}`}>
        <main className={`flex-1 min-h-0 overflow-y-auto ${className}`}>{zoom ? <div className="desk-zoom">{children}</div> : children}</main>
        {footer && <div className="desk-zoom">{footer}</div>}
      </div>
    </div>
  )

  return (
    <div className="min-h-full flex items-stretch sm:items-center justify-center sm:py-6">
      <div className="relative flex flex-col w-full sm:w-[390px] h-dvh sm:h-[min(844px,calc(100dvh-48px))] bg-paper sm:rounded-[36px] sm:shadow-2xl overflow-hidden sm:ring-8 sm:ring-black">
        <div className={`flex-1 min-h-0 flex flex-col ${transition}`}>
          <main className={`flex-1 min-h-0 overflow-y-auto no-scrollbar ${className}`}>{children}</main>
          {footer}
        </div>
        {nav && <BottomNav />}
      </div>
    </div>
  )
}

const profileLabel = (requests: number) => (requests ? `Profile, ${requests} travel buddy request${requests > 1 ? 's' : ''}` : 'Profile')

/** Count of pending travel buddy requests, pinned to the profile avatar in the nav. */
function RequestBadge({ count }: { count: number }) {
  if (!count) return null
  return (
    <span aria-hidden className="absolute -top-1 -right-1 grid place-items-center min-w-4 h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-bold leading-none ring-2 ring-paper animate-pop">
      {count > 9 ? '9+' : count}
    </span>
  )
}

/** Desktop header: replaces the bottom tab bar on wide screens. */
function TopNav() {
  const { me, incomingBuddyRequests } = useStore()
  const requests = incomingBuddyRequests.length
  const link = ({ isActive }: { isActive: boolean }) =>
    `press-none relative flex items-center gap-2 h-16 text-[15px] font-medium after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:rounded-full after:bg-brand after:transition-transform after:duration-300 ${isActive ? 'text-ink after:scale-x-100' : 'text-muted hover:text-ink after:scale-x-0'}`
  return (
    <header className="h-16 shrink-0 z-30 bg-paper border-b border-line">
      <div className="h-full px-[calc(32px*var(--z))] flex items-center gap-12">
        <Link to="/" aria-label="Tara! home" className="press-none shrink-0 transition-transform duration-300 hover:-rotate-3">
          <img src="/img/brand/logo.png" alt="Tara!" className="h-9 [filter:drop-shadow(2px_2px_0_#000)]" />
        </Link>
        <nav className="flex items-center gap-9" aria-label="Main">
          <NavLink to="/" end className={link}><img src="/img/icons/nav-events.png" alt="" className="w-5" />Events</NavLink>
          <NavLink to="/explore" className={link}><img src="/img/icons/nav-explore.png" alt="" className="h-6" />Explore</NavLink>
          <NavLink to="/messages" className={link}><img src="/img/icons/nav-messages.png" alt="" className="w-5" />Messages</NavLink>
        </nav>
        <div className="ml-auto flex items-center gap-5">
          <ThemeToggle className="size-10" />
          <NavLink to="/host" className="group flex items-center gap-2 h-10 pl-2 pr-5 rounded-full bg-brand text-white text-[14px] font-bold shadow-pill hover:brightness-105">
            <span className="grid place-items-center size-7 rounded-full bg-paper text-brand font-black text-[17px] transition-transform duration-300 group-hover:rotate-12">!</span>
            Host an event
          </NavLink>
          <NavLink to="/profile" aria-label={profileLabel(requests)} className="press-deep relative">
            {({ isActive }) => <>
              <img src={me?.avatar ?? '/img/avatars/me.jpg'} alt="" className={`size-10 rounded-full object-cover border-2 transition-colors ${isActive ? 'border-ink' : 'border-brand'}`} />
              <RequestBadge count={requests} />
            </>}
          </NavLink>
        </div>
      </div>
    </header>
  )
}

export function BottomNav() {
  const { me, incomingBuddyRequests } = useStore()
  const requests = incomingBuddyRequests.length
  const { pathname } = useLocation()
  // Only celebrate the active tab when we actually switched tabs (not when coming back from a detail page).
  const [switched] = useState(() => lastPath !== null && lastPath !== pathname && TABS.includes(lastPath))
  const tab = 'press-deep flex flex-1 items-center justify-center h-full'
  const on = ({ isActive }: { isActive: boolean }) => `${tab} ${isActive ? '' : 'opacity-60 grayscale-[.4] hover:opacity-90'}`
  const icon = (active: boolean) => `transition-transform duration-200 ${active ? (switched ? 'animate-bounce-in' : '') + ' -translate-y-0.5' : ''}`
  return (
    <nav className="relative h-[62px] shrink-0 bg-cream border-t border-line flex items-center px-3" aria-label="Main">
      <NavLink to="/" end className={on} aria-label="Events">
        {({ isActive }) => <img src="/img/icons/nav-events.png" alt="" className={`w-[31px] ${icon(isActive)}`} />}
      </NavLink>
      <NavLink to="/explore" className={on} aria-label="Explore">
        {({ isActive }) => <img src="/img/icons/nav-explore.png" alt="" className={`w-[24px] ${icon(isActive)}`} />}
      </NavLink>
      <div className="flex-1 flex justify-center">
        <NavLink to="/host" aria-label="Host an event"
          className="group press-deep -mt-7 grid place-items-center size-[58px] rounded-full bg-cream border-[5px] border-brand shadow-pill hover:shadow-card">
          <span className="text-brand font-black text-[32px] leading-none transition-transform duration-300 group-hover:rotate-12 group-active:-rotate-12">!</span>
        </NavLink>
      </div>
      <NavLink to="/messages" className={on} aria-label="Messages">
        {({ isActive }) => <img src="/img/icons/nav-messages.png" alt="" className={`w-[32px] ${icon(isActive)}`} />}
      </NavLink>
      <NavLink to="/profile" className={on} aria-label={profileLabel(requests)}>
        {({ isActive }) => <span className={`relative ${icon(isActive)}`}>
          <img src={me?.avatar ?? '/img/avatars/me.jpg'} alt="" className="size-9 rounded-full border-2 border-brand object-cover" />
          <RequestBadge count={requests} />
        </span>}
      </NavLink>
    </nav>
  )
}

/** Sun / moon button that switches light and dark mode. */
export function ThemeToggle({ className = '', size = 20 }: { className?: string; size?: number }) {
  const { theme, toggle } = useTheme()
  const dark = theme === 'dark'
  return (
    <button type="button" onClick={toggle} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Light mode' : 'Dark mode'}
      className={`press-deep grid place-items-center rounded-full text-brand hover:bg-cream transition-colors ${className}`}>
      <span key={theme} className="grid animate-pop"><Icon name={dark ? 'sun' : 'moon'} size={size} /></span>
    </button>
  )
}

export function BackButton({ className = '', to }: { className?: string; to?: string }) {
  const nav = useNavigate()
  return (
    <button type="button" aria-label="Back" onClick={() => (to ? nav(to) : window.history.length > 1 ? nav(-1) : nav('/'))}
      className={`press-deep grid place-items-center size-[30px] rounded-full bg-paper/95 text-brand shadow-card hover:-translate-x-0.5 ${className}`}>
      <Icon name="back" size={20} strokeWidth={2.4} />
    </button>
  )
}

export function SearchBar({ value, onChange, summary, onFilter }: { value: string; onChange: (v: string) => void; summary: string[]; onFilter?: () => void }) {
  return (
    <div className="sticky top-0 z-20 bg-paper px-[14px] pt-3 pb-3 border-b border-line flex items-center gap-3 lg:static lg:border-0 lg:px-0">
      <label className="flex-1 flex items-center gap-3 h-[37px] px-4 rounded-full bg-cream border border-brand shadow-pill transition-[box-shadow,scale] duration-200 focus-within:shadow-card focus-within:scale-[1.015]">
        <Icon name="pointer" size={18} className="text-brand -rotate-12 shrink-0" />
        <span className="flex-1 min-w-0">
          <input value={value} onChange={(e) => onChange(e.target.value)} placeholder="Which event?"
            className="w-full bg-transparent outline-none text-[13px] font-medium placeholder:text-ink leading-tight" />
          <span className="block text-[8px] text-brand truncate">{summary.join(' • ')}</span>
        </span>
        {value && <button type="button" aria-label="Clear search" onClick={() => onChange('')} className="text-muted"><Icon name="close" size={14} /></button>}
      </label>
      {onFilter && (
        <button type="button" onClick={onFilter} aria-label="Filters"
          className="press-deep grid place-items-center size-[30px] rounded-full border-2 border-brand text-brand hover:bg-cream">
          <Icon name="filter" size={16} />
        </button>
      )}
    </div>
  )
}

/** Image carousel. `auto` advances every few seconds (the "Automatic Slider" in Figma); swipe/drag always works. */
export function Carousel({ images, auto = false, className = '', rounded = '' }: { images: string[]; auto?: boolean; className?: string; rounded?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [i, setI] = useState(0)
  useEffect(() => {
    if (!auto || images.length < 2) return
    const t = setInterval(() => {
      const el = ref.current; if (!el) return
      const next = (Math.round(el.scrollLeft / el.clientWidth) + 1) % images.length
      el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' })
    }, 3500)
    return () => clearInterval(t)
  }, [auto, images.length])
  return (
    <div className={`relative overflow-hidden ${rounded} ${className}`}>
      <div ref={ref} onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="flex h-full overflow-x-auto snap-x snap-mandatory no-scrollbar">
        {images.map((src, k) => (
          <img key={src + k} src={src} alt="" loading={k ? 'lazy' : 'eager'} draggable={false} className="h-full w-full shrink-0 snap-center object-cover" />
        ))}
      </div>
      {images.length > 1 && (
        <div className="absolute bottom-2 inset-x-0 flex justify-center gap-1.5 pointer-events-none">
          {images.map((_, k) => <span key={k} className={`h-1.5 rounded-full transition-all ${k === i ? 'w-4 bg-white' : 'w-1.5 bg-white/60'}`} />)}
        </div>
      )}
    </div>
  )
}

export function Avatar({ user, size = 29, ring = true, label = false }: { user: User; size?: number; ring?: boolean; label?: boolean }) {
  return (
    <Link to={`/users/${user.id}`} className="flex flex-col items-center gap-1 shrink-0">
      <img src={user.avatar} alt={user.name} style={{ width: size, height: size }} className={`rounded-full object-cover ${ring ? 'border border-brand' : ''}`} />
      {label && <span className="text-[8px] font-medium">{user.name.split(' ')[0]}</span>}
    </Link>
  )
}

export function HostLine({ user }: { user: User }) {
  return (
    <Link to={`/users/${user.id}`} className="flex items-center gap-3">
      <img src={user.avatar} alt="" className="size-[33px] rounded-full object-cover border border-brand" />
      <span>
        <span className="flex items-center gap-1 text-[12px]">Hosted by {user.name}{user.verified && <Icon name="verified" size={11} className="text-brand" />}</span>
        {user.tagline && <span className="block text-[11px] font-light text-brand">{user.tagline}</span>}
      </span>
    </Link>
  )
}

export function Field({ label, className = '', ...rest }: InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  return (
    <input aria-label={label ?? rest.placeholder} {...rest}
      className={`w-full h-9 px-3 rounded-[6px] border-2 border-brand bg-paper text-[12px] outline-none placeholder:text-brand/80 focus:ring-2 focus:ring-brand/30 ${className}`} />
  )
}

export function PrimaryButton({ children, className = '', ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...rest} className={`h-9 rounded-[6px] bg-brand text-white font-bold tracking-[.12em] uppercase text-[14px] hover:brightness-105 active:brightness-95 disabled:opacity-50 ${className}`}>{children}</button>
  )
}

export function Pill({ active, children, onClick }: { active?: boolean; children: ReactNode; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={`h-[23px] min-w-[52px] px-3 rounded-full border text-[9px] ${active ? "bg-brand border-brand text-white animate-bounce-in" : "border-brand text-ink hover:bg-cream"}`}>{children}</button>
  )
}

export function SectionTitle({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <h2 className={`text-[13px] font-bold ${className}`}>{children}</h2>
}

export function Toast({ message, onDone }: { message: string | null; onDone: () => void }) {
  const [leaving, setLeaving] = useState(false)
  useEffect(() => {
    if (!message) return
    setLeaving(false)
    const a = setTimeout(() => setLeaving(true), 2000)
    const b = setTimeout(onDone, 2200)
    return () => { clearTimeout(a); clearTimeout(b) }
  }, [message, onDone])
  if (!message) return null
  return (
    <div role="status" key={message}
      className={`absolute left-1/2 -translate-x-1/2 bottom-24 z-50 px-4 py-2 rounded-full bg-ink text-paper text-[12px] shadow-pill whitespace-nowrap ${leaving ? 'animate-pop-out' : 'animate-pop-in'}`}>{message}</div>
  )
}

/** Re-runs a one-shot CSS animation whenever `trigger` changes (skips the first render). */
// eslint-disable-next-line react-refresh/only-export-components
export function useBump(trigger: unknown) {
  const first = useRef(true)
  const [n, setN] = useState(0)
  useEffect(() => { if (first.current) { first.current = false; return } setN((x) => x + 1) }, [trigger])
  return n
}
