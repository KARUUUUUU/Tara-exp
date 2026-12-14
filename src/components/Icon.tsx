import type { IconName } from '../data'

type Name =
  | IconName
  | 'back' | 'filter' | 'pointer' | 'eye' | 'star' | 'verified' | 'close' | 'chevron-down' | 'chevron-left' | 'chevron-right'
  | 'map' | 'plus' | 'clip' | 'buddy' | 'chat' | 'grid' | 'home' | 'check' | 'logout' | 'edit' | 'trash' | 'search' | 'locate' | 'pin'

const paths: Record<Name, React.ReactNode> = {
  back: <path d="M19 12H5m6-6-6 6 6 6" />,
  filter: <><path d="M7 4v4m0 4v8M12 4v10m0 4v2M17 4v2m0 4v10" /><circle cx="7" cy="10" r="2" /><circle cx="12" cy="16" r="2" /><circle cx="17" cy="8" r="2" /></>,
  pointer: <path d="M3 3l17 7-7 2.5L10.5 20z" fill="currentColor" />,
  eye: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" fill="currentColor" /><circle cx="12" cy="12" r="3.2" fill="white" stroke="none" /></>,
  star: <path d="m12 3 2.8 5.8 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 3 1.1-6.2L3 9.7l6.2-.9z" fill="currentColor" />,
  verified: <><path d="M12 2.5l2.3 1.7 2.9-.1.9 2.7 2.3 1.7-.9 2.7.9 2.7-2.3 1.7-.9 2.7-2.9-.1L12 21.5l-2.3-1.7-2.9.1-.9-2.7-2.3-1.7.9-2.7-.9-2.7 2.3-1.7.9-2.7 2.9.1z" fill="currentColor" stroke="none" /><path d="m8.5 12 2.4 2.4 4.6-4.8" stroke="white" /></>,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  'chevron-down': <path d="m6 9 6 6 6-6" />,
  'chevron-left': <path d="m15 6-6 6 6 6" />,
  'chevron-right': <path d="m9 6 6 6-6 6" />,
  map: <path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20zM9 4v13.5M15 6.5V20" />,
  plus: <path d="M12 5v14M5 12h14" />,
  clip: <path d="m20 11.5-8.2 8.2a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4L15 6.9" />,
  buddy: <><circle cx="9" cy="8" r="3.2" fill="currentColor" stroke="none" /><path d="M3 20c0-3.6 2.7-6 6-6s6 2.4 6 6z" fill="currentColor" stroke="none" /><circle cx="16.5" cy="6.5" r="2.5" fill="currentColor" stroke="none" /><path d="M15 12.4c.5-.2 1-.3 1.6-.3 2.7 0 4.9 2 4.9 5H16" fill="currentColor" stroke="none" /></>,
  chat: <><path d="M3 4h18v12H10l-4 4v-4H3z" fill="currentColor" stroke="none" /><circle cx="8" cy="10" r="1.4" fill="white" stroke="none" /><circle cx="12" cy="10" r="1.4" fill="white" stroke="none" /><circle cx="16" cy="10" r="1.4" fill="white" stroke="none" /></>,
  grid: <><rect x="4" y="4" width="6" height="6" rx="1" fill="currentColor" /><rect x="14" y="4" width="6" height="6" rx="1" fill="currentColor" /><rect x="4" y="14" width="6" height="6" rx="1" fill="currentColor" /><rect x="14" y="14" width="6" height="6" rx="1" fill="currentColor" /></>,
  home: <path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z" fill="currentColor" stroke="none" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  logout: <path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" />,
  edit: <path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" />,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>,
  locate: <><circle cx="12" cy="12" r="6.5" /><circle cx="12" cy="12" r="2" fill="currentColor" /><path d="M12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22" /></>,
  pin: <><path d="M12 21s-7-6.3-7-11.5a7 7 0 0 1 14 0C19 14.7 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />,
  // amenities / highlights
  umbrella: <><path d="M3 12a9 9 0 0 1 18 0z" fill="currentColor" /><path d="M12 12v7a2 2 0 0 0 4 0M2 21h20" /></>,
  palm: <path d="M12 21V10m0 0c-2-3-6-3-8-1m8 1c2-3 6-3 8-1m-8 1c-1-3-4-5-7-5m7 5c1-3 4-5 7-5M3 21c2-1 4-1 6 0s4 1 6 0 4-1 6 0" />,
  mic: <><circle cx="15" cy="8" r="4" /><path d="m12 11-7 8 1 1 8-7" /></>,
  bag: <path d="M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0" />,
  ac: <><rect x="2.5" y="6" width="19" height="10" rx="1.5" /><path d="M5 10h14M5 13h14" /></>,
  bread: <path d="M5 20V11a4 4 0 0 1-1-7h16a4 4 0 0 1-1 7v9z" fill="currentColor" />,
  wifi: <><path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.5 16a5 5 0 0 1 7 0" /><circle cx="12" cy="19" r="1.2" fill="currentColor" /></>,
  moon: <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" fill="currentColor" />,
  cocktail: <path d="M4 4h16l-8 9zM12 13v7m-4 0h8M15 4l3-2" />,
  bed: <path d="M3 18V7m0 5h18v6M3 15h18M7 12V9h5v3" />,
  bell: <path d="M4 18h16M6 18a6 6 0 0 1 12 0M12 9V7m-2 0h4" />,
  parking: <><rect x="4" y="4" width="16" height="16" rx="2" fill="currentColor" /><path d="M10 17V8h3a2.5 2.5 0 0 1 0 5h-3" stroke="white" /></>,
  desk: <path d="M3 20h18M5 20v-6h14v6M12 5v2m-4 7a4 4 0 0 1 8 0" />,
  coffee: <path d="M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 11h2a2 2 0 0 1 0 4h-2M8 3v3M12 3v3" />,
  music: <path d="M9 18V5l11-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zm11-2a3 3 0 1 1-3-3 3 3 0 0 1 3 3z" />,
  camera: <><path d="M3 8h4l2-3h6l2 3h4v11H3z" /><circle cx="12" cy="13" r="3.5" /></>,
  boat: <path d="M3 15h18l-3 5H6zM12 3v12M12 3l6 9h-6" />,
  sun: <><circle cx="12" cy="12" r="4" fill="currentColor" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  waves: <path d="M2 8c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0M2 13c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0M2 18c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0" />,
}

export function Icon({ name, size = 20, className = '', strokeWidth = 1.8 }: { name: Name; size?: number; className?: string; strokeWidth?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {paths[name]}
    </svg>
  )
}
