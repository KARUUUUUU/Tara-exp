import { useState, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { Avatar, BackButton, Carousel, HostLine, Screen, Toast, useBump, useDesktop } from '../components/ui'
import { Icon } from '../components/Icon'
import { MapView } from '../components/LazyMap'
import { useStore } from '../store'
import { dateRange, peso, places, type Amenity, type TaraEvent } from '../data'

function Divider() {
  return <hr className="my-4 border-brand/70" />
}

function AmenityList({ title, items, initial = 5 }: { title: string; items: Amenity[]; initial?: number }) {
  const [all, setAll] = useState(false)
  const shown = all ? items : items.slice(0, initial)
  return (
    <section>
      <h2 className="text-[14px] mb-3">{title}</h2>
      <ul className="space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-x-6 lg:gap-y-2.5 lg:space-y-0">
        {shown.map((a, i) => (
          <li key={a.label} className={`flex items-center gap-3 text-[11px] ${i >= initial ? 'animate-rise' : ''}`} style={i >= initial ? { animationDelay: `${(i - initial) * 50}ms` } : undefined}>
            <Icon name={a.icon} size={20} className="text-brand shrink-0" />{a.label}
          </li>
        ))}
      </ul>
      {items.length > initial && (
        <button onClick={() => setAll(!all)} className="mt-4 w-full h-9 rounded-[6px] border border-brand text-brand text-[12px] hover:bg-cream lg:w-auto lg:px-5">
          {all ? 'Show fewer' : `Show all ${title.includes('trip') ? 'Inclusions' : 'Amenities'}`}
        </button>
      )}
    </section>
  )
}

function Bar({ children }: { children: ReactNode }) {
  return <div className="h-[54px] shrink-0 bg-cream border-t border-line flex items-center justify-between px-[18px]">{children}</div>
}

/** Desktop photo grid: one large image with up to four beside it; falls back to a carousel for 1–2 photos. */
function Gallery({ images }: { images: string[] }) {
  if (images.length < 3) return <Carousel images={images} className="h-[440px]" rounded="rounded-[12px]" />
  const side = images.length >= 5 ? images.slice(1, 5) : images.slice(1, 3)
  return (
    <div className={`grid grid-rows-2 gap-2 h-[440px] rounded-[12px] overflow-hidden ${side.length === 4 ? 'grid-cols-4' : 'grid-cols-3'}`}>
      {[images[0], ...side].map((src, i) => (
        <div key={src + i} className={`overflow-hidden bg-cream ${i === 0 ? 'col-span-2 row-span-2' : ''}`}>
          <img src={src} alt="" loading={i ? 'lazy' : 'eager'} className="w-full h-full object-cover animate-fade-in transition-[scale,filter] duration-500 hover:scale-[1.03] hover:brightness-95" style={{ animationDelay: `${i * 60}ms` }} />
        </div>
      ))}
    </div>
  )
}

/** Desktop page frame for a detail screen: back + title row, gallery, then content beside a sticky side panel. */
function DesktopDetail({ title, subtitle, actions, gallery, aside, children }: { title: string; subtitle: ReactNode; actions?: ReactNode; gallery: ReactNode; aside: ReactNode; children: ReactNode }) {
  return (
    <div className="px-8 pt-5 pb-12">
      <div className="flex items-center gap-3 mb-4">
        <BackButton className="!bg-cream !shadow-none shrink-0" />
        <div className="min-w-0 flex-1">
          <h1 className="text-[22px] leading-tight">{title}</h1>
          <p className="text-[11px] text-muted">{subtitle}</p>
        </div>
        {actions}
      </div>
      {gallery}
      <div className="mt-6 grid grid-cols-[1fr_320px] gap-12 items-start">
        <div className="min-w-0">{children}</div>
        <aside className="sticky top-5 rounded-[12px] border border-line shadow-card p-5 animate-rise">{aside}</aside>
      </div>
    </div>
  )
}

export function EventDetail() {
  const { id = '' } = useParams()
  const { getEvent, getUser, isJoined, toggleJoin, isStarred, toggleStar, me } = useStore()
  const desktop = useDesktop()
  const [toast, setToast] = useState<string | null>(null)
  const joinBump = useBump(isJoined(id))
  const starBump = useBump(isStarred(id))
  const e = getEvent(id)
  if (!e) return <Navigate to="/" replace />
  const host = getUser(e.hostId)
  const joined = isJoined(e.id)
  const starred = isStarred(e.id)
  const mine = me?.id === e.hostId
  const full = e.maxGroup !== null && e.joinerIds.length >= e.maxGroup && !joined
  const joiners = e.joinerIds.map(getUser).filter(Boolean)
  const interested = e.interestedIds.map(getUser).filter(Boolean)

  const onJoin = () => { toggleJoin(e.id); setToast(joined ? 'You left this event' : `You joined ${e.title}!`) }
  const onStar = () => { toggleStar(e.id); setToast(starred ? 'Removed from interested' : 'Marked as interested') }

  const joinButton = (cls: string) => mine ? (
    <Link to={`/events/${e.id}/edit`} className={`press-deep h-[39px] px-5 flex items-center justify-center gap-1.5 rounded-[6px] border border-brand text-brand text-[14px] hover:bg-cream ${cls}`}>
      <Icon name="edit" size={16} strokeWidth={2.2} />Edit event
    </Link>
  ) : (
    <button key={joinBump} disabled={full} onClick={onJoin}
      className={`h-[39px] rounded-[6px] text-[18px] disabled:opacity-50 hover:brightness-105 ${joined ? 'bg-paper border border-brand text-brand' : 'bg-brand text-white'} ${joinBump && joined ? 'animate-ring' : ''} ${cls}`}>
      <span className={`inline-block ${joinBump ? 'animate-bounce-in' : ''}`}>{full ? 'Full' : joined ? 'Joined ✓' : 'Join'}</span>
    </button>
  )

  const starIcon = <span key={starBump} className={`inline-grid ${starBump ? 'animate-pop' : ''}`}><Icon name="star" size={18} /></span>

  const body = (
    <>
      {host && <HostLine user={host} />}
      <Divider />
      {e.highlights.length > 0 && (
        <>
          <ul className="space-y-4 px-3 lg:px-0">
            {e.highlights.map((h) => (
              <li key={h.title} className="flex gap-4">
                <Icon name={h.icon} size={28} className="text-brand shrink-0" />
                <div><h3 className="text-brand text-[11px] font-bold">{h.title}</h3><p className="text-[9px] leading-snug lg:text-[10px]">{h.text}</p></div>
              </li>
            ))}
          </ul>
          <Divider />
        </>
      )}
      <p className="text-[11px] whitespace-pre-line leading-relaxed">{e.description}</p>
      {e.inclusions.length > 0 && (
        <>
          <Divider />
          <AmenityList title="What this trip offers" items={e.inclusions} />
        </>
      )}
      <Divider />
      <section className="px-3 lg:px-0">
        <h3 className="text-[13px] font-bold">Destination</h3>
        <p className="mt-0.5 mb-2 flex items-center gap-1 text-[10px] text-ink/70"><Icon name="pin" size={12} className="text-brand shrink-0" />{e.location}</p>
        {e.coords && <MapView coords={e.coords} className="h-[180px] lg:h-[240px]" />}
      </section>
      {e.stay && (
        <>
          <Divider />
          <section className="px-3 lg:px-0">
            <h3 className="text-[13px] font-bold">Where you&rsquo;ll be</h3>
            <p className="mt-0.5 mb-2 flex items-center gap-1 text-[10px] text-ink/70"><Icon name="home" size={12} className="text-brand shrink-0" />{e.stay}</p>
            {e.stayCoords && <MapView coords={e.stayCoords} className="h-[180px] lg:h-[240px]" />}
          </section>
        </>
      )}
      <People title="Joiners" people={joiners} highlight={joinBump && joined ? me?.id : undefined} empty={mine ? 'No joiners yet. Share your event!' : 'Be the first to join!'} />
      {(interested.length > 0 || e.interestedExtra > 0) && <People title="Interested" people={interested} extra={e.interestedExtra} highlight={starBump && starred ? me?.id : undefined} />}
    </>
  )

  if (desktop) return (
    <Screen>
      <DesktopDetail title={e.title} subtitle={e.location} gallery={<Gallery images={e.images} />}
        actions={
          <button onClick={onStar} aria-pressed={starred}
            className={`press-deep flex items-center gap-1.5 h-8 px-3 rounded-full border border-brand text-[11px] ${starred ? 'bg-brand text-white' : 'text-brand hover:bg-cream'} ${starBump && starred ? 'animate-ring' : ''}`}>
            {starIcon}{starred ? 'Interested' : 'Mark interested'}
          </button>
        }
        aside={
          <>
            <p className="text-[20px]"><span className="text-brand">{peso(e.price)}</span> <span className="text-[11px] text-muted">per pax</span></p>
            <div className="mt-4 grid grid-cols-2 divide-x divide-line rounded-[8px] border border-line text-[11px]">
              <div className="p-2.5"><p className="text-[8px] font-bold uppercase tracking-wide text-muted">Dates</p><p>{dateRange(e.start, e.end)}</p></div>
              <div className="p-2.5"><p className="text-[8px] font-bold uppercase tracking-wide text-muted">Group</p><p>{e.joinerIds.length}{e.maxGroup ? ` / ${e.maxGroup}` : ''} joined</p></div>
            </div>
            {joinButton('mt-4 w-full')}
            <p className="mt-3 text-center text-[9px] text-muted">Taxes and fees are not yet included</p>
          </>
        }>
        {body}
      </DesktopDetail>
      <Toast message={toast} onDone={() => setToast(null)} />
    </Screen>
  )

  return (
    <Screen footer={
      <Bar>
        <div>
          <p className="text-[14px]"><span className="text-brand">{peso(e.price)}</span> <span className="text-[11px] text-muted">per pax</span></p>
          <p className="text-[11px] underline">{dateRange(e.start, e.end)}</p>
        </div>
        {joinButton('w-[154px]')}
      </Bar>
    }>
      <div className="relative">
        <Carousel images={e.images} className="h-[280px]" />
        <BackButton className="absolute left-5 top-4" />
        <button onClick={onStar} aria-pressed={starred} aria-label="Interested"
          className={`press-deep absolute right-5 top-4 grid place-items-center size-[30px] rounded-full shadow-card ${starred ? 'bg-brand text-white' : 'bg-paper text-brand'} ${starBump && starred ? 'animate-ring' : ''}`}>
          {starIcon}
        </button>
      </div>

      <div className="px-[18px] pt-3 pb-8">
        <h1 className="text-[20px] mb-3">{e.title}</h1>
        {body}
      </div>
      <Toast message={toast} onDone={() => setToast(null)} />
    </Screen>
  )
}

function People({ title, people, extra = 0, empty, highlight }: { title: string; people: ReturnType<ReturnType<typeof useStore>['getUser']>[]; extra?: number; empty?: string; highlight?: string }) {
  return (
    <section className="mt-6">
      <h2 className="text-brand text-[13px] mb-2">{title}</h2>
      {people.length === 0 && empty ? <p className="text-[11px] text-muted">{empty}</p> : (
        <div className="flex gap-3 overflow-x-auto no-scrollbar lg:flex-wrap">
          {people.map((u) => u && (
            <span key={u.id} className={u.id === highlight ? 'animate-bounce-in' : ''}><Avatar user={u} size={29} label /></span>
          ))}
          {extra > 0 && <span className="grid place-items-center size-[29px] shrink-0 rounded-full bg-cream border border-brand text-brand text-[9px]">{extra}+</span>}
        </div>
      )}
    </section>
  )
}

export function PlaceDetail() {
  const { id = '' } = useParams()
  const { events, getUser, isStarred, toggleStar } = useStore()
  const desktop = useDesktop()
  const nav = useNavigate()
  const p = places.find((x) => x.id === id)
  if (!p) return <Navigate to="/explore" replace />
  const ongoing = events.filter((e) => e.placeId === p.id)
  const meta = <>{p.rating.toFixed(1)} &middot; {p.hours} &middot; {peso(p.priceMin)} &ndash; {p.priceMax.toLocaleString('en-PH')}</>
  const hostButton = (cls: string) => <button onClick={() => nav(`/host?place=${p.id}`)} className={`h-[39px] rounded-[6px] bg-brand text-white text-[18px] hover:brightness-105 ${cls}`}>Host</button>

  const body = (
    <>
      <p className="text-[11px] leading-snug lg:leading-relaxed">{p.description}</p>
      <Divider />
      <AmenityList title="What this place offers" items={p.amenities} />

      <section className="mt-6">
        <h2 className="text-[14px] mb-3">Ongoing Events</h2>
        {ongoing.length === 0 && <p className="text-[11px] text-muted">No events here yet. Tap <b className="text-brand">Host</b> to start one.</p>}
        <div className="space-y-3 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-3">
          {ongoing.map((e) => <OngoingCard key={e.id} e={e} starred={isStarred(e.id)} onStar={() => toggleStar(e.id)} getUser={getUser} />)}
        </div>
      </section>
    </>
  )

  if (desktop) return (
    <Screen>
      <DesktopDetail title={p.name} gallery={<Gallery images={p.images} />}
        subtitle={<span className="inline-flex items-center gap-1">{p.subtitle} &middot; <Icon name="star" size={11} className="text-brand" />{meta}</span>}
        aside={
          <>
            <p className="text-[20px]"><span className="text-brand">{peso(p.perPax)}</span> <span className="text-[11px] text-muted">per pax</span></p>
            <p className="mt-1 text-[11px] text-muted">{p.address}</p>
            {hostButton('mt-4 w-full')}
            <p className="mt-3 text-center text-[9px] text-muted">Start an event here and invite travel buddies</p>
          </>
        }>
        {body}
      </DesktopDetail>
    </Screen>
  )

  return (
    <Screen footer={
      <Bar>
        <p className="text-[14px]"><span className="text-brand">{peso(p.perPax)}</span> <span className="text-[11px] text-muted">per pax</span></p>
        {hostButton('w-[154px]')}
      </Bar>
    }>
      <div className="relative">
        <Carousel images={p.images} auto className="h-[280px]" />
        <BackButton className="absolute left-5 top-4" />
      </div>
      <div className="px-[19px] pt-3 pb-8">
        <h1 className="text-[14px]">{p.name}</h1>
        <p className="text-[11px]">{p.subtitle}</p>
        <p className="mt-1 flex items-center gap-1 text-[11px] text-muted"><Icon name="star" size={12} className="text-brand" />{meta}</p>
        <Divider />
        {body}
      </div>
    </Screen>
  )
}

function OngoingCard({ e, starred, onStar, getUser }: { e: TaraEvent; starred: boolean; onStar: () => void; getUser: ReturnType<typeof useStore>['getUser'] }) {
  const host = getUser(e.hostId)
  const bump = useBump(starred)
  return (
    <div className="mx-4 p-4 rounded-[8px] border border-brand shadow-card animate-rise lg:mx-0">
      <div className="flex items-start justify-between">
        <Link to={`/events/${e.id}`} className="text-brand text-[14px] hover:underline">{e.title}</Link>
        <button onClick={onStar} aria-pressed={starred} aria-label="Interested"
          className={`press-deep grid place-items-center size-6 rounded-full border border-brand ${starred ? 'bg-brand text-white' : 'text-brand'} ${bump && starred ? 'animate-ring' : ''}`}>
          <span key={bump} className={bump ? 'animate-pop' : ''}><Icon name="star" size={13} /></span>
        </button>
      </div>
      {host && <div className="mt-2"><HostLine user={host} /></div>}
      <h3 className="mt-3 text-brand text-[11px] mb-1">Joiners</h3>
      <div className="flex gap-2.5 overflow-x-auto no-scrollbar">
        {e.joinerIds.map(getUser).map((u) => u && <Avatar key={u.id} user={u} size={29} label />)}
      </div>
    </div>
  )
}
