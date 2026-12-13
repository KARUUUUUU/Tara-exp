import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { BackButton, Screen, Toast, useBump } from '../components/ui'
import { Icon } from '../components/Icon'
import { useStore } from '../store'
import type { TaraEvent } from '../data'

export function Profile({ self = false }: { self?: boolean }) {
  const { id = '' } = useParams()
  const { me, getUser, events, isFollowing, toggleFollow, hasRequestedBuddy, requestBuddy, isJoined, logout } = useStore()
  const nav = useNavigate()
  const [tab, setTab] = useState<'exp' | 'hosted'>('exp')
  const [toast, setToast] = useState<string | null>(null)
  const followBump = useBump(isFollowing(id))
  const buddyBump = useBump(hasRequestedBuddy(id))

  const user = self ? me : getUser(id)
  if (!user) return <Navigate to="/" replace />
  if (!self && me && user.id === me.id) return <Navigate to="/profile" replace />

  const following = isFollowing(user.id)
  const requested = hasRequestedBuddy(user.id)
  const hosted = events.filter((e) => e.hostId === user.id)
  const joined = events.filter((e) => (self ? isJoined(e.id) : e.joinerIds.includes(user.id)))
  const expTiles: { src: string; to?: string }[] = [
    ...(user.experiences ?? []).map((src) => ({ src })),
    ...joined.map((e) => ({ src: e.images[0], to: `/events/${e.id}` })),
  ]
  const hostedTiles = hosted.map((e: TaraEvent) => ({ src: e.images[0], to: `/events/${e.id}` }))
  const tiles = tab === 'exp' ? expTiles : hostedTiles

  return (
    <Screen nav={self}>
      <div className="lg:px-8 lg:pt-4 lg:pb-12">
      <header className="flex items-center justify-between px-5 pt-4">
        {self ? <span className="size-[30px]" /> : <BackButton className="!bg-cream !shadow-none" />}
        <h1 className="text-[12px] font-bold text-center">{user.name}</h1>
        {self ? (
          <button onClick={() => logout().then(() => nav('/login', { replace: true }))} aria-label="Log out" className="grid place-items-center size-[30px] text-brand"><Icon name="logout" size={22} /></button>
        ) : (
          <Link to={`/messages/${user.id}`} aria-label={`Message ${user.name}`} className="text-brand"><Icon name="chat" size={30} /></Link>
        )}
      </header>

      <div className="flex flex-col items-center pt-4">
        <img src={user.avatar} alt="" className="size-[88px] rounded-full object-cover" />
        <p className="mt-4 text-[11px] font-bold">@{user.handle}</p>
        <div className="mt-5 flex gap-12 text-center text-[11px]">
          <div><p className="font-bold">{user.travelBuddies ?? 0}</p><p>Travel Buddies</p></div>
          <div><p className="font-bold">{(user.followers ?? 0) + (following ? 1 : 0)}</p><p>Followers</p></div>
        </div>

        {!self && (
          <div className="relative mt-4 flex gap-2">
            <button key={followBump} onClick={() => toggleFollow(user.id)}
              className={`h-[38px] w-[150px] rounded-[6px] text-[11px] font-bold hover:brightness-105 ${following ? 'bg-white border border-brand-dark text-brand-dark' : 'bg-brand-dark text-white'} ${followBump && following ? 'animate-ring' : ''}`}>
              <span className={`inline-block ${followBump ? 'animate-bounce-in' : ''}`}>{following ? 'Following ✓' : 'Follow'}</span>
            </button>
            <button onClick={() => { requestBuddy(user.id); setToast(requested ? 'Request already sent' : `Travel buddy request sent to ${user.name.split(' ')[0]}`) }}
              aria-label="Request Travel Buddy" className={`press-deep grid place-items-center size-[38px] rounded-[6px] ${requested ? 'bg-white border border-brand-dark text-brand-dark' : 'bg-brand-dark text-white'} ${buddyBump ? 'animate-ring' : ''}`}>
              <span key={buddyBump} className={buddyBump ? 'animate-pop' : ''}><Icon name={requested ? 'check' : 'buddy'} size={20} strokeWidth={2.4} /></span>
            </button>
            {!requested && (
              <span className="absolute -right-[78px] -top-[22px] px-2.5 py-1 rounded-full bg-brand-dark text-[6.5px] font-medium shadow-pill whitespace-nowrap pointer-events-none animate-bounce-in [animation-delay:400ms]">Request Travel Buddy</span>
            )}
          </div>
        )}

        {user.bio && <div className="mt-4 text-center text-[11px] leading-snug">{user.bio.map((l) => <p key={l}>{l}</p>)}</div>}
      </div>

      <div role="tablist" className="relative mt-5 grid grid-cols-2 text-[11px] border-b border-line">
        <span aria-hidden className={`absolute bottom-[-1px] left-0 w-1/2 h-0.5 bg-brand transition-[translate] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] ${tab === 'hosted' ? 'translate-x-full' : ''}`} />
        {([['exp', self ? 'Joined Events' : 'Experiences'], ['hosted', 'Hosted Events']] as const).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`press-none pb-2 ${tab === k ? 'text-ink' : 'text-muted hover:text-ink'}`}>{label}</button>
        ))}
      </div>
      {tiles.length > 0 ? (
        <div key={tab} className="grid grid-cols-3 lg:grid-cols-5 lg:gap-1.5 lg:pt-1.5">
          {tiles.map((t, i) => {
            const img = <img src={t.src} alt="" loading="lazy" className="w-full aspect-[4/7] lg:aspect-[4/5] object-cover animate-fade-in transition-[filter] hover:brightness-90" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }} />
            return t.to ? <Link key={i} to={t.to}>{img}</Link> : <div key={i}>{img}</div>
          })}
        </div>
      ) : (
        <div key={tab} className="py-12 px-8 text-center text-[11px] text-muted animate-fade-in">
          {tab === 'hosted'
            ? (self ? <>You haven&rsquo;t hosted anything yet. <Link to="/host" className="text-brand underline">Host an event</Link></> : 'No hosted events yet.')
            : (self ? <>Events you join show up here. <Link to="/" className="text-brand underline">Browse events</Link></> : 'No experiences yet.')}
        </div>
      )}
      </div>
      <Toast message={toast} onDone={() => setToast(null)} />
    </Screen>
  )
}
