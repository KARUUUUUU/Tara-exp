import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { BackButton, Screen, useDesktop } from '../components/ui'
import { Icon } from '../components/Icon'
import { useStore } from '../store'

/** Not in the Figma file: a minimal local-only inbox so the Messages tab and chat icons go somewhere.
 *  Phones get Inbox → Chat as two screens; desktop shows them side by side. */

type Msg = { from: 'me' | 'them'; text: string; at: number }
const KEY = 'tara-chats-v1'
const loadChats = (): Record<string, Msg[]> => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') } catch { return {} } }

/** Conversation list. `live` overrides the stored thread for the open chat so its preview updates as you type. */
function InboxList({ activeId, live }: { activeId?: string; live?: Msg[] }) {
  const { events, isJoined, getUser } = useStore()
  const chats = { ...loadChats(), ...(activeId && live ? { [activeId]: live } : {}) }
  const ids = [...new Set([...Object.keys(chats), ...events.filter((e) => isJoined(e.id)).map((e) => e.hostId), 'james', 'luna'])]
  const people = ids.map(getUser).filter((u): u is NonNullable<typeof u> => !!u)

  return (
    <ul>
      {people.map((u) => {
        const last = chats[u.id]?.at(-1)
        const on = u.id === activeId
        return (
          <li key={u.id}>
            <Link to={`/messages/${u.id}`} replace={!!activeId} aria-current={on ? 'page' : undefined}
              className={`press-none flex items-center gap-3 px-5 py-3 border-b border-line hover:bg-cream/60 active:bg-cream ${on ? 'bg-cream' : ''}`}>
              <img src={u.avatar} alt="" className="size-11 rounded-full object-cover border border-brand" />
              <span className="min-w-0">
                <span className="block text-[13px] font-medium">{u.name}</span>
                <span className="block text-[11px] text-muted truncate">{last ? (last.from === 'me' ? 'You: ' : '') + last.text : 'Say hi 👋'}</span>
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
  if (desktop) return (
    <DesktopSplit list={<InboxList />}>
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
      <InboxList />
    </Screen>
  )
}

/** Keyed by id so switching conversations in the desktop list starts a fresh thread state. */
export function Chat() {
  const { id = '' } = useParams()
  return <ChatScreen key={id} id={id} />
}

function ChatScreen({ id }: { id: string }) {
  const { getUser } = useStore()
  const desktop = useDesktop()
  const user = getUser(id)
  const [msgs, setMsgs] = useState<Msg[]>(() => loadChats()[id] ?? [])
  const [text, setText] = useState('')
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => { localStorage.setItem(KEY, JSON.stringify({ ...loadChats(), [id]: msgs })); end.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }, [id, msgs])
  if (!user) return <Navigate to="/messages" replace />

  const send = (e: FormEvent) => {
    e.preventDefault()
    const t = text.trim(); if (!t) return
    setMsgs((m) => [...m, { from: 'me', text: t, at: Date.now() }])
    setText('')
    setTimeout(() => setMsgs((m) => [...m, { from: 'them', text: `Tara! 😄 (${user.name.split(' ')[0]} will reply once messaging is live)`, at: Date.now() }]), 900)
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
      {msgs.map((m, i) => (
        <p key={i} className={`max-w-[75%] lg:max-w-[60%] w-fit px-3 py-2 rounded-2xl text-[12px] animate-pop-in ${m.from === 'me' ? 'ml-auto bg-brand text-white rounded-br-sm origin-bottom-right' : 'bg-cream rounded-bl-sm origin-bottom-left'}`}>{m.text}</p>
      ))}
      <div ref={end} />
    </div>
  )

  if (desktop) return (
    <DesktopSplit list={<InboxList activeId={id} live={msgs} />}>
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
