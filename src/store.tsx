import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  createUserWithEmailAndPassword, onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signOut, type User as AuthUser,
} from 'firebase/auth'
import {
  collection, deleteDoc, deleteField, doc, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, writeBatch, type Timestamp,
} from 'firebase/firestore'
import { auth, db } from './firebase'
import { seedEvents, users as seedUsers, type TaraEvent, type User } from './data'

/** App state backed by Firebase. Auth holds the session; Firestore holds profiles, hosted events and the
 *  social links between people and events (see firestore.rules for the data model). The seed content in
 *  data.ts is merged in on top. */

export type Account = { id: string; email: string; firstName: string; lastName: string; phone: string; birthday: string; gender: string }
/** A person→event link (joins, interests), stored at {eventId}_{uid}. */
type EventLink = { eventId: string; uid: string }
/** A person→person link, stored at {from}_{to}. */
type Follow = { from: string; to: string }
type BuddyRequest = { id: string; from: string; to: string; status: 'pending' | 'accepted' }
type StoredEvent = Omit<TaraEvent, 'id' | 'postedDaysAgo'> & { createdAt: Timestamp | null }

/** Where you stand with someone as travel buddies. */
export type BuddyStatus = 'none' | 'sent' | 'received' | 'buddies'

type Ctx = {
  /** false until Firebase has said whether someone is signed in */
  ready: boolean
  me: User | null
  account: Account | null
  events: TaraEvent[]
  getEvent: (id: string) => TaraEvent | undefined
  /** followers and travelBuddies include live counts */
  getUser: (id: string) => User | undefined
  isJoined: (id: string) => boolean
  isStarred: (id: string) => boolean
  isFollowing: (id: string) => boolean
  buddyStatus: (id: string) => BuddyStatus
  /** people waiting for you to accept their travel buddy request, newest first */
  incomingBuddyRequests: User[]
  hostedByMe: TaraEvent[]
  login: (email: string, password: string) => Promise<string | null>
  register: (a: Omit<Account, 'id'> & { password: string }) => Promise<string | null>
  resetPassword: (email: string) => Promise<string | null>
  logout: () => Promise<void>
  toggleJoin: (id: string) => void
  toggleStar: (id: string) => void
  toggleFollow: (id: string) => void
  requestBuddy: (id: string) => void
  cancelBuddyRequest: (id: string) => void
  respondToBuddy: (id: string, accept: boolean) => void
  hostEvent: (e: EventInput) => string
  /** Change an event you host. Resolves when the server has accepted it. */
  updateEvent: (id: string, e: EventInput) => Promise<void>
  deleteEvent: (id: string) => Promise<void>
  /** Change your own profile. Resolves when the server has accepted it. */
  updateProfile: (p: ProfileInput) => Promise<void>
}

export type EventInput = Omit<TaraEvent, 'id' | 'hostId' | 'views' | 'postedDaysAgo' | 'joinerIds' | 'interestedIds' | 'interestedExtra'>
export type ProfileInput = { firstName: string; lastName: string; handle: string; bio: string[]; avatar: string }

const StoreContext = createContext<Ctx | null>(null)

const DAY = 86_400_000
const daysSince = (t: Timestamp | null) => (t ? Math.max(0, Math.floor((Date.now() - t.toMillis()) / DAY)) : 0)

function authMessage(e: unknown): string {
  const code = (e as { code?: string }).code ?? ''
  switch (code) {
    case 'auth/invalid-credential': case 'auth/wrong-password': case 'auth/user-not-found': return 'Incorrect email or password.'
    case 'auth/email-already-in-use': return 'An account with that email already exists.'
    case 'auth/invalid-email': return 'Enter a valid email address.'
    case 'auth/weak-password': return 'Password must be at least 6 characters.'
    case 'auth/too-many-requests': return 'Too many attempts. Try again in a few minutes.'
    case 'auth/operation-not-allowed': return 'Email/password sign-in isn’t turned on in Firebase yet (see FIREBASE_SETUP.md, step 3).'
    case 'auth/network-request-failed': return 'Can’t reach the server. Check your connection.'
    default: console.error(e); return 'Something went wrong. Please try again.'
  }
}

/** Subscribe to a Firestore source while `uid` is set; reset to `initial` when it isn't. */
function useLive<T>(uid: string | null, initial: T, subscribe: (uid: string, set: (v: T) => void) => () => void): T {
  const [v, setV] = useState<T>(initial)
  useEffect(() => {
    if (!uid) { setV(initial); return }
    return subscribe(uid, setV)
  }, [uid]) // eslint-disable-line react-hooks/exhaustive-deps
  return v
}

/** Handles: 3–30 of A–Z, 0–9, dot or underscore (firestore.rules checks the same). */
export const HANDLE_RE = /^[A-Za-z0-9._]{3,30}$/
function makeHandle(first: string, last: string, uid: string) {
  const base = `${first}_${last}`.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9._]/g, '').slice(0, 30)
  return HANDLE_RE.test(base) ? base : (base + '_' + uid).slice(0, 30)
}

const logErr = (what: string) => (e: Error) => console.error(`Firestore ${what}:`, e)

/** Every document of a collection, as plain data. */
const watchAll = <T,>(name: string, set: (v: T[]) => void) =>
  onSnapshot(collection(db, name), (snap) => set(snap.docs.map((d) => d.data() as T)), logErr(name))

export function StoreProvider({ children }: { children: ReactNode }) {
  const [authUser, setAuthUser] = useState<AuthUser | null | undefined>(undefined)
  useEffect(() => onAuthStateChanged(auth, setAuthUser), [])
  const uid = authUser?.uid ?? null

  const profiles = useLive<Record<string, User> | null>(uid, null, (_, set) =>
    onSnapshot(collection(db, 'users'), (snap) => {
      const out: Record<string, User> = {}
      snap.forEach((d) => { out[d.id] = { ...(d.data() as Omit<User, 'id'>), id: d.id } })
      set(out)
    }, (e) => { logErr('users')(e); set({}) }))

  const account = useLive<Account | null>(uid, null, (id, set) =>
    onSnapshot(doc(db, 'users', id, 'private', 'account'), (d) => set(d.exists() ? { ...(d.data() as Omit<Account, 'id'>), id } : null), logErr('account')))

  // null until the first snapshot, so a refresh on /events/<hosted id> waits instead of bouncing home
  const hosted = useLive<TaraEvent[] | null>(uid, null, (_, set) =>
    onSnapshot(collection(db, 'events'), (snap) => {
      const list = snap.docs.map((d) => {
        const { createdAt, ...e } = d.data({ serverTimestamps: 'estimate' }) as StoredEvent
        return { ...e, id: d.id, postedDaysAgo: daysSince(createdAt), _t: createdAt?.toMillis() ?? Date.now() }
      })
      set(list.sort((a, b) => b._t - a._t).map(({ _t, ...e }) => e))
    }, (e) => { logErr('events')(e); set([]) }))

  const joins = useLive<EventLink[]>(uid, [], (_, set) => watchAll('joins', set))
  const interests = useLive<EventLink[]>(uid, [], (_, set) => watchAll('interests', set))
  const follows = useLive<Follow[]>(uid, [], (_, set) => watchAll('follows', set))

  // Accepted buddy links are public (they feed everyone's Travel Buddies count); pending requests are only
  // visible to the two people involved, so they're read with queries the rules allow.
  const buddyRequests = useLive<BuddyRequest[]>(uid, [], (id, set) => {
    const parts: Record<string, BuddyRequest[]> = {}
    const listen = (key: string, q: ReturnType<typeof query>) => onSnapshot(q, (snap) => {
      parts[key] = snap.docs.map((d) => ({ ...(d.data() as Omit<BuddyRequest, 'id'>), id: d.id }))
      set([...new Map(Object.values(parts).flat().map((r) => [r.id, r])).values()])
    }, logErr('buddy requests ' + key))
    const col = collection(db, 'buddyRequests')
    const subs = [
      listen('accepted', query(col, where('status', '==', 'accepted'))),
      listen('sent', query(col, where('from', '==', id))),
      listen('received', query(col, where('to', '==', id))),
    ]
    return () => subs.forEach((u) => u())
  })

  const value = useMemo<Ctx>(() => {
    const profile = uid ? profiles?.[uid] : undefined
    // Right after sign-up the profile doc may not have synced yet; fall back to the auth record.
    const baseMe: User | null = uid ? profile ?? {
      id: uid, name: authUser?.displayName || authUser?.email?.split('@')[0] || 'Traveler', handle: 'user_' + uid.slice(0, 8),
      avatar: '/img/avatars/me.jpg', bio: ['✈️ New to Tara!'], travelBuddies: 0, followers: 0,
    } : null

    // Live counts on top of whatever base number the profile carries (demo people have made-up ones).
    const followerCount = new Map<string, number>()
    for (const f of follows) followerCount.set(f.to, (followerCount.get(f.to) ?? 0) + 1)
    const buddiesOf = new Map<string, Set<string>>()
    for (const r of buddyRequests) if (r.status === 'accepted') {
      for (const [a, b] of [[r.from, r.to], [r.to, r.from]]) buddiesOf.set(a, (buddiesOf.get(a) ?? new Set()).add(b))
    }
    const withCounts = (u: User): User => ({
      ...u,
      followers: (u.followers ?? 0) + (followerCount.get(u.id) ?? 0),
      travelBuddies: (u.travelBuddies ?? 0) + (buddiesOf.get(u.id)?.size ?? 0),
    })
    const allUsers: Record<string, User> = Object.fromEntries(
      Object.values({ ...seedUsers, ...profiles, ...(baseMe ? { [baseMe.id]: baseMe } : {}) }).map((u) => [u.id, withCounts(u)]))
    const me = baseMe && allUsers[baseMe.id]

    const byEvent = (links: EventLink[]) => {
      const m = new Map<string, string[]>()
      for (const l of links) m.set(l.eventId, [...(m.get(l.eventId) ?? []), l.uid])
      return m
    }
    const joinersOf = byEvent(joins), interestedOf = byEvent(interests)
    const addUnique = (base: string[], extra: string[] = []) => {
      const add = extra.filter((x) => !base.includes(x))
      return add.length ? [...base, ...add] : base
    }
    const events = [...(hosted ?? []), ...seedEvents].map((e) => ({
      ...e,
      joinerIds: addUnique(e.joinerIds, joinersOf.get(e.id)),
      interestedIds: addUnique(e.interestedIds, interestedOf.get(e.id)),
    }))
    const mine = (links: EventLink[]) => new Set(uid ? links.filter((l) => l.uid === uid).map((l) => l.eventId) : [])
    const joinedIds = mine(joins), starredIds = mine(interests)
    const followingIds = new Set(follows.filter((f) => f.from === uid).map((f) => f.to))

    const requestWith = (other: string) => buddyRequests.find((r) => (r.from === uid && r.to === other) || (r.from === other && r.to === uid))
    const buddyStatus = (other: string): BuddyStatus => {
      const r = requestWith(other)
      if (!r) return 'none'
      if (r.status === 'accepted') return 'buddies'
      return r.from === uid ? 'sent' : 'received'
    }

    /** Add or remove the {key}_{uid}-style link document in `col`. */
    const toggleLink = (col: string, id: string, on: boolean, data: Record<string, unknown>) => {
      const ref = doc(db, col, id)
      ;(on ? deleteDoc(ref) : setDoc(ref, { ...data, at: serverTimestamp() })).catch(logErr(col))
    }

    return {
      ready: authUser !== undefined && (!uid || (profiles !== null && hosted !== null)),
      me, account, events,
      getEvent: (id) => events.find((x) => x.id === id),
      getUser: (id) => allUsers[id],
      isJoined: (id) => joinedIds.has(id),
      isStarred: (id) => starredIds.has(id),
      isFollowing: (id) => followingIds.has(id),
      buddyStatus,
      incomingBuddyRequests: buddyRequests
        .filter((r) => r.to === uid && r.status === 'pending')
        .map((r) => allUsers[r.from]).filter((u): u is User => !!u),
      hostedByMe: uid ? events.filter((e) => e.hostId === uid) : [],

      login: async (email, password) => {
        try { await signInWithEmailAndPassword(auth, email.trim(), password); return null } catch (e) { return authMessage(e) }
      },
      register: async ({ password, ...a }) => {
        try {
          const { user } = await createUserWithEmailAndPassword(auth, a.email.trim(), password)
          const b = writeBatch(db)
          b.set(doc(db, 'users', user.uid), {
            name: `${a.firstName} ${a.lastName}`.trim(),
            handle: makeHandle(a.firstName, a.lastName, user.uid),
            avatar: '/img/avatars/me.jpg', bio: ['✈️ New to Tara!'], travelBuddies: 0, followers: 0,
            createdAt: serverTimestamp(),
          })
          b.set(doc(db, 'users', user.uid, 'private', 'account'), { ...a, email: a.email.trim() })
          await b.commit()
          return null
        } catch (e) { return authMessage(e) }
      },
      resetPassword: async (email) => {
        try { await sendPasswordResetEmail(auth, email.trim()); return null } catch (e) { return authMessage(e) }
      },
      logout: () => signOut(auth),

      toggleJoin: (id) => { if (uid) toggleLink('joins', `${id}_${uid}`, joinedIds.has(id), { eventId: id, uid }) },
      toggleStar: (id) => { if (uid) toggleLink('interests', `${id}_${uid}`, starredIds.has(id), { eventId: id, uid }) },
      toggleFollow: (id) => { if (uid && id !== uid) toggleLink('follows', `${uid}_${id}`, followingIds.has(id), { from: uid, to: id }) },

      requestBuddy: (id) => {
        if (!uid || id === uid || requestWith(id)) return
        setDoc(doc(db, 'buddyRequests', `${uid}_${id}`), { from: uid, to: id, status: 'pending', at: serverTimestamp() }).catch(logErr('buddy request'))
      },
      cancelBuddyRequest: (id) => {
        const r = requestWith(id)
        if (r) deleteDoc(doc(db, 'buddyRequests', r.id)).catch(logErr('cancel buddy request'))
      },
      respondToBuddy: (id, accept) => {
        const r = requestWith(id)
        if (!r || r.to !== uid || r.status !== 'pending') return
        const ref = doc(db, 'buddyRequests', r.id)
        ;(accept ? updateDoc(ref, { status: 'accepted', at: serverTimestamp() }) : deleteDoc(ref)).catch(logErr('buddy response'))
      },

      hostEvent: (e) => {
        // Generate the id up front so the caller can navigate straight to the new event;
        // Firestore shows the pending write locally right away.
        const ref = doc(collection(db, 'events'))
        setDoc(ref, { ...e, hostId: uid!, views: 0, joinerIds: [], interestedIds: [], interestedExtra: 0, createdAt: serverTimestamp() })
          .catch(logErr('host event'))
        return ref.id
      },
      updateEvent: (id, e) => updateDoc(doc(db, 'events', id), { ...e, placeId: e.placeId ?? deleteField(), coords: e.coords ?? deleteField(), stay: e.stay ?? deleteField(), stayCoords: e.stayCoords ?? deleteField(), updatedAt: serverTimestamp() }),
      deleteEvent: (id) => deleteDoc(doc(db, 'events', id)),

      updateProfile: async ({ firstName, lastName, handle, bio, avatar }) => {
        if (!uid) throw new Error('Not signed in')
        const b = writeBatch(db)
        b.set(doc(db, 'users', uid), { name: `${firstName} ${lastName}`.trim(), handle, bio, avatar }, { merge: true })
        b.set(doc(db, 'users', uid, 'private', 'account'), { firstName, lastName }, { merge: true })
        await b.commit()
      },
    }
  }, [authUser, uid, profiles, account, hosted, joins, interests, follows, buddyRequests])

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useStore() {
  const c = useContext(StoreContext)
  if (!c) throw new Error('useStore outside StoreProvider')
  return c
}
