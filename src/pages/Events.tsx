import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Carousel, Pill, Screen, SearchBar, useBump, useDesktop } from '../components/ui'
import { Calendar, type Range } from '../components/Calendar'
import { Icon } from '../components/Icon'
import { useStore } from '../store'
import { dateRange, peso, postedAgo, type TaraEvent } from '../data'

export type Filters = { min: number; max: number; group: number | null; where: string; dates: Range }
const PRICE_CAP = 10000
const DEFAULT: Filters = { min: 0, max: PRICE_CAP, group: null, where: '', dates: { start: null, end: null } }

function matches(e: TaraEvent, q: string, f: Filters, hostName: string) {
  const text = `${e.title} ${e.location} ${e.region} ${hostName}`.toLowerCase()
  if (q && !q.toLowerCase().split(/\s+/).every((w) => text.includes(w))) return false
  if (f.where && !`${e.location} ${e.region}`.toLowerCase().includes(f.where.toLowerCase())) return false
  if (e.price < f.min) return false
  if (f.max < PRICE_CAP && e.price > f.max) return false
  if (f.group && e.maxGroup !== null && e.maxGroup < f.group) return false
  const { start, end } = f.dates
  if (start && e.end < start) return false
  if ((end ?? start) && e.start > (end ?? start)!) return false
  return true
}

export function Events() {
  const { events, getUser } = useStore()
  const [q, setQ] = useState('')
  const [filters, setFilters] = useState<Filters>(DEFAULT)
  const [open, setOpen] = useState(false)
  const desktop = useDesktop()

  const filter = (f: Filters) => events.filter((e) => matches(e, q, f, getUser(e.hostId)?.name ?? ''))
  const list = useMemo(() => filter(filters), [events, q, filters]) // eslint-disable-line react-hooks/exhaustive-deps

  const summary = [
    filters.where || 'Anywhere',
    filters.dates.start ? dateRange(filters.dates.start, filters.dates.end ?? filters.dates.start) : 'Any week',
    'Any Host',
  ]

  // Re-keyed when the result set changes so cards re-animate in (not on every slider tick).
  const resultsKey = list.map((e) => e.id).join() || 'none'
  const empty = list.length === 0 && (
    <div className="py-16 text-center animate-fade-in lg:col-span-full">
      <p className="text-[13px] font-medium">No events match</p>
      <button onClick={() => { setQ(''); setFilters(DEFAULT) }} className="mt-2 text-[12px] text-brand underline">Clear search and filters</button>
    </div>
  )

  if (desktop) return (
    <Screen>
      <div className="px-8 pt-6 pb-12">
        <div className="flex items-end justify-between gap-8 mb-5">
          <div>
            <h1 className="text-[22px] font-bold">Find your next trip</h1>
            <p className="text-[12px] text-muted">Join a group or host your own. {list.length} event{list.length === 1 ? '' : 's'} open.</p>
          </div>
          <div className="w-[380px]"><SearchBar value={q} onChange={setQ} summary={summary} /></div>
        </div>
        <div className="flex gap-7 items-start">
          <aside aria-label="Filters" className="w-[240px] shrink-0 rounded-[10px] border border-line p-4 animate-fade-in">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[14px] font-medium">Filters</h2>
              <button onClick={() => setFilters(DEFAULT)} className="text-[11px] text-brand hover:underline">Clear all</button>
            </div>
            <FilterFields f={filters} setF={setFilters} />
          </aside>
          <div key={resultsKey} className="flex-1 min-w-0 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-x-6 gap-y-8">
            {list.map((e, i) => <EventCard key={e.id} event={e} index={i} />)}
            {empty}
          </div>
        </div>
      </div>
    </Screen>
  )

  return (
    <Screen nav>
      <SearchBar value={q} onChange={setQ} summary={summary} onFilter={() => setOpen(true)} />
      <div key={resultsKey} className="px-[26px] pt-5 pb-6 space-y-6">
        {list.map((e, i) => <EventCard key={e.id} event={e} index={i} />)}
        {empty}
      </div>
      {open && <FilterSheet initial={filters} count={(f) => filter(f).length} onClose={() => setOpen(false)} onApply={(f) => { setFilters(f); setOpen(false) }} />}
    </Screen>
  )
}

function EventCard({ event: e, index }: { event: TaraEvent; index: number }) {
  const { getUser } = useStore()
  const nav = useNavigate()
  const host = getUser(e.hostId)
  return (
    <article className="animate-rise transition-[scale] duration-150 has-[a:active]:scale-[.98]" style={{ animationDelay: `${Math.min(index, 4) * 70}ms` }}>
      <div className="relative group">
        <Link to={`/events/${e.id}`} aria-label={e.title} className="press-none block">
          <Carousel images={e.images} auto className="h-[220px] lg:h-[190px] shadow-card transition-shadow duration-200 group-hover:shadow-pill" rounded="rounded-[8px]" />
        </Link>
        <div className="absolute inset-x-0 top-0 px-3 pt-2.5 pb-6 flex items-center justify-between rounded-t-[8px] bg-gradient-to-b from-black/35 to-transparent pointer-events-none">
          {host && (
            <button type="button" onClick={() => nav(`/users/${host.id}`)} className="pointer-events-auto flex items-center gap-1.5 text-white text-[9px] font-medium">
              <img src={host.avatar} alt="" className="size-6 rounded-full border border-brand object-cover" />
              {host.name}{host.verified && <Icon name="verified" size={10} className="text-brand" />}
            </button>
          )}
          <span className="text-white/90 text-[7px] italic">{postedAgo(e.postedDaysAgo)}</span>
        </div>
      </div>
      <Link to={`/events/${e.id}`} className="press-none block pt-2 px-1">
        <div className="flex items-center justify-between">
          <h3 className="text-brand font-medium uppercase text-[12px]">{e.title}</h3>
          <span className="flex items-center gap-1 text-[12px] font-bold"><Icon name="eye" size={14} className="text-brand" />{e.views}</span>
        </div>
        <p className="text-[11px]">{e.location}</p>
        <p className="text-[11px]">{dateRange(e.start, e.end)} <span className="text-muted">&middot; {peso(e.price)}</span></p>
      </Link>
    </article>
  )
}

function PriceBox({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <label className="flex-1 border border-ink rounded-[4px] px-1.5 py-1">
      <span className="block text-[6.5px] text-muted">{label}</span>
      <span className="flex items-center gap-1 text-[10px]">{'₱'}
        <input inputMode="numeric" value={value === null ? '' : value.toLocaleString('en-PH')} placeholder="No max"
          onChange={(e) => { const d = e.target.value.replace(/\D/g, ''); onChange(d ? Math.min(+d, PRICE_CAP) : null) }}
          className="w-full outline-none" />
      </span>
    </label>
  )
}

/** The filter controls; used in the mobile sheet and the desktop sidebar (where they apply live). */
function FilterFields({ f, setF }: { f: Filters; setF: (f: Filters) => void }) {
  const pct = (v: number) => (v / PRICE_CAP) * 100
  const range = 'absolute inset-0 w-full appearance-none bg-transparent pointer-events-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:size-[18px] [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-line [&::-webkit-slider-thumb]:shadow-pill [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:size-[18px] [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:border-line'
  return (
    <div className="space-y-5">
      <section>
        <h3 className="text-[14px] font-medium">Price Range</h3>
        <p className="text-[8px]">Taxes and Fees are not yet included.</p>
        <div className="mt-4 flex items-center gap-2 text-[7px]">
          <span>{peso(0)}</span>
          <div className="relative flex-1 h-[18px]">
            <div className="absolute top-1/2 -translate-y-1/2 inset-x-0 h-[3px] bg-cream rounded" />
            <div className="absolute top-1/2 -translate-y-1/2 h-[3px] bg-brand rounded" style={{ left: `${pct(f.min)}%`, right: `${100 - pct(f.max)}%` }} />
            <input type="range" aria-label="Minimum price" min={0} max={PRICE_CAP} step={100} value={f.min} onChange={(e) => setF({ ...f, min: Math.min(+e.target.value, f.max - 100) })} className={range} />
            <input type="range" aria-label="Maximum price" min={0} max={PRICE_CAP} step={100} value={f.max} onChange={(e) => setF({ ...f, max: Math.max(+e.target.value, f.min + 100) })} className={range} />
          </div>
          <span>{peso(PRICE_CAP)}+</span>
        </div>
        <div className="mt-4 flex items-center justify-between gap-4 px-6 lg:px-0 lg:gap-2">
          <PriceBox label="Minimum" value={f.min} onChange={(v) => setF({ ...f, min: v ?? 0 })} />
          <span className="text-muted">&mdash;</span>
          <PriceBox label="Maximum" value={f.max >= PRICE_CAP ? null : f.max} onChange={(v) => setF({ ...f, max: v ?? PRICE_CAP })} />
        </div>
      </section>

      <hr className="border-brand" />

      <section>
        <h3 className="text-[14px] font-medium">Group Size</h3>
        <p className="text-[9px] text-muted">People</p>
        <div className="mt-3 flex justify-between lg:grid lg:grid-cols-5 lg:gap-1.5 lg:[&>button]:min-w-0">
          {[2, 3, 4, 5, 6].map((g) => <Pill key={g} active={f.group === g} onClick={() => setF({ ...f, group: f.group === g ? null : g })}>{g === 6 ? '6+' : g}</Pill>)}
        </div>
      </section>

      <section>
        <h3 className="text-[14px] font-medium mb-2">Location</h3>
        <div className="flex h-8 rounded-[5px] border border-brand overflow-hidden">
          <input value={f.where} onChange={(e) => setF({ ...f, where: e.target.value })} placeholder="Where to?" list="regions" className="flex-1 px-2.5 text-[10px] outline-none placeholder:text-ink" />
          <datalist id="regions">{['Boracay', 'Bohol', 'Palawan', 'Siargao', 'Cebu'].map((r) => <option key={r} value={r} />)}</datalist>
          <span className="grid place-items-center w-9 bg-brand text-white"><Icon name="map" size={16} /></span>
        </div>
      </section>

      <section>
        <h3 className="text-[14px] font-medium mb-2">Date</h3>
        <Calendar value={f.dates} onChange={(dates) => setF({ ...f, dates })} initialMonth="2027-07-01" />
      </section>
    </div>
  )
}

function FilterSheet({ initial, count, onClose, onApply }: { initial: Filters; count: (f: Filters) => number; onClose: () => void; onApply: (f: Filters) => void }) {
  const [f, setF] = useState(initial)
  const n = count(f)
  const bump = useBump(n)
  // Play the slide-down before unmounting.
  const [closing, setClosing] = useState<null | (() => void)>(null)
  const close = (then: () => void) => setClosing(() => then)

  return (
    <div className="absolute inset-0 z-40 flex flex-col justify-end">
      <button aria-label="Close filters" className={`press-none absolute inset-0 bg-black/30 ${closing ? 'animate-fade-out' : 'animate-fade-in'}`} onClick={() => close(onClose)} />
      <div role="dialog" aria-label="Filters" onAnimationEnd={(e) => { if (closing && e.target === e.currentTarget) closing() }}
        className={`relative h-[92%] flex flex-col bg-white rounded-t-[14px] ${closing ? 'animate-sheet-down' : 'animate-sheet-up'}`}>
        <header className="relative h-11 grid place-items-center border-b border-line shrink-0">
          <h2 className="text-[14px] font-medium">Filters</h2>
          <button onClick={() => close(onClose)} aria-label="Close" className="press-deep absolute right-4 text-brand hover:rotate-90 transition-transform duration-200"><Icon name="close" size={18} strokeWidth={2.6} /></button>
        </header>

        <div className="flex-1 overflow-y-auto no-scrollbar px-[22px] py-5">
          <FilterFields f={f} setF={setF} />
        </div>

        <footer className="h-[50px] shrink-0 bg-cream border-t border-line flex items-center justify-between px-[22px]">
          <button onClick={() => setF(DEFAULT)} className="text-[11px] font-medium hover:text-brand">Clear all</button>
          <button onClick={() => close(() => onApply(f))} className="h-7 px-3 rounded-[4px] bg-brand text-white text-[10px] font-medium hover:brightness-105">
            Show <span key={bump} className={`inline-block ${bump ? 'animate-pop' : ''}`}>{n}</span> Event{n === 1 ? '' : 's'}
          </button>
        </footer>
      </div>
    </div>
  )
}
