import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export type TrendPoint = { time: number; value: number | null | undefined };

const dateTime = new Intl.DateTimeFormat(undefined, {
  month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit',
});
const timeOnly = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
const dateOnly = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const shortDateTime = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const numbers = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 });

export function TrendPlot({ points, label, unit, empty }: {
  points: TrendPoint[];
  label: string;
  unit: string;
  empty: string;
}) {
  const rows = points.filter(point => Number.isFinite(point.time)).sort((a, b) => a.time - b.time);
  const measured = rows.filter(point => typeof point.value === 'number' && Number.isFinite(point.value));
  const latest = measured.at(-1);
  if (!latest || latest.value == null) return <p className="trend-empty">{empty}</p>;

  const first = rows[0].time;
  const last = rows.at(-1)!.time;
  const sameDay = new Date(first).toDateString() === new Date(last).toDateString();
  const axisTime = sameDay ? timeOnly : last - first < 3 * 86400000 ? shortDateTime : dateOnly;
  const range = first === last ? dateTime.format(first) : dateTime.formatRange(first, last);
  const step = unit === '°C' ? 0.1 : 1;

  return (
    <figure className="trend-figure">
      <div className="trend-chart-meta">
        <div>
          <div className="trend-meta-label">Latest value</div>
          <strong>{numbers.format(latest.value)}</strong> <span>{unit}</span>
        </div>
        <div>
          <div className="trend-meta-label">{measured.length} {measured.length === 1 ? 'reading' : 'readings'}</div>
          <span>{range}</span>
        </div>
      </div>
      <div className="trend-plot" role="img" aria-label={label}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 12, right: 16, left: 0, bottom: 2 }}>
            <CartesianGrid vertical={false} stroke="var(--color-line)" strokeDasharray="4 4" />
            <XAxis type="number" scale="time" dataKey="time" domain={first === last ? [first - 1000, last + 1000] : [first, last]}
              ticks={first === last ? [first] : undefined} tickFormatter={time => axisTime.format(time)}
              tickMargin={10} minTickGap={24} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'var(--color-muted)' }} />
            <YAxis width={44} allowDecimals={step < 1} domain={[
              (min: number) => Math.floor(min / step - 1) * step,
              (max: number) => Math.ceil(max / step + 1) * step,
            ]} tickFormatter={value => numbers.format(value)} tickLine={false} axisLine={false}
              tick={{ fontSize: 11, fill: 'var(--color-muted)' }} />
            <Tooltip labelFormatter={time => dateTime.format(Number(time))}
              formatter={value => `${numbers.format(Number(value))} ${unit}`}
              contentStyle={{ borderRadius: 10, borderColor: 'var(--color-line)', fontSize: 13 }} />
            <Line dataKey="value" name={label} stroke="var(--color-brand)" strokeWidth={2.5}
              dot={{ r: rows.length <= 24 ? 3 : 2, fill: 'white', strokeWidth: 1.5 }}
              activeDot={{ r: 5 }} connectNulls={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {measured.length < rows.length && <figcaption className="trend-caption">Gaps show times when this measurement was unavailable.</figcaption>}
    </figure>
  );
}
