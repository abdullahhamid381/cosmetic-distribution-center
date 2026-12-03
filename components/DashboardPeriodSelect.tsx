'use client';
import {useRouter} from 'next/navigation';
import {useState} from 'react';
import {CalendarDays} from 'lucide-react';
const periods = [
  ['today', 'Today'], ['week', 'This Week'], ['month', 'This Month'],
  ['year', 'This Year'], ['all', 'All Time'], ['custom', 'Custom Range'],
];

export function DashboardPeriodSelect({period, from, to}: {period:string; from:string; to:string}) {
  const router = useRouter();
  const [selection, setSelection] = useState(period);
  const [start, setStart] = useState(from);
  const [end, setEnd] = useState(to);

  return (
    <div className="overview-date-filter">
      <label className="period-select">
        <CalendarDays size={18} aria-hidden="true"/>
        <select aria-label="Dashboard period" value={selection} onChange={event => {
          const next = event.target.value;
          setSelection(next);
          if (next !== 'custom') router.push(`/dashboard?period=${next}`);
        }}>
          {periods.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {selection === 'custom' && (
        <form className="overview-date-range" onSubmit={event => {
          event.preventDefault();
          router.push(`/dashboard?${new URLSearchParams({period:'custom', from:start, to:end})}`);
        }}>
          <label>From<input type="date" required max={end || undefined} value={start} onChange={event => setStart(event.target.value)}/></label>
          <label>To<input type="date" required min={start || undefined} value={end} onChange={event => setEnd(event.target.value)}/></label>
          <button className="overview-download" type="submit">Apply</button>
        </form>
      )}
    </div>
  );
}
