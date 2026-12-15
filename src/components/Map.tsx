import { useEffect, useRef, useState, type ComponentProps } from 'react'
import {
  LngLatBounds, Map as MapLibre, Marker, NavigationControl, setWorkerUrl,
  type ExpressionSpecification, type GeoJSONSource, type LayerSpecification, type LightSpecification, type MapOptions, type SkySpecification, type StyleSpecification,
} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
// MapLibre decodes tiles in a web worker loaded from its own file; let Vite serve and fingerprint it.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { Icon } from './Icon'
import type { LatLng } from '../data'
import { useTheme } from '../theme'

// Real 3D maps, free and with no API key:
//   - MapLibre draws the map with WebGL, so it can tilt, rotate and show 3D.
//   - OpenFreeMap serves OpenStreetMap data as vector tiles, with 3D buildings.
//   - Terrain heights come from the public AWS "Terrain Tiles" dataset.
//   - Photon finds places by name, and Nominatim turns pins back into addresses (see Place search).

const STYLE = 'https://tiles.openfreemap.org/styles/liberty'
const TERRAIN_TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
const TERRAIN_CREDIT = 'Terrain: <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noreferrer">Mapzen / AWS</a>'
const PH_CENTER: LatLng = { lat: 12.3, lng: 122.6 } // the whole Philippines
const TILT = 55

setWorkerUrl(workerUrl)

const round6 = (n: number) => +n.toFixed(6)

// ---- Place search ----------------------------------------------------------
//
// Searching uses Photon, which is made for search-as-you-type and forgives typos.
// Nominatim is the backup, and turns a tapped spot into an address; it doesn't
// allow search-as-you-type. Both are free and read OpenStreetMap.

type IconName = ComponentProps<typeof Icon>['name']

export type Spot = {
  address: string; region: string; coords: LatLng
  /** for the results list: its name, what it is ("Waterfall"), and where */
  name?: string; kind?: string; detail?: string; icon?: IconName
}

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

type PhotonPlace = {
  geometry: { coordinates: [number, number] }
  properties: {
    osm_key: string; osm_value: string; name?: string; housenumber?: string; street?: string
    district?: string; city?: string; county?: string; state?: string; country?: string; countrycode?: string
  }
}

// things on the map that nobody plans a trip to
const NOT_PLACES = ['highway:bus_stop', 'highway:platform', 'highway:service', 'public_transport:platform', 'public_transport:stop_position',
  'amenity:parking', 'amenity:parking_entrance', 'amenity:atm', 'amenity:toilets', 'emergency']

const KINDS: Record<string, string> = {
  place_of_worship: 'Church or temple', aerodrome: 'Airport', terminal: 'Terminal', attraction: 'Attraction', viewpoint: 'Viewpoint',
  mall: 'Mall', peak: 'Mountain', administrative: 'Area', guest_house: 'Guest house', fast_food: 'Fast food', nature_reserve: 'Nature reserve',
}

function kindOf(key: string, value: string): string {
  if (KINDS[value]) return KINDS[value]
  if (key === 'highway') return 'Street'
  if (key === 'building') return 'Building'
  if (key === 'landuse') return 'Area'
  const word = value === 'yes' ? key : value
  return (word[0].toUpperCase() + word.slice(1)).replace(/_/g, ' ')
}

function kindIcon(key: string, value: string): IconName {
  if (/hotel|hostel|motel|guest_house|apartment|chalet|resort|camp/.test(value)) return 'bed'
  if (/restaurant|fast_food|food_court|bakery/.test(value)) return 'bread'
  if (value === 'cafe') return 'coffee'
  if (/^(bar|pub|nightclub)$/.test(value)) return 'cocktail'
  if (/beach/.test(value)) return 'umbrella'
  if (/ferry|marina|harbour/.test(value)) return 'boat'
  if (key === 'waterway' || key === 'water' || /water|bay|spring/.test(value)) return 'waves'
  if (key === 'shop') return 'bag'
  if (/park|forest|wood|nature_reserve|garden/.test(value)) return 'palm'
  if (key === 'tourism' || key === 'historic') return 'camera'
  if (key === 'place' || key === 'highway' || key === 'boundary') return 'map'
  if (key === 'building' || key === 'amenity' || key === 'office') return 'home'
  return 'pin'
}

function photonSpot({ geometry, properties: p }: PhotonPlace): Spot {
  const street = p.street && uniq([p.housenumber, p.street]).join(' ')
  const name = p.name ?? street ?? p.city ?? ''
  const abroad = p.countrycode !== 'PH' ? p.country : undefined
  const area = [p.city ?? p.county ?? p.district, p.state, abroad]
  return {
    address: uniq([name, ...area]).join(', '),
    region: p.state ?? p.county ?? p.city ?? p.country ?? '',
    coords: { lat: round6(geometry.coordinates[1]), lng: round6(geometry.coordinates[0]) },
    name, kind: kindOf(p.osm_key, p.osm_value), icon: kindIcon(p.osm_key, p.osm_value),
    detail: uniq([street, ...area]).filter((x) => x !== name).join(', '),
  }
}

const searched = new Map<string, Promise<Spot[]>>()
/** Landmarks, buildings, businesses, streets and towns matching `q`, Philippine ones first. */
function photon(q: string): Promise<Spot[]> {
  const key = q.trim().toLowerCase()
  const before = searched.get(key)
  if (before) return before
  const qs = new URLSearchParams({ q: key, limit: '15', lang: 'en', lat: String(PH_CENTER.lat), lon: String(PH_CENTER.lng), zoom: '5' })
  NOT_PLACES.forEach((t) => qs.append('osm_tag', `!${t}`))
  const run = fetch(`https://photon.komoot.io/api/?${qs}`).then(async (res) => {
    if (!res.ok) throw new Error(`Place search failed (${res.status})`)
    const { features } = (await res.json()) as { features: PhotonPlace[] }
    const home = (f: PhotonPlace) => (f.properties.countrycode === 'PH' ? 0 : 1)
    const seen = new Set<string>()
    return [...features].sort((a, b) => home(a) - home(b)).map(photonSpot)
      .filter((s) => { const k = `${s.name}|${s.detail}`; return s.name && !seen.has(k) && seen.add(k) }).slice(0, 7)
  })
  searched.set(key, run)
  run.catch(() => searched.delete(key)) // try again next time
  return run
}

async function searchPlaces(q: string): Promise<Spot[]> {
  const found = await photon(q).catch(() => [])
  if (found.length) return found
  return ((await nominatim('search', { q, limit: '5' })) as NominatimPlace[]).map(toSpot)
}

async function addressAt(c: LatLng): Promise<Spot | null> {
  const p = (await nominatim('reverse', { lat: String(c.lat), lon: String(c.lng), zoom: '16' })) as NominatimPlace & { error?: string }
  return p.error ? null : { ...toSpot(p), coords: c }
}

// ---- Map style -------------------------------------------------------------
//
// We fetch OpenFreeMap's "Liberty" style once and build Tara's version of it:
// terrain, hill shading, a tree texture on forests, warm 3D buildings, and light
// and sky that follow the sun. In dark mode the same style is recoloured for
// night, so 3D buildings, terrain and trees are kept. Switching modes swaps the
// style in place (MapLibre only applies what changed).

let base: Promise<StyleSpecification> | null = null
function baseStyle() {
  base ??= fetch(STYLE)
    .then((r) => { if (!r.ok) throw new Error(`Map style failed (${r.status})`); return r.json() as Promise<StyleSpecification> })
    .catch((err) => { base = null; throw err }) // try again next time
  return base
}

// -- colour helpers (for the dark recolour)

const probe = document.createElement('canvas').getContext('2d')!
const COLOR_RE = /^\s*(#|rgba?\(|hsla?\(|white$|black$)/i

function parseColor(s: string): [number, number, number, number] | null {
  if (!COLOR_RE.test(s)) return null
  probe.fillStyle = '#010203'
  probe.fillStyle = s
  const v = String(probe.fillStyle)
  if (v === '#010203' && !s.includes('010203')) return null
  if (v.startsWith('#')) return [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16), 1]
  const m = v.match(/[\d.]+/g)
  return m ? [+m[0], +m[1], +m[2], m[3] !== undefined ? +m[3] : 1] : null
}

/** Light colours go dark and dark ones go light, keeping their hue: a night version of the same map. */
function nightColor(s: string) {
  const c = parseColor(s)
  if (!c) return s
  const [r, g, b] = [c[0] / 255, c[1] / 255, c[2] / 255]
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  const hue = d === 0 ? 0 : max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  const L = 0.09 + (1 - l) * 0.8, S = sat * (0.72 - 0.34 * sat) // vivid colours get muted most (water, sand)
  const C = (1 - Math.abs(2 * L - 1)) * S, X = C * (1 - Math.abs((hue % 2) - 1)), m = L - C / 2
  const [r1, g1, b1] = hue < 1 ? [C, X, 0] : hue < 2 ? [X, C, 0] : hue < 3 ? [0, C, X] : hue < 4 ? [0, X, C] : hue < 5 ? [X, 0, C] : [C, 0, X]
  const to = (v: number) => Math.round(Math.min(1, Math.max(0, v + m)) * 255)
  return `rgba(${to(r1)}, ${to(g1)}, ${to(b1)}, ${c[3]})`
}

/** Recolour every colour inside a paint value, including inside expressions. */
function recolor(v: unknown): unknown {
  if (typeof v === 'string') return nightColor(v)
  if (Array.isArray(v)) return v.map(recolor)
  if (v && typeof v === 'object' && 'stops' in v) {
    const f = v as { stops: [unknown, unknown][] }
    return { ...f, stops: f.stops.map(([z, c]) => [z, recolor(c)]) }
  }
  return v
}

// -- sun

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
function sunLook(at: LatLng, dark: boolean): { light: LightSpecification; sky: SkySpecification } {
  const { azimuth, altitude } = sunAt(new Date(), at.lat, at.lng)
  const phase = altitude < -6 ? 'night' : altitude < 12 ? 'golden' : 'day'
  const look = (dark ? {
    day: { light: '#fff1d6', intensity: 0.3, sky: '#1d2b44', horizon: '#3d4660', fog: '#24231f' },
    golden: { light: '#ffcf9a', intensity: 0.32, sky: '#2a2c48', horizon: '#6b4d47', fog: '#2a2420' },
    night: { light: '#c9d2ff', intensity: 0.25, sky: '#0e1528', horizon: '#26304a', fog: '#1b1c22' },
  } : {
    day: { light: '#fff3dc', intensity: 0.4, sky: '#7cbcf0', horizon: '#e9f4fb', fog: '#eef2ee' },
    golden: { light: '#ffdcb0', intensity: 0.42, sky: '#88a9d8', horizon: '#ffd09a', fog: '#f8e2c6' },
    night: { light: '#e4e7ff', intensity: 0.32, sky: '#253a63', horizon: '#7f8db5', fog: '#c9cfe0' },
  })[phase]
  // the light sits where the sun is (at night, a soft moonlight from above)
  const polar = phase === 'night' ? 40 : Math.min(80, Math.max(15, 90 - altitude))
  return {
    light: { anchor: 'map', position: [1.3, phase === 'night' ? 200 : azimuth, polar], color: look.light, intensity: look.intensity },
    sky: {
      'sky-color': look.sky, 'horizon-color': look.horizon, 'fog-color': look.fog,
      'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.7, 'atmosphere-blend': 0,
    },
  }
}

function applySun(map: MapLibre, dark: boolean) {
  const c = map.getCenter()
  const { light, sky } = sunLook({ lat: c.lat, lng: c.lng }, dark)
  map.setLight(light)
  map.setSky(sky)
}

// -- Tara's style

const BUILDINGS = {
  light: ['#f3ead8', '#e9d9b8', '#dcc497', '#cbae7c'],
  dark: ['#3a362e', '#433d33', '#4d4537', '#584e3d'],
}

function taraStyle(from: StyleSpecification, dark: boolean, at: LatLng): StyleSpecification {
  const s = structuredClone(from)
  const height: ExpressionSpecification = ['coalesce', ['get', 'render_height'], 0]
  const layers: LayerSpecification[] = s.layers.map((layer) => {
    const l = { ...layer, paint: { ...(layer as { paint?: Record<string, unknown> }).paint } } as LayerSpecification & { paint: Record<string, unknown> }
    if (dark) {
      for (const k of Object.keys(l.paint)) if (k.includes('color')) l.paint[k] = recolor(l.paint[k])
      if (l.type === 'raster') { l.paint['raster-brightness-max'] = 0.35; l.paint['raster-saturation'] = -0.4 }
      // the style's own textures (wetland etc.) are light images that can't be recoloured; just fade them
      if (l.type === 'fill' && 'fill-pattern' in l.paint) l.paint['fill-opacity'] = 0.15
    }
    if (l.id === 'building-3d') {
      // walls with windows (lit at random in dark mode); the vertical gradient darkens the base like a soft ground shadow
      delete l.paint['fill-extrusion-color']
      l.paint['fill-extrusion-pattern'] = dark ? 'tara-windows-dark' : 'tara-windows'
      l.paint['fill-extrusion-opacity'] = 1
      l.paint['fill-extrusion-vertical-gradient'] = true
    }
    if (l.id === 'building') l.paint['fill-color'] = dark ? '#2a2720' : '#ece2cc'
    return l
  })

  // Forests: a tree texture draped over the terrain. (Raised canopy would be one flat slab
  // per forest, which flattens hills, so the trees are painted onto the ground instead.)
  const trees: LayerSpecification = {
    id: 'tree-canopy', type: 'fill', source: 'openmaptiles', 'source-layer': 'landcover', minzoom: 12,
    filter: ['==', ['get', 'class'], 'wood'],
    paint: { 'fill-pattern': dark ? 'tara-trees-dark' : 'tara-trees', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 12, 0, 13.5, dark ? 0.75 : 0.9] },
  }
  // hill shading under the labels and buildings
  const hillshade: LayerSpecification = {
    id: 'hillshade', type: 'hillshade', source: 'hillshade',
    paint: dark
      ? { 'hillshade-exaggeration': 0.45, 'hillshade-shadow-color': '#000000', 'hillshade-highlight-color': 'rgba(255, 240, 210, 0.12)' }
      : { 'hillshade-exaggeration': 0.35, 'hillshade-shadow-color': '#5a4a20' },
  }
  // The window texture would also cover rooftops, so each building gets a thin plain roof on top:
  // warm, a shade darker on taller buildings.
  const [a, b, c, d] = BUILDINGS[dark ? 'dark' : 'light']
  const roofs: LayerSpecification = {
    id: 'building-roof', type: 'fill-extrusion', source: 'openmaptiles', 'source-layer': 'building', minzoom: 14,
    filter: ['!', ['has', 'hide_3d']],
    paint: {
      'fill-extrusion-color': ['interpolate', ['linear'], height, 0, a, 15, b, 40, c, 100, d],
      'fill-extrusion-base': height,
      'fill-extrusion-height': ['+', height, 0.4],
      'fill-extrusion-vertical-gradient': false,
    },
  }
  // Individual trees: sprites standing in woods and parks near where you're looking
  // (positions are filled in by updateTrees; the map data has areas, not single trees).
  const treeSprites: LayerSpecification = {
    id: 'tree-sprites', type: 'symbol', source: 'tara-tree-points', minzoom: 15,
    layout: {
      'icon-image': dark ? 'tara-tree-dark' : 'tara-tree', 'icon-anchor': 'bottom',
      'icon-size': ['interpolate', ['linear'], ['zoom'], 15, ['*', 0.45, ['get', 's']], 17, ['*', 0.9, ['get', 's']], 19, ['*', 1.6, ['get', 's']]],
      'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-pitch-alignment': 'viewport', 'symbol-z-order': 'viewport-y',
    },
    paint: { 'icon-opacity': ['interpolate', ['linear'], ['zoom'], 15, 0, 15.6, 1] },
  }
  const extra: Record<string, LayerSpecification[]> = { tree: [trees], hill: [hillshade], b3d: [roofs] }
  const roadClasses = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service']
  if (dark) {
    // Street lights: a warm glow along streets, and pools of light spaced along them up close.
    extra.glow = [{
      id: 'street-glow', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation', minzoom: 12,
      filter: ['match', ['get', 'class'], roadClasses, true, false],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#ffb24d',
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 12, 0, 14, 0.22, 17, 0.3],
        'line-width': ['interpolate', ['exponential', 2], ['zoom'], 12, 3, 18, 110],
        'line-blur': ['interpolate', ['exponential', 2], ['zoom'], 12, 3, 18, 90],
      },
    }, {
      id: 'street-lamps', type: 'symbol', source: 'openmaptiles', 'source-layer': 'transportation', minzoom: 15,
      filter: ['match', ['get', 'class'], roadClasses.slice(1), true, false],
      layout: {
        'symbol-placement': 'line', 'symbol-spacing': ['interpolate', ['linear'], ['zoom'], 15, 40, 18, 90],
        'icon-image': 'tara-lamp', 'icon-size': ['interpolate', ['exponential', 2], ['zoom'], 15, 0.35, 18, 2.2],
        'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-pitch-alignment': 'map', 'icon-rotation-alignment': 'map',
      },
      paint: { 'icon-opacity': ['interpolate', ['linear'], ['zoom'], 15, 0, 15.5, 0.9] },
    }]
  }
  const indexOf = (match: (l: LayerSpecification) => boolean) => { const i = layers.findIndex(match); return i < 0 ? layers.length : i }
  // hill shading goes under the roads; forests, street lights and trees under the buildings
  layers.splice(indexOf((l) => (l as { 'source-layer'?: string })['source-layer'] === 'transportation'), 0, ...extra.hill)
  layers.splice(indexOf((l) => l.id === 'building'), 0, ...extra.tree, ...(extra.glow ?? []))
  layers.splice(indexOf((l) => l.id === 'building-3d'), 0, treeSprites)
  layers.splice(indexOf((l) => l.id === 'building-3d') + 1, 0, ...extra.b3d)

  const dem = { type: 'raster-dem' as const, tiles: [TERRAIN_TILES], tileSize: 256, maxzoom: 14, encoding: 'terrarium' as const }
  const { light, sky } = sunLook(at, dark)
  return {
    ...s, layers, light, sky,
    sources: {
      ...s.sources, terrain: { ...dem, attribution: TERRAIN_CREDIT }, hillshade: dem, // hillshade gets its own copy, as MapLibre recommends
      'tara-tree-points': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    },
    terrain: { source: 'terrain', exaggeration: 1.5 },
  }
}

const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  return c.getContext('2d')!
}

/** Seeded random, so textures come out the same every time. */
const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 }

/** A wall with a grid of windows: glass in light mode; a random mix of lit and dark windows at night. */
function windowTexture(dark: boolean) {
  // 128px at pixel ratio 2: windows about twice the size of a 64px tile, with 16 different ones before it repeats
  const size = 128, rows = 4, cols = 4, g = canvas(size, size), rand = seeded(dark ? 7 : 3)
  g.fillStyle = dark ? '#3b362d' : '#efe3c9'
  g.fillRect(0, 0, size, size)
  const cw = size / cols, rh = size / rows
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = c * cw + cw * 0.22, y = r * rh + rh * 0.2, w = cw * 0.56, h = rh * 0.55
    if (dark) {
      const lit = rand() < 0.42
      g.fillStyle = lit ? (rand() < 0.5 ? '#ffd27a' : '#ffe6a8') : '#1c1a16'
      g.fillRect(x, y, w, h)
      if (lit) { g.fillStyle = 'rgba(255, 190, 90, .25)'; g.fillRect(x - 2, y - 2, w + 4, h + 4) }
    } else {
      g.fillStyle = '#9fb4c4'
      g.fillRect(x, y, w, h)
      g.fillStyle = 'rgba(255, 255, 255, .45)' // a little sky reflection
      g.fillRect(x, y, w * 0.4, h * 0.45)
    }
  }
  return g.getImageData(0, 0, size, size)
}

/** A soft round pool of warm light, for street lamps. */
function lampGlow() {
  const size = 64, g = canvas(size, size)
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  grad.addColorStop(0, 'rgba(255, 244, 214, 1)')
  grad.addColorStop(0.12, 'rgba(255, 214, 140, .95)')
  grad.addColorStop(0.4, 'rgba(255, 178, 77, .35)')
  grad.addColorStop(1, 'rgba(255, 160, 60, 0)')
  g.fillStyle = grad
  g.fillRect(0, 0, size, size)
  return g.getImageData(0, 0, size, size)
}

/** One little tree: trunk, a round layered crown lit from the top-left, and a shadow at its foot. */
function treeSprite(dark: boolean) {
  const w = 40, h = 56, g = canvas(w, h)
  const [lightTop, crownEdge, trunk] = dark ? ['#5f8a4c', '#22381c', '#3a2a1c'] : ['#9ed27a', '#3f7a30', '#7a5a3a']
  g.fillStyle = 'rgba(0, 0, 0, .25)'
  g.beginPath(); g.ellipse(w / 2, h - 4, 11, 3.5, 0, 0, Math.PI * 2); g.fill()
  g.fillStyle = trunk
  g.fillRect(w / 2 - 2.5, h - 22, 5, 19)
  for (const [x, y, r] of [[w / 2 - 7, 26, 11], [w / 2 + 7, 27, 10], [w / 2, 17, 13]]) {
    const fill = g.createRadialGradient(x - r / 3, y - r / 3, r / 6, x, y, r)
    fill.addColorStop(0, lightTop); fill.addColorStop(1, crownEdge)
    g.fillStyle = fill
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill()
  }
  return g.getImageData(0, 0, w, h)
}

/** A seamless tile of little round treetops, lit from the top-left, drawn in the browser. */
function treeTexture(dark: boolean) {
  const size = 48
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  const [ground, shade, top, edge] = dark ? ['#1f2b1a', 'rgba(0, 0, 0, .45)', '#4d7340', '#263f20'] : ['#9cc483', 'rgba(40, 70, 30, .35)', '#8fc46e', '#4f8a3c']
  g.fillStyle = ground
  g.fillRect(0, 0, size, size)
  // [x, y, radius]: staggered so the repeat isn't obvious; trees crossing an edge are drawn on both sides
  const trees: [number, number, number][] = [[10, 11, 8], [33, 8, 7], [22, 27, 9], [44, 30, 7], [6, 38, 7], [31, 44, 8]]
  for (const [x, y, r] of trees) {
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      const cx = x + dx, cy = y + dy
      if (cx + r + 3 < 0 || cx - r > size || cy + r + 3 < 0 || cy - r > size) continue
      g.fillStyle = shade // shadow, down-right
      g.beginPath(); g.arc(cx + 2.5, cy + 2.5, r, 0, Math.PI * 2); g.fill()
      const fill = g.createRadialGradient(cx - r / 3, cy - r / 3, r / 5, cx, cy, r)
      fill.addColorStop(0, top); fill.addColorStop(1, edge)
      g.fillStyle = fill
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill()
    }
  }
  return g.getImageData(0, 0, size, size)
}

// ---- Individual trees ------------------------------------------------------

type Ring = number[][]

function inRing(x: number, y: number, ring: Ring) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
const inPolygon = (x: number, y: number, rings: Ring[]) => inRing(x, y, rings[0]) && !rings.slice(1).some((hole) => inRing(x, y, hole))

/** Same answer for the same cell every time, so trees don't jump when you pan. */
const cellRandom = (i: number, j: number, k: number) => { const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v) }

const MAX_TREES = 3000
const lastTrees = new WeakMap<MapLibre, string>()

/**
 * Plant trees in the woods and parks around the middle of the view: one per cell of a fixed
 * world grid, nudged a little at random and with some cells left empty so it looks natural.
 */
function updateTrees(map: MapLibre, force = false) {
  const source = map.getSource('tara-tree-points') as GeoJSONSource | undefined
  if (!source) return
  const z = map.getZoom()
  const step = z >= 18 ? 0.00007 : z >= 17 ? 0.0001 : z >= 16 ? 0.00016 : 0.00026 // degrees; roughly 8–30 m
  const c = map.getCenter(), b = map.getBounds()
  // only near the middle: far-off trees would be specks anyway, and this keeps the count down
  const reach = 0.004 * 2 ** (16 - z)
  const box = { w: Math.max(b.getWest(), c.lng - reach), e: Math.min(b.getEast(), c.lng + reach), s: Math.max(b.getSouth(), c.lat - reach), n: Math.min(b.getNorth(), c.lat + reach) }
  const key = z < 15 ? 'off' : [step, Math.round(box.w / step), Math.round(box.s / step), Math.round(box.e / step), Math.round(box.n / step)].join(':')
  if (!force && lastTrees.get(map) === key) return
  lastTrees.set(map, key)
  if (z < 15) { source.setData({ type: 'FeatureCollection', features: [] }); return }

  const areas = [
    ...map.querySourceFeatures('openmaptiles', { sourceLayer: 'landcover', filter: ['==', ['get', 'class'], 'wood'] }),
    // town parks only: nature reserves can include sea and beaches
    ...map.querySourceFeatures('openmaptiles', { sourceLayer: 'park', filter: ['==', ['get', 'class'], 'park'] }),
  ]
  const planted = new Set<string>()
  const features: { type: 'Feature'; properties: { s: number }; geometry: { type: 'Point'; coordinates: number[] } }[] = []
  let tries = 0
  for (const area of areas) {
    const g = area.geometry
    const polygons = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []
    for (const rings of polygons) {
      let w = Infinity, e = -Infinity, s = Infinity, n = -Infinity
      for (const [x, y] of rings[0]) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y) }
      w = Math.max(w, box.w); e = Math.min(e, box.e); s = Math.max(s, box.s); n = Math.min(n, box.n)
      if (w > e || s > n) continue
      for (let i = Math.floor(w / step); i <= Math.ceil(e / step); i++) {
        for (let j = Math.floor(s / step); j <= Math.ceil(n / step); j++) {
          if (features.length >= MAX_TREES || ++tries > 120_000) break
          const id = `${i}:${j}`
          if (planted.has(id) || cellRandom(i, j, 3) < 0.22) continue // leave some gaps
          const x = (i + 0.1 + 0.8 * cellRandom(i, j, 1)) * step, y = (j + 0.1 + 0.8 * cellRandom(i, j, 2)) * step
          if (!inPolygon(x, y, rings)) continue
          planted.add(id)
          features.push({ type: 'Feature', properties: { s: 0.75 + 0.5 * cellRandom(i, j, 4) }, geometry: { type: 'Point', coordinates: [x, y] } })
        }
      }
    }
  }
  source.setData({ type: 'FeatureCollection', features })
}

// ---- MapLibre hook ---------------------------------------------------------

type Status = 'loading' | 'ready' | 'failed'

/** A MapLibre map in `el`, in Tara's style, following light/dark mode. */
function useMapLibre(el: React.RefObject<HTMLDivElement | null>, options: Omit<MapOptions, 'container' | 'style'>, { zoomButtons = true } = {}) {
  const [map, setMap] = useState<MapLibre | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const { theme } = useTheme()
  const dark = theme === 'dark'
  const darkRef = useRef(dark)
  const opts = useRef({ ...options, zoomButtons }) // first render's options; the map is built once

  useEffect(() => {
    const box = el.current
    if (!box) return
    let m: MapLibre | undefined, cancelled = false, sunTimer: ReturnType<typeof setInterval> | undefined
    const ro = new ResizeObserver(() => m?.resize())
    baseStyle().then((style) => {
      if (cancelled) return
      const { zoomButtons: showZoom, ...mapOptions } = opts.current
      const center = mapOptions.center as [number, number] | undefined
      const at = center ? { lng: center[0], lat: center[1] } : PH_CENTER
      try {
        m = new MapLibre({
          container: box, style: taraStyle(style, darkRef.current, at), center: [PH_CENTER.lng, PH_CENTER.lat], zoom: 4.5,
          maxPitch: 75, attributionControl: { compact: true }, ...mapOptions,
        })
      } catch (err) {
        // no WebGL (very old phones, some locked-down browsers)
        console.error(err); setStatus('failed'); return
      }
      const mm = m
      mm.addControl(new NavigationControl({ visualizePitch: true, showCompass: true, showZoom }), 'bottom-right')
      // Our tree textures are made on request; the free style also names a few shop/POI icons
      // its sprite doesn't have, which we draw as nothing instead of warning.
      mm.setMissingStyleImageResolver((id) => {
        if (mm.hasImage(id)) return
        const dark = id.endsWith('-dark')
        const made = id.startsWith('tara-trees') ? treeTexture(dark)
          : id.startsWith('tara-windows') ? windowTexture(dark)
          : id.startsWith('tara-tree') ? treeSprite(dark)
          : id === 'tara-lamp' ? lampGlow()
          : null
        if (made) mm.addImage(id, made, { pixelRatio: 2 })
        else mm.addImage(id, { width: 1, height: 1, data: new Uint8Array(4) })
      })
      mm.on('load', () => {
        sunTimer = setInterval(() => applySun(mm, darkRef.current), 10 * 60_000) // follow the sun while the page is open
        mm.on('moveend', () => applySun(mm, darkRef.current)) // and when flying somewhere else
        // trees once the tiles around the new view have loaded
        mm.on('idle', () => updateTrees(mm))
        setStatus('ready')
      })
      mm.on('error', (e) => console.warn('map:', e.error?.message ?? e))
      ro.observe(box)
      setMap(mm)
    }).catch((err) => { console.error(err); if (!cancelled) setStatus('failed') })
    return () => { cancelled = true; clearInterval(sunTimer); ro.disconnect(); m?.remove(); setMap(null) }
  }, [el])

  // Light ↔ dark: swap in the other version of the style.
  useEffect(() => {
    if (darkRef.current === dark) return
    darkRef.current = dark
    if (!map) return
    const c = map.getCenter()
    baseStyle().then((style) => {
      map.setStyle(taraStyle(style, dark, { lat: c.lat, lng: c.lng }), { diff: true })
      map.once('idle', () => updateTrees(map, true)) // the new style starts with no trees
    }).catch(console.error)
  }, [map, dark])

  return { map, status }
}

function pinElement(name?: string, kind: 'place' | 'trip' = 'place') {
  const el = document.createElement('div')
  el.className = `tara-pin is-${kind}`
  el.innerHTML = `<div class="tara-pin-drop"><svg width="34" height="42" viewBox="0 0 34 42" aria-hidden="true">
      <path d="M17 1C8.2 1 1 8 1 16.6 1 28 17 41 17 41s16-13 16-24.4C33 8 25.8 1 17 1z" fill="${kind === 'trip' ? '#E2603F' : '#EBB923'}" stroke="#fff" stroke-width="2"/>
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
      The map couldn’t load. Check your connection; some older browsers can’t show 3D maps.
    </div>
  )
}

/** Small round buttons floating on the map. */
function MapButton({ label, onClick, children, active }: { label: string; onClick: () => void; children: React.ReactNode; active?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} aria-pressed={active}
      className={`press-deep grid place-items-center size-9 rounded-full shadow-card text-[11px] font-bold ${active ? 'bg-brand text-black' : 'bg-paper text-brand hover:bg-cream'}`}>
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
          className="h-9 px-3 grid place-items-center rounded-full bg-paper shadow-card text-[10px] font-medium text-brand hover:bg-cream">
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
export function LocationPicker({ label, placeholder, emptyHint, pinnedHint, address, coords, onChange, suggestions, autoPin = false }: {
  /** pin whatever was typed on leaving the box, without pressing search */
  autoPin?: boolean
  /** names the search box for screen readers */
  label: string
  placeholder: string
  /** the line under the map, before and after there's a pin */
  emptyHint: string
  pinnedHint: string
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
  const listRef = useRef<HTMLUListElement>(null)
  const [results, setResults] = useState<Spot[] | null>(null)
  const [pinned, setPinned] = useState(false) // the list holds alternatives to a pin already dropped
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const onChangeRef = useRef(onChange)
  const addressRef = useRef(address)
  useEffect(() => { onChangeRef.current = onChange; addressRef.current = address })

  const unsearched = useRef(false) // typed since the last search
  const byHand = useRef(false) // the pin was placed on the map, so typing only renames it
  const turn = useRef(0) // bumped by typing or pinning, so a slow search can't undo it

  const typing = useRef<number | undefined>(undefined)
  useEffect(() => () => clearTimeout(typing.current), [])

  // List matches while typing, once there's a pause.
  const suggest = (text: string) => {
    clearTimeout(typing.current)
    const q = text.trim(), mine = turn.current
    if (q.length < 3) { setResults(null); return }
    const stays = (suggestions ?? []).filter((s) => `${s.label} ${s.address}`.toLowerCase().includes(q.toLowerCase()))
      .map((s): Spot => ({ address: s.address, region: '', coords: s.coords, name: s.label, kind: 'On Tara', detail: s.address, icon: 'bed' }))
    typing.current = window.setTimeout(async () => {
      const found = [...stays, ...(await photon(q).catch(() => []))]
      if (turn.current !== mine) return
      setPinned(false); setResults(found.length ? found : null)
    }, 350)
  }

  // Drop a pin somewhere and look up its address.
  const pinAt = useRef(async (_c: LatLng, _fly?: boolean) => {})
  useEffect(() => {
    pinAt.current = async (c, fly) => {
      if (!map) return
      const mine = ++turn.current
      byHand.current = true; unsearched.current = false; setResults(null)
      if (fly) map.flyTo({ center: [c.lng, c.lat], zoom: 16, pitch: map.getPitch() })
      onChangeRef.current({ address: addressRef.current, coords: c }) // pin first, address when it arrives
      setStatus('Finding the address…')
      try {
        const spot = await addressAt(c)
        if (turn.current !== mine) return
        onChangeRef.current(spot ? { address: spot.address, region: spot.region, coords: c } : { address: `${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}`, coords: c })
        setStatus(null)
      } catch {
        if (turn.current !== mine) return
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
    const q = address.trim(), mine = ++turn.current
    unsearched.current = false
    if (q.length < 3) { setStatus('Type a place, then search'); return }
    const known = suggestions?.find((s) => s.address.toLowerCase() === q.toLowerCase())
    if (known) { choose({ address: known.address, region: '', coords: known.coords }); return }
    setBusy(true); setStatus(null); setResults(null); setPinned(false)
    try {
      const found = await searchPlaces(q)
      if (turn.current !== mine) return
      if (!found.length) setStatus('No places found. Try fewer words, or tap the map to pin it.')
      else if (found.length === 1) choose(found[0])
      else if (autoPin) { choose(found[0]); setPinned(true); setResults(found.slice(1)) }
      else setResults(found)
    } catch { if (turn.current === mine) setStatus('Couldn’t search right now. Tap the map to pin it instead.') }
    finally { setBusy(false) }
  }

  const choose = (s: Spot) => {
    turn.current++; byHand.current = false; unsearched.current = false
    setResults(null); setStatus(null)
    onChange({ address: s.address, region: s.region || undefined, coords: s.coords })
    map?.flyTo({ center: [s.coords.lng, s.coords.lat], zoom: 16, pitch: map.getPitch() })
  }

  const locate = () => { if (map) locateOn(map, dot, setStatus, (c) => pinAt.current(c, true)) }

  return (
    <div className="space-y-2">
      <div className="flex h-8 rounded-[6px] border border-brand overflow-hidden focus-within:ring-2 focus-within:ring-brand/30">
        <input aria-label={label} placeholder={placeholder} value={address} autoComplete="off"
          onChange={(e) => {
            const v = e.target.value
            const known = suggestions?.find((s) => s.address === v)
            // The old pin doesn't match the new words: drop it until they've been looked up.
            const repin = autoPin && !byHand.current
            turn.current++; unsearched.current = !known
            onChange(known ? { address: v, region: '', coords: known.coords } : { address: v, region: '', coords: repin ? undefined : coords })
            if (known) setResults(null)
            suggest(known ? '' : v)
            // typing only changes the words; say how to bring the pin along
            setStatus(known || !v.trim() ? null : repin ? 'The pin drops here when you finish typing.' : coords ? 'Pick a result to move the pin there too.' : 'Pick a result to pin it on the map.')
          }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); search() } }}
          onBlur={(e) => {
            if (listRef.current?.contains(e.relatedTarget)) return // tabbing into the results
            if (autoPin && unsearched.current && !byHand.current && address.trim().length >= 3) search()
          }}
          className="flex-1 min-w-0 px-2.5 text-[10px] outline-none placeholder:text-brand/80" />
        <button type="button" onClick={search} aria-label="Search the map" disabled={busy}
          className="press-deep grid place-items-center w-9 bg-brand text-white disabled:opacity-60">
          {busy ? <span className="size-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin" /> : <Icon name="search" size={15} />}
        </button>
      </div>

      {results && (
        // keep the box focused while a result is pressed, so leaving it doesn't pin something else first
        <ul ref={listRef} onMouseDown={(e) => e.preventDefault()} aria-label="Places found"
          className="max-h-[260px] overflow-y-auto rounded-[6px] border border-line bg-paper divide-y divide-line animate-fade-in">
          {pinned && <li className="px-2.5 py-1.5 text-[9px] text-muted">Not the right one? Pick another:</li>}
          {results.map((r) => (
            <li key={`${r.name} ${r.coords.lat},${r.coords.lng}`}>
              <button type="button" onClick={() => choose(r)} className="w-full flex items-start gap-2 px-2.5 py-2 text-left text-[10px] hover:bg-cream">
                <Icon name={r.icon ?? 'map'} size={14} className="text-brand shrink-0 mt-px" />
                <span className="min-w-0">
                  <span className="block font-medium">{r.name ?? r.address}</span>
                  {r.kind && <span className="block text-[9px] text-muted">{r.kind}{r.detail && <> &middot; {r.detail}</>}</span>}
                </span>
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
            className="press-deep flex items-center gap-1 h-9 px-3 rounded-full bg-paper shadow-card text-[10px] font-medium text-brand hover:bg-cream">
            <Icon name="locate" size={13} />Use my location
          </button>
        </div>
        {!coords && mapStatus !== 'failed' && (
          <span className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-[2] px-2.5 py-1 rounded-full bg-black/75 text-white text-[9px] whitespace-nowrap">
            Tap the map to drop a pin
          </span>
        )}
      </div>
      <p className={`text-[8px] ${status ? 'text-ink' : 'text-muted'}`} aria-live="polite">
        {status ?? (coords ? pinnedHint : emptyHint)}
      </p>
    </div>
  )
}

// ---- Explore ---------------------------------------------------------------

/** a pin on the Explore map: a place to stay, or a trip someone is hosting */
const boundsOf = (pins: MapPlace[]) => pins.length ? pins.reduce((b, p) => b.extend([p.coords.lng, p.coords.lat]), new LngLatBounds()) : undefined
// room around the pins for their labels and the map buttons
const FIT = { padding: { top: 70, bottom: 50, left: 90, right: 90 }, maxZoom: 15 }

export type MapPlace = { id: string; name: string; coords: LatLng; kind?: 'place' | 'trip' }

/**
 * The Explore map: every place and trip as a labelled pin on a tilted 3D map. Selecting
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
  const { map, status } = useMapLibre(ref, { bounds: boundsOf(places), fitBoundsOptions: FIT, pitch: 0 })
  const tilt = useTilt(map, false)
  const markers = useRef(new Map<string, Marker>())
  const dot = useRef<Marker | null>(null)
  const onSelectRef = useRef(onSelect)
  useEffect(() => { onSelectRef.current = onSelect })
  const [say, setSay] = useState<string | null>(null)

  // Once the map is in, tilt into 3D (unless a place is already open, which flies there instead).
  const selectedRef = useRef(selectedId)
  const placesRef = useRef(places)
  useEffect(() => { selectedRef.current = selectedId; placesRef.current = places })
  useEffect(() => {
    if (!map || status !== 'ready' || selectedRef.current) return
    const b = boundsOf(placesRef.current)
    if (b) map.fitBounds(b, { ...FIT, pitch: TILT, bearing: -15, duration: 1400 })
    else map.easeTo({ pitch: TILT, bearing: -15, duration: 1400 })
  }, [map, status])

  const key = places.map((p) => `${p.id}@${p.coords.lat},${p.coords.lng}`).join('|')
  useEffect(() => {
    if (!map) return
    const all = markers.current
    places.forEach((p, i) => {
      const el = pinElement(p.name, p.kind)
      el.style.setProperty('--drop-delay', `${120 + i * 90}ms`)
      el.setAttribute('role', 'button'); el.setAttribute('aria-label', p.name); el.tabIndex = 0
      el.addEventListener('click', (e) => { e.stopPropagation(); onSelectRef.current(p.id) })
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter') onSelectRef.current(p.id) })
      all.set(p.id, new Marker({ element: el, anchor: 'bottom' }).setLngLat([p.coords.lng, p.coords.lat]).addTo(map))
    })
    return () => { all.forEach((m) => m.remove()); all.clear() }
  }, [map, key]) // eslint-disable-line react-hooks/exhaustive-deps

  // Trips load after the map is built: take them into view as they arrive, until the user moves the map.
  const touched = useRef(false)
  useEffect(() => {
    if (!map) return
    const mark = (e: { originalEvent?: unknown }) => { if (e.originalEvent) touched.current = true }
    map.on('movestart', mark)
    return () => { map.off('movestart', mark) }
  }, [map])
  const seenKey = useRef(key)
  useEffect(() => {
    if (!map || status !== 'ready' || key === seenKey.current) return
    seenKey.current = key
    const b = boundsOf(places)
    if (touched.current || selectedRef.current || !b) return
    map.fitBounds(b, { ...FIT, pitch: TILT, bearing: -15, duration: 1200 })
  }, [map, status, key]) // eslint-disable-line react-hooks/exhaustive-deps

  // Zoomed out, the places in one town pile up: drop their labels until closer in.
  useEffect(() => {
    if (!map) return
    const box = map.getContainer()
    const check = () => box.classList.toggle('is-far', map.getZoom() < 12)
    check(); map.on('zoom', check)
    return () => { map.off('zoom', check) }
  }, [map])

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
      {say && <p className="absolute right-14 top-4 z-[2] px-2.5 py-1 rounded-full bg-black/80 text-white text-[10px]">{say}</p>}
    </div>
  )
}
