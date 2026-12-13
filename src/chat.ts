import { useEffect, useState } from 'react'
import { collection, doc, onSnapshot, orderBy, query, serverTimestamp, where, writeBatch, type Timestamp } from 'firebase/firestore'
import { db } from './firebase'

/** Two-person chats in Firestore: chats/{a}__{b} (members sorted) with a messages subcollection. */

export type Msg = { id: string; from: string; text: string; at: number }
export type ChatSummary = { id: string; otherId: string; last?: Omit<Msg, 'id'> }

type StoredMsg = { from: string; text: string; at: Timestamp | null }

export const chatIdFor = (a: string, b: string) => [a, b].sort().join('__')

/** Every conversation the signed-in user is in, newest first. */
export function useInbox(me: string | undefined) {
  const [chats, setChats] = useState<ChatSummary[]>([])
  useEffect(() => {
    if (!me) return
    const q = query(collection(db, 'chats'), where('members', 'array-contains', me))
    return onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => {
        const { members, last } = d.data({ serverTimestamps: 'estimate' }) as { members: string[]; last?: StoredMsg }
        return {
          id: d.id,
          otherId: members.find((m) => m !== me) ?? me,
          last: last && { from: last.from, text: last.text, at: last.at?.toMillis() ?? Date.now() },
        }
      })
      setChats(list.sort((a, b) => (b.last?.at ?? 0) - (a.last?.at ?? 0)))
    }, (e) => console.error('Firestore chats:', e))
  }, [me])
  return chats
}

/** Messages with `other`. `exists` says whether the chat doc is there yet: until the first message
 *  creates it there is nothing to listen to (and the rules would refuse the read). */
export function useThread(me: string, other: string, exists: boolean) {
  const id = chatIdFor(me, other)
  const [msgs, setMsgs] = useState<Msg[]>([])
  useEffect(() => {
    if (!exists) return
    const q = query(collection(db, 'chats', id, 'messages'), orderBy('at'))
    return onSnapshot(q, (snap) => setMsgs(snap.docs.map((d) => {
      const m = d.data({ serverTimestamps: 'estimate' }) as StoredMsg
      return { id: d.id, from: m.from, text: m.text, at: m.at?.toMillis() ?? Date.now() }
    })), (e) => console.error('Firestore messages:', e))
  }, [id, exists])

  const send = (text: string) => {
    const b = writeBatch(db)
    const last = { from: me, text, at: serverTimestamp() }
    b.set(doc(db, 'chats', id), { members: [me, other].sort(), last }, { merge: true })
    b.set(doc(collection(db, 'chats', id, 'messages')), last)
    return b.commit()
  }
  return { msgs: exists ? msgs : [], send }
}
