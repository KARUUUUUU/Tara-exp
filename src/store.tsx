import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { seedEvents, users, type TaraEvent, type User } from './data'

/** Front-end only: accounts and activity live in localStorage. Swap this file for API calls later. */

type Account = { id: string; email: string; password: string; firstName: string; lastName: string; phone: string; birthday: string; gender: string }

type State = {
  accounts: Account[]
  sessionId: string | null
  joined: string[]
  starred: string[]
  following: string[]
  buddyRequests: string[]
  hosted: TaraEvent[]
}

const KEY = 'tara-state-v1'
const empty: State = { accounts: [], sessionId: null, joined: [], starred: [], following: [], buddyRequests: [], hosted: [] }

function load(): State {
  try { return { ...empty, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { return empty }
}

type Ctx = {
  me: User | null
  account: Account | null
  events: TaraEvent[]
  getEvent: (id: string) => TaraEvent | undefined
  getUser: (id: string) => User | undefined
  isJoined: (id: string) => boolean
  isStarred: (id: string) => boolean
  isFollowing: (id: string) => boolean
  hasRequestedBuddy: (id: string) => boolean
  hostedByMe: TaraEvent[]
  login: (email: string, password: string) => string | null
  register: (a: Omit<Account, 'id'>) => string | null
  logout: () => void
  toggleJoin: (id: string) => void
  toggleStar: (id: string) => void
  toggleFollow: (id: string) => void
  requestBuddy: (id: string) => void
  hostEvent: (e: Omit<TaraEvent, 'id' | 'hostId' | 'views' | 'postedDaysAgo' | 'joinerIds' | 'interestedIds' | 'interestedExtra'>) => string
}

const StoreContext = createContext<Ctx | null>(null)

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

export function StoreProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<State>(load)
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(s)) }, [s])

  const value = useMemo<Ctx>(() => {
    const account = s.accounts.find((a) => a.id === s.sessionId) ?? null
    const me: User | null = account && {
      id: account.id,
      name: `${account.firstName} ${account.lastName}`.trim(),
      handle: (account.firstName + '_' + account.lastName).replace(/\s+/g, ''),
      avatar: '/img/avatars/me.jpg',
      bio: ['✈️ New to Tara!'],
      travelBuddies: 0,
      followers: 0,
    }
    const events = [...s.hosted, ...seedEvents]
    const allUsers: Record<string, User> = me ? { ...users, [me.id]: me } : users
    const withMe = (e: TaraEvent) => (me && s.joined.includes(e.id) && !e.joinerIds.includes(me.id) ? { ...e, joinerIds: [...e.joinerIds, me.id] } : e)

    return {
      me, account,
      events: events.map(withMe),
      getEvent: (id) => { const e = events.find((x) => x.id === id); return e && withMe(e) },
      getUser: (id) => allUsers[id],
      isJoined: (id) => s.joined.includes(id),
      isStarred: (id) => s.starred.includes(id),
      isFollowing: (id) => s.following.includes(id),
      hasRequestedBuddy: (id) => s.buddyRequests.includes(id),
      hostedByMe: me ? s.hosted.filter((e) => e.hostId === me.id) : [],
      login: (email, password) => {
        const a = s.accounts.find((x) => x.email.toLowerCase() === email.trim().toLowerCase())
        if (!a || a.password !== password) return 'Incorrect email or password.'
        setS((p) => ({ ...p, sessionId: a.id }))
        return null
      },
      register: (a) => {
        if (s.accounts.some((x) => x.email.toLowerCase() === a.email.trim().toLowerCase())) return 'An account with that email already exists.'
        const id = 'u-' + Date.now().toString(36)
        setS((p) => ({ ...p, accounts: [...p.accounts, { ...a, email: a.email.trim(), id }], sessionId: id }))
        return null
      },
      logout: () => setS((p) => ({ ...p, sessionId: null })),
      toggleJoin: (id) => setS((p) => ({ ...p, joined: toggle(p.joined, id) })),
      toggleStar: (id) => setS((p) => ({ ...p, starred: toggle(p.starred, id) })),
      toggleFollow: (id) => setS((p) => ({ ...p, following: toggle(p.following, id) })),
      requestBuddy: (id) => setS((p) => ({ ...p, buddyRequests: p.buddyRequests.includes(id) ? p.buddyRequests : [...p.buddyRequests, id] })),
      hostEvent: (e) => {
        const id = 'h-' + Date.now().toString(36)
        const ev: TaraEvent = { ...e, id, hostId: me!.id, views: 0, postedDaysAgo: 0, joinerIds: [], interestedIds: [], interestedExtra: 0 }
        setS((p) => ({ ...p, hosted: [ev, ...p.hosted] }))
        return id
      },
    }
  }, [s])

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useStore() {
  const c = useContext(StoreContext)
  if (!c) throw new Error('useStore outside StoreProvider')
  return c
}
