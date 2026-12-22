"use client";

import { useEffect, useRef, useState } from "react";

export type Series = { name: string; color: string; values: Array<number | null> };
type Props = {
  title: string;
  note?: string;
  kind: "bar" | "line";
  labels: string[];
  series: Series[];
  format: (value: number) => string;
  /** Number of columns, counted from the right, that are forecasts */
  forecast?: number;
  height?: number;
};

// Picks round numbers for the axis
function ticks(low: number, high: number): number[] {
  const rough = (high - low || 1) / 4, power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough) ?? rough;
  const first = Math.floor(low / step) * step, list = [];
  for (let n = first; n < high + step * 0.999; n += step) list.push(Number(n.toPrecision(12)));
  return list;
}

export function Chart({ title, note, kind, labels, series, format, forecast = 0, height = 260 }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => {
    if (!box.current) return;
    const watcher = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    watcher.observe(box.current);
    return () => watcher.disconnect();
  }, []);

  const values = series.flatMap((item) => item.values).filter((value): value is number => value !== null);
  const low = Math.min(...values), high = Math.max(...values);
  const axis = ticks(kind === "bar" ? Math.min(0, low) : low - (high - low) * 0.12, high);
  const left = Math.max(...axis.map((tick) => format(tick).length)) * 7.4 + 16, top = 14, bottom = 28;
  const right = kind === "line" ? 14 : 0;
  const band = Math.max(width - left - right, 0) / labels.length;
  const y = (value: number) => top + (axis[axis.length - 1] - value) / (axis[axis.length - 1] - axis[0]) * (height - top - bottom);
  const x = (index: number) => left + band * (index + 0.5);
  // On a narrow screen, name only every second or third year
  const every = Math.max(1, Math.ceil(52 / (band || 52)));
  const bar = Math.min(24, (band * 0.7) / series.length - 2);
  const actualCount = labels.length - forecast;
  const path = (points: Array<number | null>, from: number, to: number) => points
    .map((value, index) => (value === null || index < from || index > to ? "" : `${index}:${value}`)).filter(Boolean)
    .map((pair, order) => { const [index, value] = pair.split(":").map(Number); return `${order ? "L" : "M"}${x(index).toFixed(1)} ${y(value).toFixed(1)}`; }).join("");

  return <figure className="chart">
    <figcaption><h3>{title}</h3>{note && <p>{note}</p>}</figcaption>
    {series.length > 1 && <ul className="legend">{series.map((item) => <li key={item.name}><i style={{ background: item.color }} />{item.name}</li>)}</ul>}
    <div className="plot" ref={box} style={{ height }} onPointerLeave={() => setActive(null)}>
      {width > 0 && values.length > 0 && <svg width={width} height={height} role="img" aria-label={`${title}. ${series.map((item) => `${item.name}: ${item.values.map((value, index) => `${labels[index]} ${value === null ? "not available" : format(value)}`).join(", ")}`).join(". ")}`}>
        {forecast > 0 && <rect className="future" x={left + band * actualCount} y={0} width={band * forecast} height={height - bottom + 4} />}
        {axis.map((tick) => <g key={tick}><line className={tick === 0 ? "zero" : "rule"} x1={left} x2={width} y1={y(tick)} y2={y(tick)} /><text x={left - 10} y={y(tick) + 4} textAnchor="end">{format(tick)}</text></g>)}
        {active !== null && <rect className="hover" x={left + band * active} y={top - 6} width={band} height={height - top - bottom + 6} />}
        {labels.map((label, index) => (labels.length - 1 - index) % every === 0 && <text key={label} x={x(index)} y={height - 7} textAnchor="middle">{label}</text>)}
        {kind === "bar" && series.map((item, order) => item.values.map((value, index) => {
          if (value === null) return null;
          const start = x(index) - ((bar + 2) * series.length - 2) / 2 + order * (bar + 2), end = y(value), base = y(0), r = Math.min(4, Math.abs(base - end)), dir = value < 0 ? -1 : 1;
          return <path key={`${item.name}-${index}`} fill={item.color} d={`M${start} ${base}V${end + r * dir}Q${start} ${end} ${start + r} ${end}H${start + bar - r}Q${start + bar} ${end} ${start + bar} ${end + r * dir}V${base}Z`} />;
        }))}
        {kind === "line" && series.map((item) => <g key={item.name}>
          <path className="line" stroke={item.color} d={path(item.values, 0, actualCount - 1)} />
          {forecast > 0 && <path className="line dashed" stroke={item.color} d={path(item.values, actualCount - 1, labels.length)} />}
          {item.values.map((value, index) => value !== null && (index === active || index === labels.length - 1) && <circle key={index} cx={x(index)} cy={y(value)} r={5} fill={item.color} />)}
        </g>)}
        {labels.map((label, index) => <rect key={label} x={left + band * index} y={0} width={band} height={height} fill="transparent" onPointerEnter={() => setActive(index)} onPointerDown={() => setActive(index)} />)}
      </svg>}
      {active !== null && <div className="tooltip" style={x(active) > width / 2 ? { right: width - x(active) + band / 2 + 6 } : { left: x(active) + band / 2 + 6 }}>
        <strong>{labels[active]}{active >= actualCount ? " forecast" : ""}</strong>
        {series.filter((item) => !forecast || item.values[active] !== null).map((item) => <span key={item.name}><i style={{ background: item.color }} />{item.name}<b>{item.values[active] === null ? "—" : format(item.values[active] as number)}</b></span>)}
      </div>}
    </div>
  </figure>;
}

/** A tiny line that shows the direction of a number over the years */
export function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const low = Math.min(...values), span = Math.max(...values) - low || 1;
  const points = values.map((value, index) => [4 + index / (values.length - 1) * 82, 28 - (value - low) / span * 22]);
  const [endX, endY] = points[points.length - 1];
  return <svg className="spark" viewBox="0 0 92 34" aria-hidden="true"><polyline points={points.map((point) => point.join(",")).join(" ")} /><circle cx={endX} cy={endY} r="4" /></svg>;
}
