import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  createUserWithEmailAndPassword, onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signOut, type User as AuthUser,
} from 'firebase/auth'
import {
  arrayRemove, arrayUnion, collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, writeBatch, type Timestamp,
} from 'firebase/firestore'
import { auth, db } from './firebase'
import { seedEvents, users as seedUsers, type TaraEvent, type User } from './data'

/** App state backed by Firebase. Auth holds the session; Firestore holds profiles, hosted events, joins and
 *  activity (see firestore.rules for the data model). The seed content in data.ts is merged in on top. */

export type Account = { id: string; email: string; firstName: string; lastName: string; phone: string; birthday: string; gender: string }
type Activity = { starred: string[]; following: string[]; buddyRequests: string[] }
type Join = { eventId: string; uid: string }
type StoredEvent = Omit<TaraEvent, 'id' | 'postedDaysAgo'> & { createdAt: Timestamp | null }

const noActivity: Activity = { starred: [], following: [], buddyRequests: [] }

type Ctx = {
  /** false until Firebase has said whether someone is signed in */
  ready: boolean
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
  login: (email: string, password: string) => Promise<string | null>
  register: (a: Omit<Account, 'id'> & { password: string }) => Promise<string | null>
  resetPassword: (email: string) => Promise<string | null>
  logout: () => Promise<void>
  toggleJoin: (id: string) => void
  toggleStar: (id: string) => void
  toggleFollow: (id: string) => void
  requestBuddy: (id: string) => void
  hostEvent: (e: Omit<TaraEvent, 'id' | 'hostId' | 'views' | 'postedDaysAgo' | 'joinerIds' | 'interestedIds' | 'interestedExtra'>) => string
}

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

const logErr = (what: string) => (e: Error) => console.error(`Firestore ${what}:`, e)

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

  const activity = useLive<Activity>(uid, noActivity, (id, set) =>
    onSnapshot(doc(db, 'users', id, 'private', 'activity'), (d) => set({ ...noActivity, ...d.data() }), logErr('activity')))

  const hosted = useLive<TaraEvent[]>(uid, [], (_, set) =>
    onSnapshot(collection(db, 'events'), (snap) => {
      const list = snap.docs.map((d) => {
        const { createdAt, ...e } = d.data({ serverTimestamps: 'estimate' }) as StoredEvent
        return { ...e, id: d.id, postedDaysAgo: daysSince(createdAt), _t: createdAt?.toMillis() ?? Date.now() }
      })
      set(list.sort((a, b) => b._t - a._t).map(({ _t, ...e }) => e))
    }, logErr('events')))

  const joins = useLive<Join[]>(uid, [], (_, set) =>
    onSnapshot(collection(db, 'joins'), (snap) => set(snap.docs.map((d) => d.data() as Join)), logErr('joins')))

  const value = useMemo<Ctx>(() => {
    const profile = uid ? profiles?.[uid] : undefined
    // Right after sign-up the profile doc may not have synced yet; fall back to the auth record.
    const me: User | null = uid ? profile ?? {
      id: uid, name: authUser?.displayName || authUser?.email?.split('@')[0] || 'Traveler', handle: uid.slice(0, 8),
      avatar: '/img/avatars/me.jpg', bio: ['✈️ New to Tara!'], travelBuddies: 0, followers: 0,
    } : null

    const allUsers: Record<string, User> = { ...seedUsers, ...profiles, ...(me ? { [me.id]: me } : {}) }
    const joinersOf = new Map<string, string[]>()
    for (const j of joins) joinersOf.set(j.eventId, [...(joinersOf.get(j.eventId) ?? []), j.uid])
    const withJoiners = (e: TaraEvent): TaraEvent => {
      const extra = (joinersOf.get(e.id) ?? []).filter((x) => !e.joinerIds.includes(x))
      return extra.length ? { ...e, joinerIds: [...e.joinerIds, ...extra] } : e
    }
    const events = [...hosted, ...seedEvents].map(withJoiners)
    const joinedIds = new Set(uid ? joins.filter((j) => j.uid === uid).map((j) => j.eventId) : [])

    const activityRef = () => doc(db, 'users', uid!, 'private', 'activity')
    const toggleIn = (field: keyof Activity, id: string) => {
      if (!uid) return
      const on = activity[field].includes(id)
      setDoc(activityRef(), { [field]: on ? arrayRemove(id) : arrayUnion(id) }, { merge: true }).catch(logErr(field))
    }

    return {
      ready: authUser !== undefined && (!uid || profiles !== null),
      me, account, events,
      getEvent: (id) => events.find((x) => x.id === id),
      getUser: (id) => allUsers[id],
      isJoined: (id) => joinedIds.has(id),
      isStarred: (id) => activity.starred.includes(id),
      isFollowing: (id) => activity.following.includes(id),
      hasRequestedBuddy: (id) => activity.buddyRequests.includes(id),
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
            handle: (a.firstName + '_' + a.lastName).replace(/\s+/g, ''),
            avatar: '/img/avatars/me.jpg', bio: ['✈️ New to Tara!'], travelBuddies: 0, followers: 0,
            createdAt: serverTimestamp(),
          })
          b.set(doc(db, 'users', user.uid, 'private', 'account'), { ...a, email: a.email.trim() })
          b.set(doc(db, 'users', user.uid, 'private', 'activity'), noActivity)
          await b.commit()
          return null
        } catch (e) { return authMessage(e) }
      },
      resetPassword: async (email) => {
        try { await sendPasswordResetEmail(auth, email.trim()); return null } catch (e) { return authMessage(e) }
      },
      logout: () => signOut(auth),

      toggleJoin: (id) => {
        if (!uid) return
        const ref = doc(db, 'joins', `${id}_${uid}`)
        ;(joinedIds.has(id) ? deleteDoc(ref) : setDoc(ref, { eventId: id, uid, at: serverTimestamp() })).catch(logErr('join'))
      },
      toggleStar: (id) => toggleIn('starred', id),
      toggleFollow: (id) => toggleIn('following', id),
      requestBuddy: (id) => { if (!activity.buddyRequests.includes(id)) toggleIn('buddyRequests', id) },
      hostEvent: (e) => {
        // Generate the id up front so the caller can navigate straight to the new event;
        // Firestore shows the pending write locally right away.
        const ref = doc(collection(db, 'events'))
        setDoc(ref, { ...e, hostId: uid!, views: 0, joinerIds: [], interestedIds: [], interestedExtra: 0, createdAt: serverTimestamp() })
          .catch(logErr('host event'))
        return ref.id
      },
    }
  }, [authUser, uid, profiles, account, activity, hosted, joins])

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useStore() {
  const c = useContext(StoreContext)
  if (!c) throw new Error('useStore outside StoreProvider')
  return c
}
