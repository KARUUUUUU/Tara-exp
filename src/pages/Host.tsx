import { useRef, useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { BackButton, Carousel, Field, Pill, Screen, SectionTitle } from '../components/ui'
import { Calendar, type Range } from '../components/Calendar'
import { Icon } from '../components/Icon'
import { LocationPicker } from '../components/LazyMap'
import { useStore, type EventInput } from '../store'
import { shrinkPhoto } from '../images'
import { places, type Amenity, type Highlight, type IconName, type LatLng, type Place, type TaraEvent } from '../data'

const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

/** Pick an icon from what the words are about. */
const iconFor = (text: string, fallback: IconName = 'check'): IconName =>
  /wi-?fi|internet/i.test(text) ? 'wifi'
  : /breakfast|lunch|dinner|food|meal|eat|lechon|seafood|snack/i.test(text) ? 'bread'
  : /drink|bar|cocktail|party/i.test(text) ? 'cocktail'
  : /room|stay|hotel|resort|bed|sleep|camp/i.test(text) ? 'bed'
  : /boat|island|hop|cruise|ferry|kayak|paddle/i.test(text) ? 'boat'
  : /swim|snorkel|dive|surf|falls|river|waves|canyon/i.test(text) ? 'waves'
  : /beach|shore|sand/i.test(text) ? 'umbrella'
  : /sunrise|sunset|sun\b|hike|trek|view/i.test(text) ? 'sun'
  : /night|stars|camp ?fire/i.test(text) ? 'moon'
  : /photo|camera|shoot/i.test(text) ? 'camera'
  : /music|band|gig|concert/i.test(text) ? 'music'
  : /coffee|cafe/i.test(text) ? 'coffee'
  : /park(ing)?\b|van|transfer|ride|car\b/i.test(text) ? 'parking'
  : /palm|coconut|jungle|forest/i.test(text) ? 'palm'
  : /aircon|air-?con/i.test(text) ? 'ac'
  : /bag|gear|kit/i.test(text) ? 'bag'
  : fallback

const GROUP_PRESETS = [2, 4, 6, 8, 10]

/** /host: a new event, optionally prefilled from a place (/host?place=…). */
export function Host() {
  const [params] = useSearchParams()
  return <EventForm place={places.find((p) => p.id === params.get('place'))} />
}

/** /events/:id/edit: the same form, prefilled, for the event's host only. */
export function EditEvent() {
  const { id = '' } = useParams()
  const { getEvent, me } = useStore()
  // Keep the event we opened, so deleting it doesn't yank the page away before we navigate ourselves.
  const [e] = useState(() => getEvent(id))
  if (!e) return <Navigate to="/" replace />
  if (e.hostId !== me?.id) return <Navigate to={`/events/${id}`} replace />
  return <EventForm existing={e} place={places.find((p) => p.id === e.placeId)} />
}

function EventForm({ place, existing }: { place?: Place; existing?: TaraEvent }) {
  const { hostEvent, updateEvent, deleteEvent } = useStore()
  const nav = useNavigate()
  const fileRef = useRef<HTMLInputElement>(null)

  const [images, setImages] = useState<string[]>(existing?.images ?? place?.images ?? [])
  const [title, setTitle] = useState(existing?.title ?? '')
  const [description, setDescription] = useState(existing?.description ?? '')
  const [price, setPrice] = useState(existing ? String(existing.price) : place ? String(place.perPax) : '')
  // the destination is what the maps show; where you'll be (a stay or meeting point) is optional
  const [destination, setDestination] = useState(existing?.location ?? '')
  const [coords, setCoords] = useState<LatLng | undefined>(existing?.coords)
  const [where, setWhere] = useState(existing?.stay ?? place?.address ?? '')
  const [whereCoords, setWhereCoords] = useState<LatLng | undefined>(existing?.stay ? existing.stayCoords : place?.coords)
  const [region, setRegion] = useState(existing?.region ?? '')
  const [dates, setDates] = useState<Range>(existing ? { start: existing.start, end: existing.end } : { start: null, end: null })
  const [inclusion, setInclusion] = useState('')
  const [inclusions, setInclusions] = useState<string[]>((existing?.inclusions ?? place?.amenities ?? []).map((a) => a.label))
  const [stops, setStops] = useState<Highlight[]>(existing?.highlights ?? [])
  const [stopTitle, setStopTitle] = useState('')
  const [stopText, setStopText] = useState('')
  const [group, setGroup] = useState<number | null>(existing?.maxGroup ?? null)
  const [customGroup, setCustomGroup] = useState(existing?.maxGroup && !GROUP_PRESETS.includes(existing.maxGroup) ? String(existing.maxGroup) : '')
  const joined = existing?.joinerIds.length ?? 0
  const today = todayIso()
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState<'save' | 'delete' | null>(null)
  const [attempt, setAttempt] = useState(0) // re-keys the error box so it shakes on every failed submit

  const linkedPlace = place && where === place.address ? place : places.find((p) => where && p.address.toLowerCase() === where.toLowerCase())

  const addImages = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    try { const urls = await Promise.all([...files].slice(0, 6).map((f) => shrinkPhoto(f))); setImages((prev) => [...urls, ...prev].slice(0, 8)) }
    catch (err) { setErrors([(err as Error).message]); setAttempt((n) => n + 1) }
    finally { setBusy(false) }
  }

  const addInclusion = () => { const v = inclusion.trim(); if (v && !inclusions.includes(v)) setInclusions([...inclusions, v]); setInclusion('') }
  const addStop = () => {
    const t = stopTitle.trim(), x = stopText.trim()
    if (!t || stops.some((s) => s.title === t)) return
    setStops([...stops, { icon: iconFor(`${t} ${x}`, 'sun'), title: t, text: x }]); setStopTitle(''); setStopText('')
  }
  const moveStop = (i: number, d: -1 | 1) => { const s = [...stops]; [s[i], s[i + d]] = [s[i + d], s[i]]; setStops(s) }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const errs: string[] = []
    if (!images.length) errs.push('Add at least one image')
    if (!title.trim()) errs.push('Add a title')
    if (!description.trim()) errs.push('Add a description')
    if (!(+price > 0)) errs.push('Set a cost per person')
    if (!destination.trim()) errs.push('Say where the trip is going')
    else if (!coords) errs.push('“Where to?” isn’t pinned yet: wait for the search to finish, or tap the map')
    if (!dates.start) errs.push('Pick your dates')
    else if (dates.start < today && dates.start !== existing?.start) errs.push('Pick dates that haven’t passed yet')
    if (group !== null && group < 2) errs.push('A group needs at least 2 people')
    if (group !== null && group < joined) errs.push(`${joined} people have already joined, so the group can’t be smaller than ${joined}`)
    if (stopTitle.trim()) errs.push('Add or clear the itinerary stop you started')
    setErrors(errs)
    if (errs.length) { setAttempt((n) => n + 1); document.getElementById('host-errors')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return }

    const inclusionIcon = (label: string): Amenity['icon'] =>
      existing?.inclusions.find((a) => a.label === label)?.icon ?? place?.amenities.find((a) => a.label === label)?.icon ?? iconFor(label)
    const typedRegion = destination.includes(',') ? destination.split(',').pop()!.trim() : ''
    const stay = where.trim() || undefined

    const input: EventInput = {
      title: title.trim(), description: description.trim(),
      location: destination.trim(), region: region || typedRegion || destination.trim(), coords,
      stay, stayCoords: stay ? whereCoords ?? linkedPlace?.coords : undefined,
      start: dates.start!, end: dates.end ?? dates.start!, price: Math.round(+price), images,
      highlights: stops, inclusions: inclusions.map((label) => ({ icon: inclusionIcon(label), label })),
      maxGroup: group, placeId: linkedPlace?.id,
    }
    if (!existing) return nav(`/events/${hostEvent(input)}`, { replace: true })

    setSaving('save')
    try {
      await updateEvent(existing.id, input)
      nav(`/events/${existing.id}`, { replace: true })
    } catch (err) {
      console.error(err)
      setSaving(null); setErrors(['Couldn’t save your changes. Check your connection and try again.']); setAttempt((n) => n + 1)
    }
  }

  const remove = async () => {
    if (!existing) return
    const people = existing.joinerIds.length
    if (!confirm(`Delete “${existing.title}”?${people ? ` ${people} ${people === 1 ? 'person has' : 'people have'} joined it.` : ''} This can’t be undone.`)) return
    setSaving('delete')
    try {
      await deleteEvent(existing.id)
      nav('/profile', { replace: true })
    } catch (err) {
      console.error(err)
      setSaving(null); setErrors(['Couldn’t delete the event. Check your connection and try again.']); setAttempt((n) => n + 1)
    }
  }

  return (
    <Screen footer={
      <div className="h-[54px] shrink-0 bg-paper border-t border-line px-[15px] flex items-center gap-2 lg:justify-end lg:px-8">
        {existing && (
          <button type="button" onClick={remove} disabled={saving !== null} aria-label="Delete event"
            className="press-deep h-[39px] shrink-0 flex items-center gap-1.5 px-3 rounded-[6px] border border-red-300 text-red-600 text-[13px] hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40 disabled:opacity-50">
            <Icon name="trash" size={16} />{saving === 'delete' ? 'Deleting…' : <span className="hidden lg:inline">Delete event</span>}
          </button>
        )}
        <button form="host-form" type="submit" disabled={saving !== null}
          className="lg:w-[280px] w-full h-[39px] rounded-[6px] bg-brand text-white text-[18px] font-medium hover:brightness-105 disabled:opacity-60">
          {existing ? (saving === 'save' ? 'Saving…' : 'Save changes') : 'Host'}
        </button>
      </div>
    }>
      <form id="host-form" onSubmit={submit} noValidate className="lg:grid lg:grid-cols-[1.15fr_1fr] lg:gap-x-10 lg:items-start lg:px-8 lg:pt-5 lg:pb-10">
        <h1 className="hidden lg:block lg:col-span-2 mb-3 text-[20px] font-bold">{existing ? 'Edit event' : 'Host an event'}</h1>
        <div className="relative h-[280px] lg:sticky lg:top-5 lg:h-[460px] lg:rounded-[12px] lg:overflow-hidden bg-brand-soft">
          {images.length > 0 && <Carousel key={images[0]} images={images} className="h-full animate-fade-in" />}
          {images.length === 0 && (
            <button type="button" onClick={() => fileRef.current?.click()} className="press-none hidden lg:flex absolute inset-0 flex-col items-center justify-center gap-2 text-brand hover:bg-brand/10">
              <Icon name="grid" size={34} />
              <span className="text-[13px] font-medium">Add photos of your trip</span>
              <span className="text-[10px] text-ink/50">Up to 8 images &middot; the first one is the cover</span>
            </button>
          )}
          <BackButton className="absolute left-5 top-4" />
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { addImages(e.target.files); e.target.value = '' }} />
          <div className="absolute right-3 bottom-3 flex gap-2">
            {images.length > 0 && <button type="button" onClick={() => setImages([])} className="h-5 px-2.5 rounded-full bg-black/70 text-white text-[8px]">Clear</button>}
            <button type="button" onClick={() => fileRef.current?.click()} className="h-5 px-2.5 flex items-center gap-1.5 rounded-full bg-black/70 text-brand text-[8px]">
              {busy ? 'Adding…' : 'Add Images'} <Icon name="grid" size={10} />
            </button>
          </div>
        </div>

        <div className="px-[22px] py-5 space-y-6 lg:px-0 lg:pt-0">
          {errors.length > 0 && (
            <div id="host-errors" key={attempt} role="alert" className="p-3 rounded-[6px] bg-red-50 border border-red-200 text-[11px] text-red-700 dark:bg-red-950/40 dark:border-red-900 dark:text-red-300 animate-shake">
              {errors.map((e) => <p key={e}>&bull; {e}</p>)}
            </div>
          )}

          <section className="space-y-3">
            <SectionTitle>Information</SectionTitle>
            <div className="px-2 space-y-3">
              <Field placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} className="border" />
              <textarea aria-label="Description" placeholder="Description" value={description} onChange={(e) => setDescription(e.target.value)} rows={3}
                className="w-full px-3 py-2 rounded-[6px] border border-brand text-[12px] outline-none resize-none placeholder:text-brand/80 focus:ring-2 focus:ring-brand/30" />
            </div>
          </section>

          <section className="space-y-3">
            <SectionTitle>Where to?</SectionTitle>
            <div className="px-2">
              <LocationPicker autoPin label="Where to?" placeholder="e.g. Kawasan Falls, Cebu" address={destination} coords={coords}
                emptyHint="Type where the trip is going, or tap the map. This is the spot shown on the Explore map."
                pinnedHint="This spot shows on the Explore map. Drag the pin to move it."
                onChange={(n) => { setDestination(n.address); setCoords(n.coords); if (n.region !== undefined) setRegion(n.region) }} />
            </div>
          </section>

          <section className="space-y-2">
            <SectionTitle>Price</SectionTitle>
            <div className="px-2">
              <div className="flex items-center h-9 px-3 rounded-[6px] border border-brand focus-within:ring-2 focus-within:ring-brand/30">
                <span className="text-[12px] text-brand mr-1">{'₱'}</span>
                <input aria-label="Cost per Person" inputMode="numeric" placeholder="Cost per Person" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))}
                  className="flex-1 text-[12px] outline-none placeholder:text-brand/80" />
              </div>
              <p className="mt-1 text-[8px]">Tax and Fees are not yet included</p>
            </div>
          </section>

          <section className="space-y-3">
            <SectionTitle>Where you&rsquo;ll be (optional)</SectionTitle>
            <div className="px-2">
              <LocationPicker label="Where you’ll be" placeholder="Where you’ll stay or meet up" address={where} coords={whereCoords}
                emptyHint="Where the group stays or meets. Only shown on the event page, not on the Explore map."
                pinnedHint="Only shown on the event page, not on the Explore map. Drag the pin to move it."
                suggestions={places.map((p) => ({ label: p.name, address: p.address, coords: p.coords }))}
                onChange={(n) => { setWhere(n.address); setWhereCoords(n.address.trim() ? n.coords : undefined) }} />
              {linkedPlace && (
                <p className="mt-1.5 flex items-center gap-1 text-[9px]"><Icon name="home" size={11} className="text-brand" />Staying at <b className="font-medium">{linkedPlace.name}</b></p>
              )}
            </div>
          </section>

          <section className="space-y-3">
            <SectionTitle>Itinerary</SectionTitle>
            <div className="px-2 space-y-2">
              {stops.length > 0 && (
                <ol className="space-y-1.5">
                  {stops.map((st, i) => (
                    <li key={st.title} className="flex items-start gap-2 p-2 rounded-[6px] bg-cream animate-bounce-in">
                      <span className="grid place-items-center size-5 shrink-0 rounded-full bg-brand text-black text-[9px] font-bold">{i + 1}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] font-medium flex items-center gap-1"><Icon name={st.icon} size={12} className="text-brand shrink-0" />{st.title}</p>
                        {st.text && <p className="text-[9px] text-ink/70 leading-snug">{st.text}</p>}
                      </div>
                      <div className="flex shrink-0">
                        <button type="button" aria-label={`Move ${st.title} up`} disabled={i === 0} onClick={() => moveStop(i, -1)} className="p-0.5 text-muted disabled:opacity-30 rotate-90"><Icon name="chevron-left" size={12} /></button>
                        <button type="button" aria-label={`Move ${st.title} down`} disabled={i === stops.length - 1} onClick={() => moveStop(i, 1)} className="p-0.5 text-muted disabled:opacity-30 -rotate-90"><Icon name="chevron-left" size={12} /></button>
                        <button type="button" aria-label={`Remove ${st.title}`} onClick={() => setStops(stops.filter((x) => x !== st))} className="p-0.5 text-muted"><Icon name="close" size={12} /></button>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
              {stops.length < 10 && (
                <div className="rounded-[6px] border border-brand focus-within:ring-2 focus-within:ring-brand/30">
                  <div className="flex items-center h-9 pl-3 pr-1">
                    <input aria-label="Itinerary stop" placeholder={stops.length ? 'Next stop or activity' : 'First stop or activity, e.g. Island hopping'} value={stopTitle} maxLength={50}
                      onChange={(e) => setStopTitle(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addStop() } }}
                      className="flex-1 text-[12px] outline-none placeholder:text-brand/80" />
                    <button type="button" onClick={addStop} aria-label="Add stop" className="press-deep p-1.5 text-brand hover:rotate-90 transition-transform duration-200"><Icon name="plus" size={18} /></button>
                  </div>
                  {stopTitle.trim() && (
                    <input aria-label="Stop details" placeholder="Details (optional)" value={stopText} maxLength={160}
                      onChange={(e) => setStopText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addStop() } }}
                      className="w-full h-8 px-3 border-t border-brand/40 text-[11px] outline-none placeholder:text-brand/60 animate-fade-in" />
                  )}
                </div>
              )}
              <p className="text-[8px] text-muted">These show as the trip highlights on your event page, in this order.</p>
            </div>
          </section>

          <section className="space-y-3">
            <SectionTitle>Inclusions</SectionTitle>
            <div className="px-2">
              <div className="flex items-center h-9 pl-3 pr-1 rounded-[6px] border border-brand">
                <input aria-label="Inclusions" placeholder="What’s included, e.g. Breakfast" value={inclusion} onChange={(e) => setInclusion(e.target.value)} maxLength={40}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addInclusion() } }} className="flex-1 text-[12px] outline-none placeholder:text-brand/80" />
                <button type="button" onClick={addInclusion} aria-label="Add inclusion" className="press-deep p-1.5 text-brand hover:rotate-90 transition-transform duration-200"><Icon name="plus" size={18} /></button>
              </div>
              {inclusions.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {inclusions.map((i) => (
                    <span key={i} className="flex items-center gap-1 h-6 pl-2.5 pr-1 rounded-full bg-cream text-[10px] animate-bounce-in">
                      {i}<button type="button" aria-label={`Remove ${i}`} onClick={() => setInclusions(inclusions.filter((x) => x !== i))} className="p-0.5 text-muted"><Icon name="close" size={10} /></button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className="space-y-3">
            <SectionTitle>Date</SectionTitle>
            <div className="px-2 lg:max-w-[380px]">
              <Calendar value={dates} onChange={setDates} min={existing && existing.start < today ? existing.start : today} />
            </div>
          </section>

          <section className="space-y-3">
            <SectionTitle>Group Size</SectionTitle>
            <div className="flex flex-wrap gap-2 justify-between">
              {GROUP_PRESETS.map((g) => <Pill key={g} active={group === g && !customGroup} onClick={() => { setGroup(g); setCustomGroup('') }}>{g}</Pill>)}
              <Pill active={group === null} onClick={() => { setGroup(null); setCustomGroup('') }}>No Limit</Pill>
            </div>
            <div className="px-2 flex items-center gap-2 text-[10px]">
              <label htmlFor="group-custom">Or exactly</label>
              <input id="group-custom" inputMode="numeric" placeholder="e.g. 15" value={customGroup}
                onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 3); setCustomGroup(v); setGroup(v ? +v : null) }}
                className={`w-16 h-7 px-2 rounded-[6px] border text-[11px] outline-none focus:ring-2 focus:ring-brand/30 ${customGroup ? 'border-brand' : 'border-line'}`} />
              <span className="text-muted">people{joined > 0 ? ` · ${joined} joined so far` : ''}</span>
            </div>
          </section>
        </div>
      </form>
    </Screen>
  )
}
