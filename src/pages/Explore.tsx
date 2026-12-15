import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Carousel, Screen, SearchBar, useDesktop } from '../components/ui'
import { Icon } from '../components/Icon'
import { ExploreMap } from '../components/LazyMap'
import { dateRange, peso, places, type Place, type TaraEvent } from '../data'
import { useStore } from '../store'

const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

export function Explore() {
  const [params, setParams] = useSearchParams()
  const { events } = useStore()
  // trips still to come that were pinned on the map when they were hosted
  const today = todayIso()
  const trips = events.filter((e): e is TaraEvent & { coords: NonNullable<TaraEvent['coords']> } => !!e.coords && e.end >= today)
  const selected = places.find((p) => p.id === params.get('place')) ?? null
  const trip = selected ? null : trips.find((e) => e.id === params.get('trip')) ?? null
  const [q, setQ] = useState('')
  const [closing, setClosing] = useState(false)
  const desktop = useDesktop()

  const select = (p: Place | null) => { setParams(p ? { place: p.id } : {}, { replace: true }); if (p) setClosing(false) }
  const selectTrip = (e: TaraEvent) => { setParams({ trip: e.id }, { replace: true }); setClosing(false) }
  const pick = (id: string) => {
    const [kind, ...rest] = id.split(':'), key = rest.join(':')
    if (kind === 'trip') { const e = trips.find((x) => x.id === key); if (e) selectTrip(e) }
    else select(places.find((p) => p.id === key) ?? null)
  }
  const pins = [
    // trips last, so they sit on top where they share a town with places
    ...places.map((p) => ({ id: `place:${p.id}`, name: p.name, coords: p.coords, kind: 'place' as const })),
    ...trips.map((e) => ({ id: `trip:${e.id}`, name: e.title, coords: e.coords, kind: 'trip' as const })),
  ]
  const selectedPin = selected ? `place:${selected.id}` : trip ? `trip:${trip.id}` : null

  const has = (text: string) => text.toLowerCase().includes(q.toLowerCase())
  const matches = q ? places.filter((p) => has(`${p.name} ${p.address}`)) : []
  const tripMatches = q ? trips.filter((e) => has(`${e.title} ${e.location} ${e.region}`)) : []

  const map = (
      <div className="relative flex-1 min-h-0 overflow-hidden bg-surface">
        <ExploreMap places={pins} selectedId={selectedPin} onSelect={pick}
          cardFraction={selectedPin ? (desktop ? 0.42 : 0.3) : 0.5} className="absolute inset-0" />

        {!selectedPin && (
          <p className="absolute z-[2] bottom-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-paper/90 shadow-card text-[10px] text-muted pointer-events-none desk-zoom whitespace-nowrap">Drag or pinch the map &middot; {desktop ? 'click' : 'tap'} a pin</p>
        )}

        {selected && <PlaceCard key={selected.id} p={selected} closing={closing} onClose={() => setClosing(true)} onClosed={() => { setClosing(false); select(null) }} />}
        {trip && <TripCard key={trip.id} e={trip} closing={closing} onClose={() => setClosing(true)} onClosed={() => { setClosing(false); select(null) }} />}
      </div>
  )

  if (desktop) {
    const listed = q ? matches : places
    const listedTrips = q ? tripMatches : trips
    return (
      <Screen zoom={false} className="flex overflow-hidden">
        <aside className="w-[380px] xl:w-[420px] shrink-0 flex flex-col border-r border-line">
          <div className="desk-zoom px-4 pt-4 pb-2">
            <h1 className="text-[18px] font-bold">Explore</h1>
            <p className="text-[11px] text-muted mb-1">{listedTrips.length} upcoming trip{listedTrips.length === 1 ? '' : 's'} &middot; {listed.length} place{listed.length === 1 ? '' : 's'} to stay</p>
            <SearchBar value={q} onChange={setQ} summary={['Anywhere', 'Any week', 'Any Host']} />
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto">
            {listedTrips.length > 0 && <>
            <h2 className="desk-zoom px-5 pt-1 pb-1 text-[11px] font-bold text-muted uppercase tracking-wide">Trips</h2>
            <ul className="desk-zoom px-3 pb-2 space-y-1">
              {listedTrips.map((e, i) => {
                const on = trip?.id === e.id
                return (
                  <li key={e.id} className="animate-rise" style={{ animationDelay: `${i * 50}ms` }}>
                    <button onClick={() => selectTrip(e)} aria-pressed={on}
                      className={`press-none w-full flex gap-3 p-2 rounded-[10px] text-left border transition-colors ${on ? 'border-brand bg-cream' : 'border-transparent hover:bg-surface'}`}>
                      <img src={e.images[0]} alt="" className="size-[70px] shrink-0 rounded-[8px] object-cover" />
                      <span className="min-w-0 py-0.5">
                        <span className="block text-[12px] font-medium text-brand truncate">{e.title}</span>
                        <span className="block text-[10px] truncate">{e.location}</span>
                        <span className="mt-1 block text-[10px] text-muted">{dateRange(e.start, e.end)} &middot; {peso(e.price)}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
            <h2 className="desk-zoom px-5 pt-1 pb-1 text-[11px] font-bold text-muted uppercase tracking-wide">Places to stay</h2>
            </>}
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
              {listed.length === 0 && listedTrips.length === 0 && <li className="py-10 text-center text-[11px] text-muted">No places match &ldquo;{q}&rdquo;</li>}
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
        {matches.length + tripMatches.length > 0 && (
          <ul className="absolute z-30 left-[14px] right-[14px] top-[58px] bg-paper rounded-[10px] shadow-card overflow-hidden animate-fade-in">
            {tripMatches.map((e) => (
              <li key={e.id}>
                <button onClick={() => { selectTrip(e); setQ('') }} className="w-full text-left px-4 py-2.5 border-b border-line last:border-0 hover:bg-cream">
                  <span className="block text-[12px] font-medium">{e.title}</span><span className="text-[10px] text-muted">{e.location} &middot; {dateRange(e.start, e.end)}</span>
                </button>
              </li>
            ))}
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
      className={`desk-zoom absolute z-[500] left-[14px] right-[13px] bottom-[17px] lg:right-auto lg:w-[300px] bg-paper rounded-[10px] shadow-card overflow-hidden transition-[scale] has-[a:active]:scale-[.98] ${closing ? 'animate-pop-out' : 'animate-pop-in'}`}>
      <div className="relative">
        <Carousel images={p.images} auto className="h-[160px]" />
        <div className="absolute top-2 right-2 flex items-center gap-1">
          <span className="h-5 px-2 rounded-full bg-paper text-brand text-[10px] font-roboto font-medium grid place-items-center" title="Price level">{'₱'.repeat(level)}</span>
          <button onClick={onClose} aria-label="Close" className="press-deep grid place-items-center size-5 rounded-full bg-paper text-ink hover:rotate-90 transition-transform duration-200"><Icon name="close" size={12} strokeWidth={2.6} /></button>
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

function TripCard({ e, closing, onClose, onClosed }: { e: TaraEvent; closing: boolean; onClose: () => void; onClosed: () => void }) {
  return (
    <div onPointerDown={(ev) => ev.stopPropagation()} onAnimationEnd={(ev) => { if (closing && ev.target === ev.currentTarget) onClosed() }}
      className={`desk-zoom absolute z-[500] left-[14px] right-[13px] bottom-[17px] lg:right-auto lg:w-[300px] bg-paper rounded-[10px] shadow-card overflow-hidden transition-[scale] has-[a:active]:scale-[.98] ${closing ? 'animate-pop-out' : 'animate-pop-in'}`}>
      <div className="relative">
        <Carousel images={e.images} auto className="h-[160px]" />
        <div className="absolute top-2 right-2 flex items-center gap-1">
          <span className="h-5 px-2 rounded-full bg-paper text-[10px] font-medium grid place-items-center text-[#E2603F]">Trip</span>
          <button onClick={onClose} aria-label="Close" className="press-deep grid place-items-center size-5 rounded-full bg-paper text-ink hover:rotate-90 transition-transform duration-200"><Icon name="close" size={12} strokeWidth={2.6} /></button>
        </div>
      </div>
      <Link to={`/events/${e.id}`} className="press-none block px-[10px] py-2">
        <h3 className="text-brand text-[12px] font-medium truncate">{e.title}</h3>
        <p className="text-[11px] font-medium truncate">{e.location}</p>
        <p className="text-[10px]">{dateRange(e.start, e.end)} <span className="text-brand">&bull;</span> {peso(e.price)}{e.maxGroup ? <> <span className="text-brand">&bull;</span> {e.joinerIds.length}/{e.maxGroup} going</> : null}</p>
      </Link>
    </div>
  )
}
