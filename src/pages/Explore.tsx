import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Carousel, Screen, SearchBar, useDesktop } from '../components/ui'
import { Icon } from '../components/Icon'
import { MAP, peso, places, type Place } from '../data'

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function Explore() {
  const [params, setParams] = useSearchParams()
  const selected = places.find((p) => p.id === params.get('place')) ?? null
  const [q, setQ] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 360, h: 533 })
  const [pos, setPos] = useState({ x: -MAP.startX, y: -MAP.startY })
  const drag = useRef<{ x: number; y: number; px: number; py: number; moved: boolean } | null>(null)
  const [dragging, setDragging] = useState(false)
  const [closing, setClosing] = useState(false)
  const desktop = useDesktop()

  useLayoutEffect(() => {
    const el = box.current; if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Clamp to the map edges; if the viewport is bigger than the map (large monitors), centre it instead.
  const axis = (v: number, view: number, map: number) => (view >= map ? (view - map) / 2 : clamp(v, view - map, 0))
  const bound = (x: number, y: number) => ({ x: axis(x, size.w, MAP.width), y: axis(y, size.h, MAP.height) })
  const focus = (p: Place) => setPos(bound(size.w / 2 - p.pin.x, size.h / (desktop ? 2.4 : 3) - p.pin.y))
  const select = (p: Place | null) => { setParams(p ? { place: p.id } : {}, { replace: true }); if (p) { setClosing(false); focus(p) } }

  useEffect(() => { if (selected) focus(selected); else setPos((p) => bound(p.x, p.y)) }, [size.w, size.h]) // eslint-disable-line react-hooks/exhaustive-deps

  const matches = q ? places.filter((p) => `${p.name} ${p.address}`.toLowerCase().includes(q.toLowerCase())) : []

  const map = (
      <div ref={box} className="relative flex-1 overflow-hidden touch-none cursor-grab active:cursor-grabbing bg-[#eef0f3]"
        onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, px: pos.x, py: pos.y, moved: false }; setDragging(true); (e.target as Element).setPointerCapture?.(e.pointerId) }}
        onPointerMove={(e) => {
          const d = drag.current; if (!d) return
          const dx = e.clientX - d.x, dy = e.clientY - d.y
          if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true
          setPos(bound(d.px + dx, d.py + dy))
        }}
        onPointerUp={() => { setDragging(false); setTimeout(() => (drag.current = null)) }}>
        <div className={`absolute top-0 left-0 will-change-transform ${dragging ? '' : 'transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)]'}`}
          style={{ width: MAP.width, height: MAP.height, transform: `translate(${pos.x}px, ${pos.y}px)` }}>
          <img src={MAP.src} alt="Map of Boracay" draggable={false} className="absolute inset-0 w-full h-full select-none" />
          {places.map((p, i) => (
            <button key={p.id} aria-label={p.name} onPointerUp={() => { if (!drag.current?.moved) select(p) }}
              className="press-none absolute -translate-x-1/2 -translate-y-full group" style={{ left: p.pin.x, top: p.pin.y + 12 }}>
              <span className="block animate-pin-drop" style={{ animationDelay: `${120 + i * 90}ms` }}>
              <span key={String(selected?.id === p.id)} className={`block origin-bottom transition-[scale] duration-300 ease-[cubic-bezier(.34,1.56,.64,1)] ${selected?.id === p.id ? 'scale-125 animate-bounce-in' : 'group-hover:scale-110 group-active:scale-95'}`}>
                <svg width="34" height="42" viewBox="0 0 34 42" aria-hidden="true">
                  <path d="M17 1C8.2 1 1 8 1 16.6 1 28 17 41 17 41s16-13 16-24.4C33 8 25.8 1 17 1z" fill="#EBB923" stroke="#fff" strokeWidth="2" />
                  <circle cx="17" cy="16" r="6" fill="#fff" />
                </svg>
              </span>
              </span>
              <span className="absolute left-1/2 -translate-x-1/2 top-full mt-0.5 whitespace-nowrap text-[9px] lg:text-[11px] font-bold text-ink [text-shadow:0_0_3px_#fff,0_0_3px_#fff]">{p.name}</span>
            </button>
          ))}
        </div>

        {!selected && (
          <p className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-white/90 shadow-card text-[10px] text-muted pointer-events-none desk-zoom">Drag the map &middot; {desktop ? 'click' : 'tap'} a pin</p>
        )}

        {selected && <PlaceCard key={selected.id} p={selected} closing={closing} onClose={() => setClosing(true)} onClosed={() => { setClosing(false); select(null) }} />}
      </div>
  )

  if (desktop) {
    const listed = q ? matches : places
    return (
      <Screen zoom={false} className="flex overflow-hidden">
        <aside className="w-[380px] xl:w-[420px] shrink-0 flex flex-col border-r border-line">
          <div className="desk-zoom px-4 pt-4 pb-2">
            <h1 className="text-[18px] font-bold">Explore Boracay</h1>
            <p className="text-[11px] text-muted mb-1">{listed.length} place{listed.length === 1 ? '' : 's'} to stay and host from</p>
            <SearchBar value={q} onChange={setQ} summary={['Anywhere', 'Any week', 'Any Host']} />
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto">
            <ul className="desk-zoom px-3 pb-4 space-y-1">
              {listed.map((p, i) => {
                const on = selected?.id === p.id
                return (
                  <li key={p.id} className="animate-rise" style={{ animationDelay: `${i * 50}ms` }}>
                    <button onClick={() => select(p)} aria-pressed={on}
                      className={`press-none w-full flex gap-3 p-2 rounded-[10px] text-left border transition-colors ${on ? 'border-brand bg-cream' : 'border-transparent hover:bg-surface'}`}>
                      <img src={p.images[0]} alt="" className="size-[70px] shrink-0 rounded-[8px] object-cover" />
                      <span className="min-w-0 py-0.5">
                        <span className="block text-[12px] font-medium text-brand">{p.name}</span>
                        <span className="block text-[10px] truncate">{p.address}</span>
                        <span className="mt-1 flex items-center gap-1 text-[10px] text-muted"><Icon name="star" size={11} className="text-brand" />{p.rating.toFixed(1)} &middot; {peso(p.priceMin)} &ndash; {p.priceMax.toLocaleString('en-PH')}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
              {listed.length === 0 && <li className="py-10 text-center text-[11px] text-muted">No places match &ldquo;{q}&rdquo;</li>}
            </ul>
          </div>
        </aside>
        <div className="flex-1 min-w-0 flex">{map}</div>
      </Screen>
    )
  }

  return (
    <Screen nav className="flex flex-col overflow-hidden">
      <div className="relative">
        <SearchBar value={q} onChange={setQ} summary={['Anywhere', 'Any week', 'Any Host']} />
        {matches.length > 0 && (
          <ul className="absolute z-30 left-[14px] right-[14px] top-[58px] bg-white rounded-[10px] shadow-card overflow-hidden animate-fade-in">
            {matches.map((p) => (
              <li key={p.id}>
                <button onClick={() => { select(p); setQ('') }} className="w-full text-left px-4 py-2.5 border-b border-line last:border-0 hover:bg-cream">
                  <span className="block text-[12px] font-medium">{p.name}</span><span className="text-[10px] text-muted">{p.address}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {map}
    </Screen>
  )
}

function PlaceCard({ p, closing, onClose, onClosed }: { p: Place; closing: boolean; onClose: () => void; onClosed: () => void }) {
  const level = p.priceMax > 2500 ? 3 : p.priceMax > 1400 ? 2 : 1
  return (
    <div onPointerDown={(e) => e.stopPropagation()} onAnimationEnd={(e) => { if (closing && e.target === e.currentTarget) onClosed() }}
      className={`desk-zoom absolute left-[14px] right-[13px] bottom-[17px] lg:right-auto lg:w-[300px] bg-white rounded-[10px] shadow-card overflow-hidden transition-[scale] has-[a:active]:scale-[.98] ${closing ? 'animate-pop-out' : 'animate-pop-in'}`}>
      <div className="relative">
        <Carousel images={p.images} auto className="h-[160px]" />
        <div className="absolute top-2 right-2 flex items-center gap-1">
          <span className="h-5 px-2 rounded-full bg-white text-brand text-[10px] font-roboto font-medium grid place-items-center" title="Price level">{'₱'.repeat(level)}</span>
          <button onClick={onClose} aria-label="Close" className="press-deep grid place-items-center size-5 rounded-full bg-white text-ink hover:rotate-90 transition-transform duration-200"><Icon name="close" size={12} strokeWidth={2.6} /></button>
        </div>
      </div>
      <Link to={`/places/${p.id}`} className="press-none block px-[10px] py-2">
        <div className="flex items-center justify-between">
          <h3 className="text-brand text-[12px] font-medium">{p.name}</h3>
          <span className="flex items-center gap-1 text-[12px]"><Icon name="star" size={14} className="text-brand" />{p.rating.toFixed(1)}</span>
        </div>
        <p className="text-[11px] font-medium">{p.address}</p>
        <p className="text-[10px]">{peso(p.priceMin)} &mdash; {p.priceMax.toLocaleString('en-PH')} <span className="text-brand">&bull;</span> {p.hours}</p>
      </Link>
    </div>
  )
}
