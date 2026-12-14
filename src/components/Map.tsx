import { useEffect, useRef, useState } from 'react'
import { LngLatBounds, Map as MapLibre, Marker, NavigationControl, setWorkerUrl, type ExpressionSpecification, type MapOptions } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
// MapLibre decodes tiles in a web worker loaded from its own file; let Vite serve and fingerprint it.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { Icon } from './Icon'
import type { LatLng } from '../data'

// Real 3D maps, free and with no API key:
//   - MapLibre draws the map with WebGL, so it can tilt, rotate and show 3D.
//   - OpenFreeMap serves OpenStreetMap data as vector tiles, with 3D buildings.
//   - Terrain heights come from the public AWS "Terrain Tiles" dataset.
//   - Nominatim (OpenStreetMap) turns text into places and pins back into addresses.
//     It asks for at most one request a second and no search-as-you-type, so
//     searches run on Enter or the search button only.

const STYLE = 'https://tiles.openfreemap.org/styles/liberty'
const TERRAIN_TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
const TERRAIN_CREDIT = 'Terrain: <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noreferrer">Mapzen / AWS</a>'
const PH_CENTER: LatLng = { lat: 12.3, lng: 122.6 } // the whole Philippines
const TILT = 55

setWorkerUrl(workerUrl)

const round6 = (n: number) => +n.toFixed(6)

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

// ---- MapLibre hook ---------------------------------------------------------

/** Hills and mountains rise, with soft shading so the shape of the land reads even from above. */
function addTerrain(map: MapLibre) {
  if (map.getSource('terrain')) return
  const dem = { type: 'raster-dem' as const, tiles: [TERRAIN_TILES], tileSize: 256, maxzoom: 14, encoding: 'terrarium' as const }
  map.addSource('terrain', { ...dem, attribution: TERRAIN_CREDIT })
  map.addSource('hillshade', dem) // its own copy, as MapLibre recommends for terrain + hillshade
  // shade under the labels and buildings
  const firstSymbol = map.getStyle().layers.find((l) => l.type === 'symbol')?.id
  map.addLayer({ id: 'hillshade', type: 'hillshade', source: 'hillshade', paint: { 'hillshade-exaggeration': 0.35, 'hillshade-shadow-color': '#5a4a20' } }, firstSymbol)
  map.setTerrain({ source: 'terrain', exaggeration: 1.5 })
}

/** Where the sun is, in degrees: azimuth clockwise from north, altitude above the horizon. */
function sunAt(date: Date, lat: number, lng: number) {
  const r = Math.PI / 180
  const d = (date.getTime() - 946728000000) / 86400000 // days since J2000
  const g = (357.529 + 0.98560028 * d) * r
  const L = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * r
  const e = (23.439 - 0.00000036 * d) * r
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L))
  const dec = Math.asin(Math.sin(e) * Math.sin(L))
  const ha = ((18.697374558 + 24.06570982441908 * d) * 15 + lng) * r - ra
  const la = lat * r
  const alt = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha))
  const az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(ha))
  return { azimuth: (az / r + 360) % 360, altitude: alt / r }
}

/** Light and sky for the real local time where the map is looking: day, golden hour or night. */
function applySun(map: MapLibre) {
  const c = map.getCenter()
  const { azimuth, altitude } = sunAt(new Date(), c.lat, c.lng)
  const phase = altitude < -6 ? 'night' : altitude < 12 ? 'golden' : 'day'
  const look = {
    day: { light: '#fff3dc', intensity: 0.4, sky: '#7cbcf0', horizon: '#e9f4fb', fog: '#eef2ee' },
    golden: { light: '#ffdcb0', intensity: 0.42, sky: '#88a9d8', horizon: '#ffd09a', fog: '#f8e2c6' },
    night: { light: '#e4e7ff', intensity: 0.32, sky: '#253a63', horizon: '#7f8db5', fog: '#c9cfe0' },
  }[phase]
  // the light sits where the sun is (at night, a soft moonlight from above)
  const polar = phase === 'night' ? 40 : Math.min(80, Math.max(15, 90 - altitude))
  map.setLight({ anchor: 'map', position: [1.3, phase === 'night' ? 200 : azimuth, polar], color: look.light, intensity: look.intensity })
  map.setSky({
    'sky-color': look.sky, 'horizon-color': look.horizon, 'fog-color': look.fog,
    'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.7, 'atmosphere-blend': 0,
  })
}

/** Warmer buildings that darken with height, and a green canopy over woods and forests. */
function dressUp(map: MapLibre) {
  const height: ExpressionSpecification = ['coalesce', ['get', 'render_height'], 0]
  if (map.getLayer('building-3d')) {
    map.setPaintProperty('building-3d', 'fill-extrusion-color', ['interpolate', ['linear'], height, 0, '#f3ead8', 15, '#e9d9b8', 40, '#dcc497', 100, '#cbae7c'])
    map.setPaintProperty('building-3d', 'fill-extrusion-opacity', 0.95)
    map.setPaintProperty('building-3d', 'fill-extrusion-vertical-gradient', true) // darker at the base, like soft ground shadow
  }
  if (map.getLayer('building')) map.setPaintProperty('building', 'fill-color', '#ece2cc')
  // Forests: a tree texture draped over the terrain. (Raised canopy would be one flat slab
  // per forest, which flattens hills, so the trees are painted onto the ground instead.)
  if (!map.getLayer('tree-canopy') && map.getSource('openmaptiles')) {
    if (!map.hasImage('tara-trees')) map.addImage('tara-trees', treeTexture(), { pixelRatio: 2 })
    const below = map.getLayer('building') ? 'building' : undefined
    map.addLayer({
      id: 'tree-canopy', type: 'fill', source: 'openmaptiles', 'source-layer': 'landcover', minzoom: 12,
      filter: ['==', ['get', 'class'], 'wood'],
      paint: { 'fill-pattern': 'tara-trees', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 12, 0, 13.5, 0.9] },
    }, below)
  }
}

/** A seamless tile of little round treetops, lit from the top-left, drawn in the browser. */
function treeTexture() {
  const size = 48
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  g.fillStyle = '#9cc483'
  g.fillRect(0, 0, size, size)
  // [x, y, radius]: staggered so the repeat isn't obvious; trees crossing an edge are drawn on both sides
  const trees: [number, number, number][] = [[10, 11, 8], [33, 8, 7], [22, 27, 9], [44, 30, 7], [6, 38, 7], [31, 44, 8]]
  for (const [x, y, r] of trees) {
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      const cx = x + dx, cy = y + dy
      if (cx + r + 3 < 0 || cx - r > size || cy + r + 3 < 0 || cy - r > size) continue
      g.fillStyle = 'rgba(40, 70, 30, .35)' // shadow, down-right
      g.beginPath(); g.arc(cx + 2.5, cy + 2.5, r, 0, Math.PI * 2); g.fill()
      const fill = g.createRadialGradient(cx - r / 3, cy - r / 3, r / 5, cx, cy, r)
      fill.addColorStop(0, '#8fc46e'); fill.addColorStop(1, '#4f8a3c')
      g.fillStyle = fill
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill()
    }
  }
  return g.getImageData(0, 0, size, size)
}

type Status = 'loading' | 'ready' | 'failed'

/** A MapLibre map in `el`, with terrain once the style has loaded. */
function useMapLibre(el: React.RefObject<HTMLDivElement | null>, options: Omit<MapOptions, 'container' | 'style'>, { zoomButtons = true } = {}) {
  const [map, setMap] = useState<MapLibre | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const opts = useRef({ ...options, zoomButtons }) // first render's options; the map is built once
  useEffect(() => {
    if (!el.current) return
    let m: MapLibre
    const { zoomButtons: showZoom, ...mapOptions } = opts.current
    try {
      m = new MapLibre({
        container: el.current, style: STYLE, center: [PH_CENTER.lng, PH_CENTER.lat], zoom: 4.5,
        maxPitch: 75, attributionControl: { compact: true }, ...mapOptions,
      })
    } catch (err) {
      // no WebGL (very old phones, some locked-down browsers)
      console.error(err); setStatus('failed'); return
    }
    m.addControl(new NavigationControl({ visualizePitch: true, showCompass: true, showZoom }), 'bottom-right')
    // The free style names a few shop/POI icons its sprite doesn't have; draw those as nothing instead of warning.
    m.setMissingStyleImageResolver((id) => { if (!m.hasImage(id)) m.addImage(id, { width: 1, height: 1, data: new Uint8Array(4) }) })
    let sunTimer: ReturnType<typeof setInterval> | undefined
    m.on('load', () => {
      for (const step of [addTerrain, dressUp, applySun]) { try { step(m) } catch (err) { console.error(err) } }
      sunTimer = setInterval(() => applySun(m), 10 * 60_000) // follow the sun while the page is open
      m.on('moveend', () => applySun(m)) // and when flying somewhere else
      setStatus('ready')
    })
    m.on('error', (e) => console.warn('map:', e.error?.message ?? e))
    const ro = new ResizeObserver(() => m.resize())
    ro.observe(el.current)
    setMap(m)
    return () => { clearInterval(sunTimer); ro.disconnect(); m.remove(); setMap(null) }
  }, [el])
  return { map, status }
}

function pinElement(name?: string) {
  const el = document.createElement('div')
  el.className = 'tara-pin'
  el.innerHTML = `<div class="tara-pin-drop"><svg width="34" height="42" viewBox="0 0 34 42" aria-hidden="true">
      <path d="M17 1C8.2 1 1 8 1 16.6 1 28 17 41 17 41s16-13 16-24.4C33 8 25.8 1 17 1z" fill="#EBB923" stroke="#fff" stroke-width="2"/>
      <circle cx="17" cy="16" r="6" fill="#fff"/></svg></div>`
  if (name) { const label = document.createElement('span'); label.textContent = name; el.appendChild(label) }
  return el
}

function youAreHere() {
  const el = document.createElement('div')
  el.className = 'tara-you'
  el.setAttribute('aria-label', 'You are here')
  return el
}

/** Show the user on the map and fly there. */
function locateOn(map: MapLibre, dot: React.MutableRefObject<Marker | null>, say: (s: string | null) => void, then?: (c: LatLng) => void) {
  if (!navigator.geolocation) { say('Your browser can’t share your location'); return }
  say('Finding you…')
  navigator.geolocation.getCurrentPosition(
    (p) => {
      const c = { lat: round6(p.coords.latitude), lng: round6(p.coords.longitude) }
      dot.current?.remove()
      dot.current = new Marker({ element: youAreHere() }).setLngLat([c.lng, c.lat]).addTo(map)
      say(null)
      if (then) then(c)
      else map.flyTo({ center: [c.lng, c.lat], zoom: 15, pitch: map.getPitch() })
    },
    (err) => say(err.code === err.PERMISSION_DENIED ? 'Location is blocked. Allow it in your browser settings.' : 'Couldn’t find your location'),
    { enableHighAccuracy: true, timeout: 10000 },
  )
}

function MapFailed() {
  return (
    <div className="absolute inset-0 z-[3] grid place-items-center p-4 bg-surface text-center text-[10px] text-muted">
      This device or browser can’t show the 3D map (it needs WebGL).
    </div>
  )
}

/** Small round buttons floating on the map. */
function MapButton({ label, onClick, children, active }: { label: string; onClick: () => void; children: React.ReactNode; active?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} aria-pressed={active}
      className={`press-deep grid place-items-center size-9 rounded-full shadow-card text-[11px] font-bold ${active ? 'bg-brand text-ink' : 'bg-white text-brand hover:bg-cream'}`}>
      {children}
    </button>
  )
}

/** Flat ↔ tilted. */
function useTilt(map: MapLibre | null, initial: boolean) {
  const [tilted, setTilted] = useState(initial)
  useEffect(() => {
    if (!map) return
    const sync = () => setTilted(map.getPitch() > 5)
    map.on('pitchend', sync)
    return () => { map.off('pitchend', sync) }
  }, [map])
  const toggle = () => map?.easeTo({ pitch: tilted ? 0 : TILT, bearing: tilted ? 0 : map.getBearing(), duration: 700 })
  return { tilted, toggle }
}

// ---- Read-only map ---------------------------------------------------------

/** A tilted 3D map with one pin, for the event page. */
export function MapView({ coords, className = '' }: { coords: LatLng; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  // two fingers / ctrl+scroll to move it, so it doesn't trap the page's scrolling
  const { map, status } = useMapLibre(ref, { center: [coords.lng, coords.lat], zoom: 14, pitch: TILT, bearing: -20, cooperativeGestures: true }, { zoomButtons: false })
  const tilt = useTilt(map, true)
  useEffect(() => {
    if (!map) return
    map.jumpTo({ center: [coords.lng, coords.lat] })
    const mk = new Marker({ element: pinElement(), anchor: 'bottom' }).setLngLat([coords.lng, coords.lat]).addTo(map)
    return () => { mk.remove() }
  }, [map, coords.lat, coords.lng])
  const directions = `https://www.openstreetmap.org/directions?to=${coords.lat}%2C${coords.lng}`
  return (
    <div className={`relative isolate overflow-hidden rounded-[8px] border border-line bg-surface ${className}`}>
      <div ref={ref} style={{ position: 'absolute', inset: 0 }} />
      {status === 'failed' && <MapFailed />}
      <div className="absolute right-2 top-2 z-[2] flex items-center gap-1.5">
        <MapButton label={tilt.tilted ? 'Flat view' : '3D view'} onClick={tilt.toggle} active={tilt.tilted}>3D</MapButton>
        <a href={directions} target="_blank" rel="noreferrer"
          className="h-9 px-3 grid place-items-center rounded-full bg-white shadow-card text-[10px] font-medium text-brand hover:bg-cream">
          Directions
        </a>
      </div>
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
  onChange: (next: { address: string; region?: string; coords?: LatLng }) => void
  suggestions?: { label: string; address: string; coords: LatLng }[]
}) {
  const ref = useRef<HTMLDivElement>(null)
  const { map, status: mapStatus } = useMapLibre(ref, {
    ...(coords ? { center: [coords.lng, coords.lat], zoom: 15 } : {}),
    pitch: 30, cooperativeGestures: true,
  }, { zoomButtons: false })
  const tilt = useTilt(map, true)
  const marker = useRef<Marker | null>(null)
  const dot = useRef<Marker | null>(null)
  const [results, setResults] = useState<Spot[] | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const onChangeRef = useRef(onChange)
  const addressRef = useRef(address)
  useEffect(() => { onChangeRef.current = onChange; addressRef.current = address })

  // Drop a pin somewhere and look up its address.
  const pinAt = useRef(async (_c: LatLng, _fly?: boolean) => {})
  useEffect(() => {
    pinAt.current = async (c, fly) => {
      if (!map) return
      if (fly) map.flyTo({ center: [c.lng, c.lat], zoom: 16, pitch: map.getPitch() })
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
    const click = (e: { lngLat: { lat: number; lng: number } }) => pinAt.current({ lat: round6(e.lngLat.lat), lng: round6(e.lngLat.lng) })
    map.on('click', click)
    return () => { map.off('click', click) }
  }, [map])

  // Keep the marker on `coords`.
  const lat = coords?.lat, lng = coords?.lng
  useEffect(() => {
    if (!map) return
    if (lat === undefined || lng === undefined) { marker.current?.remove(); marker.current = null; return }
    if (!marker.current) {
      const mk = new Marker({ element: pinElement(), anchor: 'bottom', draggable: true }).setLngLat([lng, lat]).addTo(map)
      mk.on('dragend', () => { const p = mk.getLngLat(); pinAt.current({ lat: round6(p.lat), lng: round6(p.lng) }) })
      marker.current = mk
      map.flyTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), 15), pitch: map.getPitch() })
    } else {
      marker.current.setLngLat([lng, lat])
      if (!map.getBounds().contains([lng, lat])) map.easeTo({ center: [lng, lat] })
    }
  }, [map, lat, lng])
  useEffect(() => () => { marker.current = null; dot.current = null }, [map])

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
    map?.flyTo({ center: [s.coords.lng, s.coords.lat], zoom: 16, pitch: map.getPitch() })
  }

  const locate = () => { if (map) locateOn(map, dot, setStatus, (c) => pinAt.current(c, true)) }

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

      <div className="relative isolate h-[220px] lg:h-[260px] rounded-[6px] border border-brand overflow-hidden bg-surface">
        <div ref={ref} style={{ position: 'absolute', inset: 0 }} />
        {mapStatus === 'failed' && <MapFailed />}
        <div className="absolute right-2 top-2 z-[2] flex items-center gap-1.5">
          <MapButton label={tilt.tilted ? 'Flat view' : '3D view'} onClick={tilt.toggle} active={tilt.tilted}>3D</MapButton>
          <button type="button" onClick={locate}
            className="press-deep flex items-center gap-1 h-9 px-3 rounded-full bg-white shadow-card text-[10px] font-medium text-brand hover:bg-cream">
            <Icon name="locate" size={13} />Use my location
          </button>
        </div>
        {!coords && mapStatus !== 'failed' && (
          <span className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-[2] px-2.5 py-1 rounded-full bg-ink/75 text-white text-[9px] whitespace-nowrap">
            Tap the map to drop a pin
          </span>
        )}
      </div>
      <p className={`text-[8px] ${status ? 'text-ink' : 'text-muted'}`} aria-live="polite">
        {status ?? (coords ? 'Drag the pin to move it. Joiners will see this spot on the event page.' : 'Pin the meeting point so joiners know where to go. Move the map with two fingers.')}
      </p>
    </div>
  )
}

// ---- Explore ---------------------------------------------------------------

export type MapPlace = { id: string; name: string; coords: LatLng }

/**
 * The Explore map: every place as a labelled pin on a tilted 3D map. Selecting
 * one flies to it and leaves room for the card over the bottom of the map.
 */
export function ExploreMap({ places, selectedId, onSelect, cardFraction = 1 / 3, className = 'relative' }: {
  places: MapPlace[]
  selectedId: string | null
  onSelect: (id: string) => void
  /** where the selected pin should sit, as a fraction of the map's height from the top */
  cardFraction?: number
  /** position and size it; defaults to relative */
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const bounds = places.length ? places.reduce((b, p) => b.extend([p.coords.lng, p.coords.lat]), new LngLatBounds()) : undefined
  const { map, status } = useMapLibre(ref, { bounds, fitBoundsOptions: { padding: 60, maxZoom: 15 }, pitch: 0 })
  const tilt = useTilt(map, false)
  const markers = useRef(new Map<string, Marker>())
  const dot = useRef<Marker | null>(null)
  const onSelectRef = useRef(onSelect)
  useEffect(() => { onSelectRef.current = onSelect })
  const [say, setSay] = useState<string | null>(null)

  // Once the map is in, tilt into 3D (unless a place is already open, which flies there instead).
  const selectedRef = useRef(selectedId)
  useEffect(() => { selectedRef.current = selectedId })
  useEffect(() => {
    if (!map || status !== 'ready' || selectedRef.current) return
    map.easeTo({ pitch: TILT, bearing: -15, duration: 1400 })
  }, [map, status])

  const key = places.map((p) => `${p.id}@${p.coords.lat},${p.coords.lng}`).join('|')
  useEffect(() => {
    if (!map) return
    const all = markers.current
    places.forEach((p, i) => {
      const el = pinElement(p.name)
      el.style.setProperty('--drop-delay', `${120 + i * 90}ms`)
      el.setAttribute('role', 'button'); el.setAttribute('aria-label', p.name); el.tabIndex = 0
      el.addEventListener('click', (e) => { e.stopPropagation(); onSelectRef.current(p.id) })
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter') onSelectRef.current(p.id) })
      all.set(p.id, new Marker({ element: el, anchor: 'bottom' }).setLngLat([p.coords.lng, p.coords.lat]).addTo(map))
    })
    return () => { all.forEach((m) => m.remove()); all.clear() }
  }, [map, key]) // eslint-disable-line react-hooks/exhaustive-deps

  // Highlight the selected pin and fly to it, above the card.
  useEffect(() => {
    if (!map) return
    markers.current.forEach((mk, id) => {
      const el = mk.getElement()
      el.classList.toggle('is-on', id === selectedId)
      el.style.zIndex = id === selectedId ? '2' : ''
    })
    const p = places.find((x) => x.id === selectedId)
    if (!p) return
    const h = map.getContainer().clientHeight
    map.flyTo({
      center: [p.coords.lng, p.coords.lat], zoom: Math.max(map.getZoom(), 16), pitch: TILT,
      offset: [0, (cardFraction - 0.5) * h], duration: 1100, essential: true,
    })
  }, [map, selectedId, key, cardFraction]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={`isolate bg-surface ${className}`}>
      <div ref={ref} style={{ position: 'absolute', inset: 0 }} />
      {status === 'failed' && <MapFailed />}
      <div className="absolute right-3 top-3 z-[2] flex flex-col items-end gap-2">
        <MapButton label="Show my location" onClick={() => map && locateOn(map, dot, setSay)}><Icon name="locate" size={18} /></MapButton>
        <MapButton label={tilt.tilted ? 'Flat view' : '3D view'} onClick={tilt.toggle} active={tilt.tilted}>3D</MapButton>
      </div>
      {say && <p className="absolute right-14 top-4 z-[2] px-2.5 py-1 rounded-full bg-ink/80 text-white text-[10px]">{say}</p>}
    </div>
  )
}
