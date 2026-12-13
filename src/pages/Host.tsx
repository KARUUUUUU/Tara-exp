import { useRef, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { BackButton, Carousel, Field, Pill, Screen, SectionTitle } from '../components/ui'
import { Calendar, type Range } from '../components/Calendar'
import { Icon } from '../components/Icon'
import { useStore } from '../store'
import { places, type Amenity } from '../data'

/** Downscale an uploaded photo to a JPEG data URL of at most ~110 KB, so up to 8 of them
 *  fit in one Firestore event document (1 MiB limit). */
function shrink(file: File, max = 900, budget = 110_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const s = Math.min(1, max / img.width)
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      let q = 0.72, out = c.toDataURL('image/jpeg', q)
      while (out.length > budget && q > 0.35) out = c.toDataURL('image/jpeg', (q -= 0.08))
      if (out.length > budget) return resolve(shrink(file, Math.round(max * 0.75), budget))
      resolve(out)
    }
    img.onerror = reject
    img.src = url
  })
}

export function Host() {
  const [params] = useSearchParams()
  const place = places.find((p) => p.id === params.get('place'))
  const { hostEvent } = useStore()
  const nav = useNavigate()
  const fileRef = useRef<HTMLInputElement>(null)

  const [images, setImages] = useState<string[]>(place?.images ?? [])
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [price, setPrice] = useState(place ? String(place.perPax) : '')
  const [where, setWhere] = useState(place?.address ?? '')
  const [dates, setDates] = useState<Range>({ start: null, end: null })
  const [inclusion, setInclusion] = useState('')
  const [inclusions, setInclusions] = useState<string[]>(place?.amenities.map((a) => a.label) ?? [])
  const [itinerary, setItinerary] = useState<string | null>(null)
  const [group, setGroup] = useState<number | null>(null)
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0) // re-keys the error box so it shakes on every failed submit

  const linkedPlace = place ?? places.find((p) => where && p.address.toLowerCase() === where.toLowerCase())

  const addImages = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    try { const urls = await Promise.all([...files].slice(0, 6).map((f) => shrink(f))); setImages((prev) => [...urls, ...prev].slice(0, 8)) }
    finally { setBusy(false) }
  }

  const addInclusion = () => { const v = inclusion.trim(); if (v && !inclusions.includes(v)) setInclusions([...inclusions, v]); setInclusion('') }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const errs: string[] = []
    if (!images.length) errs.push('Add at least one image')
    if (!title.trim()) errs.push('Add a title')
    if (!description.trim()) errs.push('Add a description')
    if (!(+price > 0)) errs.push('Set a cost per person')
    if (!where.trim()) errs.push('Say where you’ll be')
    if (!dates.start) errs.push('Pick your dates')
    setErrors(errs)
    if (errs.length) { setAttempt((n) => n + 1); document.getElementById('host-errors')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return }

    const iconFor = (label: string): Amenity['icon'] =>
      place?.amenities.find((a) => a.label === label)?.icon ?? (/wi-?fi/i.test(label) ? 'wifi' : /breakfast|food|meal/i.test(label) ? 'bread' : /room|stay|hotel/i.test(label) ? 'bed' : /boat|island/i.test(label) ? 'boat' : 'check')

    const id = hostEvent({
      title: title.trim(), description: description.trim() + (itinerary ? `\n\nItinerary attached: ${itinerary}` : ''),
      location: where.trim(), region: where.split(',').pop()!.trim(),
      start: dates.start!, end: dates.end ?? dates.start!, price: Math.round(+price), images,
      highlights: [], inclusions: inclusions.map((label) => ({ icon: iconFor(label), label })),
      maxGroup: group, placeId: linkedPlace?.id,
    })
    nav(`/events/${id}`, { replace: true })
  }

  return (
    <Screen footer={
      <div className="h-[54px] shrink-0 bg-white border-t border-line px-[15px] flex items-center lg:justify-end lg:px-8">
        <button form="host-form" type="submit" className="lg:w-[280px] w-full h-[39px] rounded-[6px] bg-brand text-white text-[18px] font-medium hover:brightness-105">Host</button>
      </div>
    }>
      <form id="host-form" onSubmit={submit} noValidate className="lg:grid lg:grid-cols-[1.15fr_1fr] lg:gap-x-10 lg:items-start lg:px-8 lg:pt-5 lg:pb-10">
        <h1 className="hidden lg:block lg:col-span-2 mb-3 text-[20px] font-bold">Host an event</h1>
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
            {images.length > 0 && <button type="button" onClick={() => setImages([])} className="h-5 px-2.5 rounded-full bg-ink/70 text-white text-[8px]">Clear</button>}
            <button type="button" onClick={() => fileRef.current?.click()} className="h-5 px-2.5 flex items-center gap-1.5 rounded-full bg-ink/70 text-brand text-[8px]">
              {busy ? 'Adding…' : 'Add Images'} <Icon name="grid" size={10} />
            </button>
          </div>
        </div>

        <div className="px-[22px] py-5 space-y-6 lg:px-0 lg:pt-0">
          {errors.length > 0 && (
            <div id="host-errors" key={attempt} role="alert" className="p-3 rounded-[6px] bg-red-50 border border-red-200 text-[11px] text-red-700 animate-shake">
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
            <SectionTitle>Where you&rsquo;ll be</SectionTitle>
            <div className="px-2 space-y-3">
              <div className="flex h-8 rounded-[6px] border border-brand overflow-hidden">
                <input aria-label="Where will you be?" placeholder="Where will you be?" value={where} onChange={(e) => setWhere(e.target.value)} list="host-places"
                  className="flex-1 px-2.5 text-[10px] outline-none placeholder:text-brand/80" />
                <datalist id="host-places">{places.map((p) => <option key={p.id} value={p.address}>{p.name}</option>)}</datalist>
                <span className="grid place-items-center w-9 bg-brand text-white"><Icon name="map" size={16} /></span>
              </div>
              {linkedPlace && (
                <div className="relative h-[156px] rounded-[6px] border border-brand overflow-hidden">
                  <img src="/img/map/hosting.png" alt="" className="w-full h-full object-cover" />
                  <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 grid place-items-center size-10 rounded-full bg-brand/40">
                    <span className="grid place-items-center size-6 rounded-full bg-brand text-ink"><Icon name="home" size={14} /></span>
                  </span>
                  <span className="absolute left-2 bottom-2 px-2 py-0.5 rounded-full bg-white/90 text-[9px] font-medium">{linkedPlace.name}</span>
                </div>
              )}
            </div>
          </section>

          <section className="space-y-3">
            <SectionTitle>Itinerary / Inclusions</SectionTitle>
            <div className="px-2">
              <div className="flex items-center h-9 pl-3 pr-1 rounded-[6px] border border-brand">
                <input aria-label="Inclusions" placeholder="Inclusions" value={inclusion} onChange={(e) => setInclusion(e.target.value)}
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
              <label className="mt-2 flex items-center justify-center gap-1 text-[10px] text-brand cursor-pointer">
                {itinerary ?? 'Attach Itinerary'} <Icon name="clip" size={12} />
                <input type="file" accept=".pdf,.doc,.docx,.txt,image/*" hidden onChange={(e) => setItinerary(e.target.files?.[0]?.name ?? null)} />
              </label>
            </div>
          </section>

          <section className="space-y-3">
            <SectionTitle>Date</SectionTitle>
            <div className="px-2 lg:max-w-[380px]">
              <Calendar value={dates} onChange={setDates} initialMonth="2027-07-01" />
            </div>
          </section>

          <section className="space-y-3">
            <SectionTitle>Group Size</SectionTitle>
            <div className="flex justify-between">
              {[2, 3, 4, 5].map((g) => <Pill key={g} active={group === g} onClick={() => setGroup(g)}>{g}</Pill>)}
              <Pill active={group === null} onClick={() => setGroup(null)}>No Limit</Pill>
            </div>
          </section>
        </div>
      </form>
    </Screen>
  )
}
