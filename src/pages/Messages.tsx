import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { BackButton, Screen, useDesktop } from '../components/ui'
import { Icon } from '../components/Icon'
import { useStore } from '../store'
import { users as demoUsers } from '../data'
import { useInbox, useThread, type ChatSummary, type Msg } from '../chat'

/** Not in the Figma file: an inbox backed by Firestore (src/chat.ts), live between real users.
 *  Demo people from data.ts aren't real accounts, so they answer with a canned, unsaved reply.
 *  Phones get Inbox → Chat as two screens; desktop shows them side by side. */

/** Conversation list: existing chats, hosts of events you joined, and a couple of demo people. */
function InboxList({ chats, activeId }: { chats: ChatSummary[]; activeId?: string }) {
  const { events, isJoined, getUser, me } = useStore()
  const byOther = new Map(chats.map((c) => [c.otherId, c]))
  const ids = [...new Set([...chats.map((c) => c.otherId), ...events.filter((e) => isJoined(e.id)).map((e) => e.hostId), 'james', 'luna'])]
  const people = ids.filter((x) => x !== me?.id).map(getUser).filter((u): u is NonNullable<typeof u> => !!u)

  return (
    <ul>
      {people.map((u) => {
        const last = byOther.get(u.id)?.last
        const on = u.id === activeId
        return (
          <li key={u.id}>
            <Link to={`/messages/${u.id}`} replace={!!activeId} aria-current={on ? 'page' : undefined}
              className={`press-none flex items-center gap-3 px-5 py-3 border-b border-line hover:bg-cream/60 active:bg-cream ${on ? 'bg-cream' : ''}`}>
              <img src={u.avatar} alt="" className="size-11 rounded-full object-cover border border-brand" />
              <span className="min-w-0">
                <span className="block text-[13px] font-medium">{u.name}</span>
                <span className="block text-[11px] text-muted truncate">{last ? (last.from === me?.id ? 'You: ' : '') + last.text : 'Say hi 👋'}</span>
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

function DesktopSplit({ list, children }: { list: React.ReactNode; children: React.ReactNode }) {
  return (
    <Screen zoom={false} className="flex overflow-hidden">
      <div className="w-full flex">
        <aside className="w-[380px] shrink-0 flex flex-col border-r border-line">
          <h1 className="desk-zoom px-5 pt-5 pb-3 text-[18px] font-bold border-b border-line">Messages</h1>
          <div className="flex-1 min-h-0 overflow-y-auto"><div className="desk-zoom">{list}</div></div>
        </aside>
        <section className="flex-1 min-w-0 flex flex-col">{children}</section>
      </div>
    </Screen>
  )
}

export function Inbox() {
  const desktop = useDesktop()
  const { me } = useStore()
  const chats = useInbox(me?.id)
  if (desktop) return (
    <DesktopSplit list={<InboxList chats={chats} />}>
      <div className="flex-1 grid place-content-center text-center desk-zoom animate-fade-in">
        <Icon name="chat" size={48} className="mx-auto text-brand" />
        <p className="mt-3 text-[14px] font-medium">Your messages</p>
        <p className="text-[11px] text-muted">Pick a conversation to start planning a trip.</p>
      </div>
    </DesktopSplit>
  )
  return (
    <Screen nav>
      <h1 className="px-5 pt-5 pb-3 text-[18px] font-bold border-b border-line">Messages</h1>
      <InboxList chats={chats} />
    </Screen>
  )
}

/** Keyed by id so switching conversations in the desktop list starts a fresh thread state. */
export function Chat() {
  const { id = '' } = useParams()
  return <ChatScreen key={id} id={id} />
}

function ChatScreen({ id }: { id: string }) {
  const { getUser, me } = useStore()
  const desktop = useDesktop()
  const user = getUser(id)
  const chats = useInbox(me!.id)
  const conv = useThread(me!.id, id, chats.some((c) => c.otherId === id))
  const [canned, setCanned] = useState<Msg[]>([])
  const msgs = [...conv.msgs, ...canned].sort((a, b) => a.at - b.at)
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }, [msgs.length])
  if (!user || id === me!.id) return <Navigate to="/messages" replace />

  const send = (e: FormEvent) => {
    e.preventDefault()
    const t = text.trim(); if (!t) return
    setText(''); setError(null)
    conv.send(t).catch((err) => { console.error(err); setError('Message not sent. Check your connection and try again.'); setText(t) })
    if (id in demoUsers) setTimeout(() => setCanned((m) => [...m, { id: 'c' + Date.now(), from: id, text: `Tara! 😄 (${user.name.split(' ')[0]} is a demo profile, so this reply isn’t real)`, at: Date.now() }]), 900)
  }

  const composer = (
    <form onSubmit={send} className="h-[56px] shrink-0 flex items-center gap-2 px-3 border-t border-line bg-cream">
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder={`Message ${user.name.split(' ')[0]}…`} aria-label="Message" autoFocus={desktop}
        className="flex-1 h-9 px-4 rounded-full border border-brand bg-white text-[12px] outline-none" />
      <button aria-label="Send" className="press-deep grid place-items-center size-9 rounded-full bg-brand text-white hover:brightness-105 disabled:opacity-40" disabled={!text.trim()}><Icon name="pointer" size={16} className="rotate-45" /></button>
    </form>
  )
  const header = (back: boolean) => (
    <header className="sticky top-0 bg-white flex items-center gap-3 px-4 py-3 border-b border-line">
      {back && <BackButton />}
      <Link to={`/users/${user.id}`} className="flex items-center gap-2 hover:underline">
        <img src={user.avatar} alt="" className="size-8 rounded-full object-cover" />
        <span className="text-[13px] font-medium">{user.name}</span>
      </Link>
    </header>
  )
  const thread = (
    <div className="px-4 py-4 space-y-2">
      {msgs.length === 0 && <p className="py-10 text-center text-[11px] text-muted">Start planning your next trip with {user.name.split(' ')[0]}.</p>}
      {msgs.map((m) => (
        <p key={m.id} className={`max-w-[75%] lg:max-w-[60%] w-fit px-3 py-2 rounded-2xl text-[12px] animate-pop-in ${m.from === me!.id ? 'ml-auto bg-brand text-white rounded-br-sm origin-bottom-right' : 'bg-cream rounded-bl-sm origin-bottom-left'}`}>{m.text}</p>
      ))}
      {error && <p role="alert" className="text-center text-[11px] text-red-600">{error}</p>}
      <div ref={end} />
    </div>
  )

  if (desktop) return (
    <DesktopSplit list={<InboxList chats={chats} activeId={id} />}>
      <div className="desk-zoom">{header(false)}</div>
      <div className="flex-1 min-h-0 overflow-y-auto"><div className="desk-zoom">{thread}</div></div>
      <div className="desk-zoom">{composer}</div>
    </DesktopSplit>
  )

  return (
    <Screen footer={composer}>
      {header(true)}
      {thread}
    </Screen>
  )
}
