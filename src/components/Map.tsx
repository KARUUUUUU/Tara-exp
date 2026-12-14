import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Icon } from './Icon'
import type { LatLng } from '../data'

// Real maps: OpenStreetMap tiles drawn by Leaflet, and OpenStreetMap's Nominatim
// service to turn text into places and pins back into addresses. Both are free and
// need no API key. Nominatim asks for at most one request a second and no
// search-as-you-type, so searches run on Enter or the search button only.

const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>'
const PH_CENTER: LatLng = { lat: 12.3, lng: 122.6 } // the whole Philippines at zoom 5

const pinIcon = L.divIcon({
  className: '',
  html: `<div style="transform:translate(-50%,-100%);width:30px;height:40px;position:relative">
    <svg viewBox="0 0 24 32" width="30" height="40" style="filter:drop-shadow(0 2px 2px rgb(0 0 0/.35))">
      <path d="M12 0C5.4 0 0 5.4 0 12c0 9 12 20 12 20s12-11 12-20C24 5.4 18.6 0 12 0z" fill="#ebb923" stroke="#000" stroke-width="1"/>
      <circle cx="12" cy="12" r="4.5" fill="white"/>
    </svg></div>`,
  iconSize: [0, 0],
})

// ---- Nominatim -------------------------------------------------------------

export type Spot = { address: string; region: string; coords: LatLng }

type NominatimPlace = {
  lat: string; lon: string; name?: string; display_name: string
  address?: Record<string, string>
}

let lastCall = 0
async function nominatim(path: string, params: Record<string, string>): Promise<unknown> {
  // keep to one request a second, as the service asks
  const wait = lastCall + 1100 - Date.now()
  lastCall = Date.now() + Math.max(0, wait)
  if (wait > 0) await new Promise((r) => setTimeout(r, wait))
  const qs = new URLSearchParams({ format: 'jsonv2', addressdetails: '1', 'accept-language': 'en', ...params })
  const res = await fetch(`https://nominatim.openstreetmap.org/${path}?${qs}`)
  if (!res.ok) throw new Error(`Map search failed (${res.status})`)
  return res.json()
}

const uniq = (xs: (string | undefined)[]) => xs.filter((x, i): x is string => !!x && xs.indexOf(x) === i)

function toSpot(p: NominatimPlace): Spot {
  const a = p.address ?? {}
  const locality = a.village ?? a.suburb ?? a.town ?? a.city ?? a.municipality ?? a.island
  const province = a.province ?? a.state ?? a.county ?? a.region
  const first = p.name || a.tourism || a.amenity || a.road || a.neighbourhood
  const address = uniq([first, locality, province]).join(', ') || p.display_name.split(',').slice(0, 3).join(',')
  return { address, region: province ?? locality ?? a.country ?? '', coords: { lat: +(+p.lat).toFixed(6), lng: +(+p.lon).toFixed(6) } }
}

async function searchPlaces(q: string): Promise<Spot[]> {
  const found = (await nominatim('search', { q, limit: '5' })) as NominatimPlace[]
  return found.map(toSpot)
}

async function addressAt(c: LatLng): Promise<Spot | null> {
  const p = (await nominatim('reverse', { lat: String(c.lat), lon: String(c.lng), zoom: '16' })) as NominatimPlace & { error?: string }
  return p.error ? null : { ...toSpot(p), coords: c }
}

// ---- Leaflet hook ----------------------------------------------------------

function useLeaflet(el: React.RefObject<HTMLDivElement | null>, opts: { interactive: boolean }) {
  const [map, setMap] = useState<L.Map | null>(null)
  useEffect(() => {
    if (!el.current) return
    const m = L.map(el.current, {
      center: [PH_CENTER.lat, PH_CENTER.lng], zoom: 5, attributionControl: true,
      scrollWheelZoom: false, dragging: opts.interactive || !L.Browser.mobile, zoomControl: true,
    })
    L.tileLayer(TILES, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(m)
    // Leaflet measures its box once; keep it right when the layout changes size.
    const ro = new ResizeObserver(() => m.invalidateSize())
    ro.observe(el.current)
    setMap(m)
    return () => { ro.disconnect(); m.remove(); setMap(null) }
  }, [el, opts.interactive])
  return map
}

// ---- Read-only map ---------------------------------------------------------

/** A map with one pin, for the event page. */
export function MapView({ coords, className = '' }: { coords: LatLng; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const map = useLeaflet(ref, { interactive: false })
  useEffect(() => {
    if (!map) return
    map.setView([coords.lat, coords.lng], 14)
    const mk = L.marker([coords.lat, coords.lng], { icon: pinIcon, keyboard: false }).addTo(map)
    return () => { mk.remove() }
  }, [map, coords.lat, coords.lng])
  const directions = `https://www.openstreetmap.org/directions?to=${coords.lat}%2C${coords.lng}`
  return (
    <div className={`relative isolate overflow-hidden rounded-[8px] border border-line ${className}`}>
      <div ref={ref} className="absolute inset-0" />
      <a href={directions} target="_blank" rel="noreferrer"
        className="absolute right-2 top-2 z-[500] px-2.5 py-1 rounded-full bg-white/95 shadow text-[10px] font-medium text-brand hover:bg-white">
        Directions
      </a>
    </div>
  )
}

// ---- Picker ----------------------------------------------------------------

/**
 * "Where you'll be": type and search, tap the map to drop a pin, drag the pin,
 * or use your current location. A dropped pin fills in the address.
 */
export function LocationPicker({ address, coords, onChange, suggestions }: {
  address: string
  coords?: LatLng
  /** coords is undefined when the text was typed by hand and no longer matches the pin */
  onChange: (next: { address: string; region?: string; coords?: LatLng }) => void
  suggestions?: { label: string; address: string; coords: LatLng }[]
}) {
  const ref = useRef<HTMLDivElement>(null)
  const map = useLeaflet(ref, { interactive: true })
  const marker = useRef<L.Marker | null>(null)
  const [results, setResults] = useState<Spot[] | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const onChangeRef = useRef(onChange)
  const addressRef = useRef(address)
  useEffect(() => { onChangeRef.current = onChange; addressRef.current = address })

  // Drop a pin somewhere and look up its address.
  const pinAt = useRef(async (_c: LatLng, _zoom?: number) => {})
  useEffect(() => {
    pinAt.current = async (c, zoom) => {
      if (!map) return
      if (zoom) map.setView([c.lat, c.lng], zoom)
      onChangeRef.current({ address: addressRef.current, coords: c }) // pin first, address when it arrives
      setStatus('Finding the address…')
      try {
        const spot = await addressAt(c)
        onChangeRef.current(spot ? { address: spot.address, region: spot.region, coords: c } : { address: `${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}`, coords: c })
        setStatus(null)
      } catch {
        onChangeRef.current({ address: `${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}`, coords: c })
        setStatus('Pinned. Couldn’t look up the address, so type one in.')
      }
    }
  }, [map])

  // Tapping the map drops the pin.
  useEffect(() => {
    if (!map) return
    const click = (e: L.LeafletMouseEvent) => pinAt.current({ lat: +e.latlng.lat.toFixed(6), lng: +e.latlng.lng.toFixed(6) })
    map.on('click', click)
    return () => { map.off('click', click) }
  }, [map])

  // Keep the marker on `coords`.
  const lat = coords?.lat, lng = coords?.lng
  useEffect(() => {
    if (!map) return
    if (lat === undefined || lng === undefined) { marker.current?.remove(); marker.current = null; return }
    if (!marker.current) {
      const mk = L.marker([lat, lng], { icon: pinIcon, draggable: true, autoPan: true }).addTo(map)
      mk.on('dragend', () => { const p = mk.getLatLng(); pinAt.current({ lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) }) })
      marker.current = mk
      map.setView([lat, lng], Math.max(map.getZoom(), 14))
    } else {
      marker.current.setLatLng([lat, lng])
      if (!map.getBounds().pad(-0.1).contains([lat, lng])) map.panTo([lat, lng])
    }
  }, [map, lat, lng])
  useEffect(() => () => { marker.current = null }, [map])

  const search = async () => {
    const q = address.trim()
    if (q.length < 3) { setStatus('Type a place, then search'); return }
    const known = suggestions?.find((s) => s.address.toLowerCase() === q.toLowerCase())
    if (known) { choose({ address: known.address, region: '', coords: known.coords }); return }
    setBusy(true); setStatus(null); setResults(null)
    try {
      const found = await searchPlaces(q)
      if (!found.length) setStatus('No places found. Try fewer words, or tap the map to pin it.')
      else if (found.length === 1) choose(found[0])
      else setResults(found)
    } catch { setStatus('Couldn’t search right now. Tap the map to pin it instead.') }
    finally { setBusy(false) }
  }

  const choose = (s: Spot) => {
    setResults(null); setStatus(null)
    onChange({ address: s.address, region: s.region || undefined, coords: s.coords })
    map?.setView([s.coords.lat, s.coords.lng], 15)
  }

  const locate = () => {
    if (!navigator.geolocation) { setStatus('Your browser can’t share your location'); return }
    setStatus('Finding you…')
    navigator.geolocation.getCurrentPosition(
      (p) => pinAt.current({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6) }, 16),
      (err) => setStatus(err.code === err.PERMISSION_DENIED ? 'Location is blocked. Allow it in your browser, or tap the map.' : 'Couldn’t find your location. Tap the map instead.'),
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  return (
    <div className="space-y-2">
      <div className="flex h-8 rounded-[6px] border border-brand overflow-hidden focus-within:ring-2 focus-within:ring-brand/30">
        <input aria-label="Where will you be?" placeholder="Search a place, or tap the map" value={address} list="host-places"
          onChange={(e) => {
            const v = e.target.value
            const known = suggestions?.find((s) => s.address === v)
            onChange(known ? { address: v, region: '', coords: known.coords } : { address: v, region: '', coords })
            setResults(null)
          }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); search() } }}
          className="flex-1 min-w-0 px-2.5 text-[10px] outline-none placeholder:text-brand/80" />
        {suggestions && <datalist id="host-places">{suggestions.map((s) => <option key={s.label} value={s.address}>{s.label}</option>)}</datalist>}
        <button type="button" onClick={search} aria-label="Search the map" disabled={busy}
          className="press-deep grid place-items-center w-9 bg-brand text-white disabled:opacity-60">
          {busy ? <span className="size-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin" /> : <Icon name="search" size={15} />}
        </button>
      </div>

      {results && (
        <ul className="rounded-[6px] border border-line bg-white divide-y divide-line overflow-hidden animate-fade-in">
          {results.map((r) => (
            <li key={`${r.coords.lat},${r.coords.lng}`}>
              <button type="button" onClick={() => choose(r)} className="w-full flex items-start gap-2 px-2.5 py-2 text-left text-[10px] hover:bg-cream">
                <Icon name="map" size={13} className="text-brand shrink-0 mt-px" />{r.address}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="relative isolate h-[200px] lg:h-[240px] rounded-[6px] border border-brand overflow-hidden">
        <div ref={ref} className="absolute inset-0 cursor-crosshair" />
        <button type="button" onClick={locate}
          className="press-deep absolute right-2 top-2 z-[500] flex items-center gap-1 h-6 px-2.5 rounded-full bg-white shadow text-[9px] font-medium text-brand hover:bg-cream">
          <Icon name="locate" size={12} />Use my location
        </button>
        {!coords && (
          <span className="pointer-events-none absolute left-1/2 bottom-6 -translate-x-1/2 z-[500] px-2.5 py-1 rounded-full bg-ink/75 text-white text-[9px] whitespace-nowrap">
            Tap the map to drop a pin
          </span>
        )}
      </div>
      <p className={`text-[8px] ${status ? 'text-ink' : 'text-muted'}`} aria-live="polite">
        {status ?? (coords ? 'Drag the pin to move it. Joiners will see this spot on the event page.' : 'Pin the meeting point so joiners know where to go.')}
      </p>
    </div>
  )
}
