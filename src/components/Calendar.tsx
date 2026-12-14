import { useState } from 'react'
import { Icon } from './Icon'
import { monthName } from '../data'

export type Range = { start: string | null; end: string | null }

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Month calendar with range selection, styled after the Filters / Hosting date pickers. */
export function Calendar({ value, onChange, initialMonth, min }: { value: Range; onChange: (r: Range) => void; initialMonth?: string; /** earliest pickable day */ min?: string }) {
  const base = new Date((initialMonth ?? value.start ?? min ?? iso(new Date())) + 'T00:00')
  const [cursor, setCursor] = useState(new Date(base.getFullYear(), base.getMonth(), 1))
  const y = cursor.getFullYear(), m = cursor.getMonth()
  const first = new Date(y, m, 1).getDay()
  const days = new Date(y, m + 1, 0).getDate()
  const canGoBack = !min || iso(new Date(y, m, 0)) >= min
  const cells: (string | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => iso(new Date(y, m, i + 1)))]

  const pick = (d: string) => {
    const { start, end } = value
    if (!start || end || d < start) onChange({ start: d, end: null })
    else onChange({ start, end: d })
  }

  return (
    <div className="select-none">
      <div className="flex items-center justify-between px-1 mb-2">
        <button type="button" aria-label="Previous month" disabled={!canGoBack} onClick={() => setCursor(new Date(y, m - 1, 1))} className="p-1 disabled:opacity-25"><Icon name="chevron-left" size={16} /></button>
        <span className="text-[11px] font-medium">{monthName(m)} {y}</span>
        <button type="button" aria-label="Next month" onClick={() => setCursor(new Date(y, m + 1, 1))} className="p-1"><Icon name="chevron-right" size={16} /></button>
      </div>
      <div className="grid grid-cols-7 text-center text-[7px] text-muted mb-1">
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => <span key={d}>{d}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-y-1">
        {cells.map((d, i) => {
          if (!d) return <span key={i} />
          const { start, end } = value
          const past = !!min && d < min
          const isEdge = d === start || d === end
          const inRange = start && end && d > start && d < end
          const rangeBg = start && end && (inRange || (d === start && end !== start) || d === end)
          return (
            <div key={d} className={`relative h-7 grid place-items-center transition-colors duration-200 ${rangeBg ? 'bg-cream' : ''} ${d === start && end ? 'rounded-l-full' : ''} ${d === end ? 'rounded-r-full' : ''}`}>
              <button type="button" onClick={() => pick(d)} disabled={past} aria-pressed={!!isEdge} aria-label={d}
                className={`press-deep size-7 rounded-full text-[9px] disabled:text-ink/25 disabled:line-through disabled:pointer-events-none ${isEdge ? 'bg-brand text-white font-medium animate-bounce-in' : 'hover:bg-cream'}`}>{Number(d.slice(8))}</button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
