import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Field, PrimaryButton, Screen, useDesktop } from '../components/ui'
import { Icon } from '../components/Icon'
import { useStore } from '../store'
import { monthName } from '../data'

function Logo({ title }: { title: string }) {
  const desktop = useDesktop()
  // On desktop the brand lives in the photo panel, so the form gets a plain heading.
  if (desktop) return <h1 className="text-[24px] font-bold text-center animate-rise">{title}</h1>
  return <img src="/img/brand/logo.png" alt="Tara!" className="logo-shadow w-[235px] mx-auto animate-bounce-in" />
}

/** Phones: the form fills the screen. Desktop: photo + brand panel on the left, form on the right. */
function AuthFrame({ children }: { children: React.ReactNode }) {
  const desktop = useDesktop()
  if (!desktop) return <Screen>{children}</Screen>
  return (
    <Screen zoom={false} className="grid grid-cols-[1.15fr_1fr] overflow-hidden">
      <section className="relative overflow-hidden bg-brand">
        <img src="/img/events/boracay-3.jpg" alt="" className="absolute inset-0 w-full h-full object-cover animate-fade-in" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-black/20" />
        <div className="relative h-full flex flex-col justify-between p-12 desk-zoom">
          <img src="/img/brand/logo.png" alt="Tara!" className="logo-shadow w-[200px] animate-bounce-in" />
          <div className="text-white animate-rise [animation-delay:150ms]">
            <p className="text-[34px] font-bold leading-tight max-w-[420px]">Find your next trip, and the people to go with.</p>
            <p className="mt-2 text-[14px] text-white/85 max-w-[400px]">Join group trips around the Philippines or host your own and meet travel buddies along the way.</p>
          </div>
        </div>
      </section>
      <div className="overflow-y-auto">
        <div className="desk-zoom max-w-[400px] mx-auto">{children}</div>
      </div>
    </Screen>
  )
}

export function Login() {
  const { login, resetPassword } = useStore()
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [help, setHelp] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const err = await login(email, password)
    setBusy(false)
    if (err) { setError(err); setAttempt((n) => n + 1) }
    else nav('/', { replace: true })
  }

  const forgot = async () => {
    if (!email.trim()) return setHelp('Type your email above, then tap “Forgot your Password?” again.')
    const err = await resetPassword(email)
    setHelp(err ?? `If ${email.trim()} has an account, a reset link is on its way.`)
  }

  return (
    <AuthFrame>
      <form onSubmit={submit} className="min-h-full flex flex-col px-[54px] pt-[120px] pb-6 lg:px-8 lg:pt-20">
        <Logo title="Welcome back" />
        <div key={attempt} className={`mt-[72px] lg:mt-10 space-y-[18px] ${attempt ? 'animate-shake' : ''}`}>
          <Field type="email" placeholder="Email" autoComplete="email" required value={email} onChange={(e) => { setEmail(e.target.value); setError(null) }} />
          <Field type="password" placeholder="Password" autoComplete="current-password" required value={password} onChange={(e) => { setPassword(e.target.value); setError(null) }} />
        </div>
        {error && <p role="alert" className="mt-3 text-[11px] text-red-600 text-center animate-fade-in">{error}</p>}
        <PrimaryButton type="submit" disabled={busy} className="mt-[38px]">{busy ? 'Logging in…' : 'Login'}</PrimaryButton>
        <button type="button" onClick={forgot} className="mt-2 text-[11px] text-brand">Forgot your Password?</button>
        <div className="my-[28px] -mx-[42px] flex items-center gap-3 text-[9px] text-brand"><span className="flex-1 h-px bg-line" />or<span className="flex-1 h-px bg-line" /></div>
        <Link to="/register" className="h-9 grid place-items-center rounded-[6px] border border-brand text-brand font-bold tracking-[.12em] text-[14px]">SIGN UP</Link>
        {help && <p key={help} className="mt-4 text-[11px] text-muted text-center animate-rise">{help}</p>}
        <button type="button" onClick={() => setHelp('Need a hand? Email support@tara.example and we’ll get back to you.')} className="mt-auto pt-8 text-[11px] text-brand">Need help?</button>
      </form>
    </AuthFrame>
  )
}

const YEARS = Array.from({ length: 80 }, (_, i) => new Date().getFullYear() - 13 - i)

export function Register() {
  const { register } = useStore()
  const nav = useNavigate()
  const [f, setF] = useState({ firstName: '', lastName: '', phone: '', email: '', password: '', month: '6', day: '8', year: String(YEARS[0]), gender: 'Male', custom: '' })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => { setF({ ...f, [k]: e.target.value }); setError(null) }
  const daysIn = new Date(+f.year, +f.month + 1, 0).getDate()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (f.password.length < 6) return setError('Password must be at least 6 characters.')
    if (!/^9\d{9}$/.test(f.phone.replace(/\D/g, ''))) return setError('Enter a 10-digit PH mobile number, e.g. 9171234567.')
    setBusy(true)
    const err = await register({
      firstName: f.firstName.trim(), lastName: f.lastName.trim(), email: f.email, password: f.password,
      phone: '+63' + f.phone.replace(/\D/g, ''),
      birthday: `${f.year}-${String(+f.month + 1).padStart(2, '0')}-${String(Math.min(+f.day, daysIn)).padStart(2, '0')}`,
      gender: f.gender === 'Custom' ? f.custom || 'Custom' : f.gender,
    })
    setBusy(false)
    if (err) setError(err)
    else nav('/', { replace: true })
  }

  const select = 'w-full h-9 pl-3 pr-7 rounded-[6px] border-2 border-brand bg-white text-[12px] text-brand appearance-none outline-none'

  return (
    <AuthFrame>
      <form onSubmit={submit} className="min-h-full flex flex-col px-[35px] pt-[120px] pb-6 lg:px-8 lg:pt-12">
        <Logo title="Create your account" />
        <div className="mt-[52px] lg:mt-8 space-y-[13px]">
          <div className="flex gap-2">
            <Field placeholder="First Name" autoComplete="given-name" required value={f.firstName} onChange={set('firstName')} />
            <Field placeholder="Last Name" autoComplete="family-name" required value={f.lastName} onChange={set('lastName')} />
          </div>
          <div className="flex h-9 rounded-[6px] border-2 border-brand overflow-hidden">
            <span className="grid place-items-center px-2 bg-brand text-white text-[12px]">+63</span>
            <input aria-label="Phone Number" placeholder="Phone Number" inputMode="tel" autoComplete="tel-national" required value={f.phone} onChange={set('phone')}
              className="flex-1 px-3 text-[12px] outline-none placeholder:text-brand/80" />
          </div>
          <Field type="email" placeholder="Email Address" autoComplete="email" required value={f.email} onChange={set('email')} />
          <Field type="password" placeholder="Password" autoComplete="new-password" required value={f.password} onChange={set('password')} />
        </div>

        <p className="mt-3 mb-1 text-[9px] text-brand">Birthday</p>
        <div className="grid grid-cols-3 gap-3">
          {([['month', Array.from({ length: 12 }, (_, i) => [String(i), monthName(i)])], ['day', Array.from({ length: daysIn }, (_, i) => [String(i + 1), String(i + 1)])], ['year', YEARS.map((y) => [String(y), String(y)])]] as const).map(([k, opts]) => (
            <div key={k} className="relative">
              <select aria-label={k} value={f[k]} onChange={set(k)} className={select}>
                {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <Icon name="chevron-down" size={14} className="absolute right-2 top-1/2 -translate-y-1/2 text-brand pointer-events-none" strokeWidth={2.5} />
            </div>
          ))}
        </div>

        <p className="mt-3 mb-1 text-[9px] text-brand">Gender</p>
        <div role="radiogroup" className="grid grid-cols-3 gap-3">
          {['Male', 'Female', 'Custom'].map((g) => (
            <label key={g} className="flex items-center justify-between h-8 px-3 rounded-[6px] border-2 border-brand text-[11px] text-brand cursor-pointer">
              {g}
              <input type="radio" name="gender" value={g} checked={f.gender === g} onChange={set('gender')} className="accent-brand size-3" />
            </label>
          ))}
        </div>
        {f.gender === 'Custom' && <Field className="mt-3" placeholder="Your gender (optional)" value={f.custom} onChange={set('custom')} />}

        <p className="mt-5 text-[6.5px] leading-snug text-muted">By clicking Sign up, you agree to our Privacy Policy, Terms and Services. You may receive SMS Notifications from us and can opt out any time.</p>
        {error && <p role="alert" key={error} className="mt-2 text-[11px] text-red-600 text-center animate-shake">{error}</p>}
        <PrimaryButton type="submit" disabled={busy} className="mt-3">{busy ? 'Creating account…' : 'Sign Up'}</PrimaryButton>
        <Link to="/login" className="mt-3 text-center text-[11px] text-brand">Already have an account? Log in</Link>
      </form>
    </AuthFrame>
  )
}
