import { lazy, Suspense, type ComponentProps } from 'react'
import type * as Maps from './Map'

// The 3D map library is large (~260 KB gzipped), so it's only downloaded when a
// page actually shows a map. These wrappers take the same props as ./Map.

const load = () => import('./Map')
const LazyExplore = lazy(() => load().then((m) => ({ default: m.ExploreMap })))
const LazyView = lazy(() => load().then((m) => ({ default: m.MapView })))
const LazyPicker = lazy(() => load().then((m) => ({ default: m.LocationPicker })))

const Loading = ({ className = '' }: { className?: string }) => (
  <div className={`grid place-items-center bg-surface text-[10px] text-muted ${className}`}>
    <span className="flex items-center gap-2"><span className="size-3.5 rounded-full border-2 border-brand/30 border-t-brand animate-spin" />Loading map…</span>
  </div>
)

export function ExploreMap(props: ComponentProps<typeof Maps.ExploreMap>) {
  return <Suspense fallback={<Loading className={props.className ?? 'relative'} />}><LazyExplore {...props} /></Suspense>
}

export function MapView(props: ComponentProps<typeof Maps.MapView>) {
  return <Suspense fallback={<Loading className={`rounded-[8px] border border-line ${props.className ?? ''}`} />}><LazyView {...props} /></Suspense>
}

export function LocationPicker(props: ComponentProps<typeof Maps.LocationPicker>) {
  return <Suspense fallback={<Loading className="h-[262px] lg:h-[302px] rounded-[6px] border border-brand" />}><LazyPicker {...props} /></Suspense>
}
