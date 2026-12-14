import { useRef, useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { BackButton, Field, PrimaryButton, Screen, SectionTitle } from '../components/ui'
import { Icon } from '../components/Icon'
import { HANDLE_RE, useStore } from '../store'
import { squareAvatar } from '../images'

const MAX_BIO_LINES = 4
const MAX_BIO_LINE = 60

export function EditProfile() {
  const { me, account } = useStore()
  if (!me) return <Navigate to="/login" replace />
  // Wait for the private account doc so first/last name start out right.
  return <EditProfileForm key={account ? 'loaded' : 'loading'} />
}

function EditProfileForm() {
  const { me, account, updateProfile } = useStore()
  const nav = useNavigate()
  const fileRef = useRef<HTMLInputElement>(null)
  const [fallbackFirst, ...rest] = me!.name.split(' ')

  const [avatar, setAvatar] = useState(me!.avatar)
  const [firstName, setFirstName] = useState(account?.firstName ?? fallbackFirst)
  const [lastName, setLastName] = useState(account?.lastName ?? rest.join(' '))
  const [handle, setHandle] = useState(me!.handle)
  const [bio, setBio] = useState((me!.bio ?? []).join('\n'))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<'photo' | 'save' | null>(null)

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return
    setBusy('photo'); setError(null)
    try { setAvatar(await squareAvatar(file)) } catch (e) { setError((e as Error).message) } finally { setBusy(null) }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const lines = bio.split('\n').map((l) => l.trim()).filter(Boolean)
    if (!firstName.trim()) return setError('Add your first name.')
    if (!HANDLE_RE.test(handle)) return setError('Usernames are 3–30 letters, numbers, dots or underscores.')
    if (lines.length > MAX_BIO_LINES) return setError(`Keep your bio to ${MAX_BIO_LINES} lines.`)
    if (lines.some((l) => l.length > MAX_BIO_LINE)) return setError(`Each bio line can be up to ${MAX_BIO_LINE} characters.`)
    setBusy('save'); setError(null)
    try {
      await updateProfile({ firstName: firstName.trim(), lastName: lastName.trim(), handle, bio: lines, avatar })
      nav('/profile', { replace: true })
    } catch (err) {
      console.error(err)
      setError('Couldn’t save your profile. Check your connection and try again.')
      setBusy(null)
    }
  }

  return (
    <Screen>
      <form onSubmit={submit} noValidate className="max-w-[420px] mx-auto px-6 pt-4 pb-10">
        <header className="flex items-center justify-between">
          <BackButton className="!bg-cream !shadow-none" />
          <h1 className="text-[14px] font-bold">Edit profile</h1>
          <span className="size-[30px]" />
        </header>

        <div className="mt-6 flex flex-col items-center">
          <button type="button" onClick={() => fileRef.current?.click()} aria-label="Change profile photo" className="group press-deep relative">
            <img src={avatar} alt="" className="size-[96px] rounded-full object-cover border-2 border-brand" />
            <span className="absolute inset-0 grid place-items-center rounded-full bg-black/40 text-white opacity-0 group-hover:opacity-100 transition-opacity">
              <Icon name="camera" size={24} />
            </span>
          </button>
          <button type="button" onClick={() => fileRef.current?.click()} className="mt-2 text-[11px] text-brand font-medium">
            {busy === 'photo' ? 'Processing…' : 'Change photo'}
          </button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = '' }} />
        </div>

        <section className="mt-6 space-y-3">
          <SectionTitle>Name</SectionTitle>
          <div className="flex gap-2">
            <Field placeholder="First Name" autoComplete="given-name" value={firstName} maxLength={40} onChange={(e) => { setFirstName(e.target.value); setError(null) }} />
            <Field placeholder="Last Name" autoComplete="family-name" value={lastName} maxLength={40} onChange={(e) => { setLastName(e.target.value); setError(null) }} />
          </div>
        </section>

        <section className="mt-5 space-y-2">
          <SectionTitle>Username</SectionTitle>
          <div className="flex h-9 rounded-[6px] border-2 border-brand overflow-hidden focus-within:ring-2 focus-within:ring-brand/30">
            <span className="grid place-items-center px-2.5 bg-brand text-white text-[12px]">@</span>
            <input aria-label="Username" value={handle} maxLength={30} autoCapitalize="off" spellCheck={false}
              onChange={(e) => { setHandle(e.target.value.replace(/\s+/g, '_')); setError(null) }}
              className="flex-1 px-3 text-[12px] outline-none" />
          </div>
          <p className="text-[9px] text-muted">Letters, numbers, dots and underscores.</p>
        </section>

        <section className="mt-5 space-y-2">
          <SectionTitle>Bio</SectionTitle>
          <textarea aria-label="Bio" value={bio} rows={4} placeholder={'✈️ Weekend island hopper\n📸 Always taking photos'}
            onChange={(e) => { setBio(e.target.value); setError(null) }}
            className="w-full px-3 py-2 rounded-[6px] border-2 border-brand text-[12px] leading-relaxed outline-none resize-none placeholder:text-brand/60 focus:ring-2 focus:ring-brand/30" />
          <p className="text-[9px] text-muted">Up to {MAX_BIO_LINES} short lines. Each line shows on its own.</p>
        </section>

        {error && <p role="alert" key={error} className="mt-4 text-[11px] text-red-600 text-center animate-shake">{error}</p>}
        <PrimaryButton type="submit" disabled={busy !== null} className="mt-6 w-full">{busy === 'save' ? 'Saving…' : 'Save'}</PrimaryButton>
      </form>
    </Screen>
  )
}
