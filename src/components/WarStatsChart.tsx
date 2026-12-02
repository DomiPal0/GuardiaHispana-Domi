import { useMemo, useState } from 'react';
import type { WarEntry } from '../types';

interface WarStatsChartProps {
  wars: WarEntry[];
}

type ChartMode = 'year' | 'recent12';

interface Bucket {
  key: string;
  label: string;
  wins: number;
  losses: number;
  draws: number;
  netGlory: number;
}

const MONTH_NAMES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

function parseResult(raw: string): number {
  const num = Number((raw || '').replace(/,/g, '').trim());
  return Number.isFinite(num) ? num : 0;
}

export function WarStatsChart({ wars }: WarStatsChartProps) {
  const [mode, setMode] = useState<ChartMode>('recent12');
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const buckets = useMemo<Bucket[]>(() => {
    const map = new Map<string, Bucket>();

    for (const war of wars) {
      const parts = (war.date || '').split('/');
      if (parts.length < 2) continue;
      const year = parts[0];
      const monthIdx = Number(parts[1]) - 1;
      const key = mode === 'year' ? year : `${year}-${parts[1]}`;
      const label =
        mode === 'year'
          ? year
          : `${MONTH_NAMES[monthIdx] ?? parts[1]} ${year.slice(2)}`;

      let bucket = map.get(key);
      if (!bucket) {
        bucket = { key, label, wins: 0, losses: 0, draws: 0, netGlory: 0 };
        map.set(key, bucket);
      }

      const res = parseResult(war.result);
      bucket.netGlory += res;
      if (res > 0) bucket.wins += 1;
      else if (res < 0) bucket.losses += 1;
      else bucket.draws += 1;
    }

    const sorted = Array.from(map.values()).sort((a, b) =>
      a.key.localeCompare(b.key)
    );
    return mode === 'recent12' ? sorted.slice(-12) : sorted;
  }, [wars, mode]);

  const maxTotal = useMemo(() => {
    let max = 1;
    for (const b of buckets) {
      const total = b.wins + b.losses + b.draws;
      if (total > max) max = total;
    }
    return max;
  }, [buckets]);

  const activeBucket = useMemo(() => {
    if (!buckets.length) return null;
    if (hoveredKey) {
      return buckets.find((b) => b.key === hoveredKey) ?? buckets[buckets.length - 1];
    }
    return buckets[buckets.length - 1];
  }, [buckets, hoveredKey]);

  if (!buckets.length) return null;

  const chartHeight = 200;
  const chartWidth = Math.max(buckets.length * 56, 480);
  const padLeft = 32;
  const padRight = 14;
  const padTop = 16;
  const padBottom = 30;
  const plotWidth = chartWidth - padLeft - padRight;
  const plotHeight = chartHeight - padTop - padBottom;
  const slotWidth = plotWidth / buckets.length;
  const barWidth = Math.min(28, Math.max(12, slotWidth * 0.48));

  return (
    <div className="rounded-xl border border-[#262038] bg-[#14111e] p-3.5 sm:p-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-sm font-bold tracking-wide text-[#f4f1f8] sm:text-lg">
            Rendimiento Histórico: Victorias vs Derrotas
          </h2>
          <p className="mt-0.5 text-xs text-[#a69ec0]">
            Toca o pasa el cursor sobre cualquier barra para ver el detalle
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
          <div className="flex items-center gap-3 text-xs text-[#c4b5fd]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#34d399]" />
              Victorias
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#fb7185]" />
              Derrotas
            </span>
          </div>

          <div className="inline-flex rounded-lg border border-[#262038] bg-[#0c0a12] p-0.5">
            <button
              type="button"
              onClick={() => setMode('recent12')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                mode === 'recent12'
                  ? 'bg-[#8b5cf6] text-white'
                  : 'text-[#a69ec0] hover:text-[#f4f1f8]'
              }`}
            >
              Últimos 12 meses
            </button>
            <button
              type="button"
              onClick={() => setMode('year')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                mode === 'year'
                  ? 'bg-[#8b5cf6] text-white'
                  : 'text-[#a69ec0] hover:text-[#f4f1f8]'
              }`}
            >
              Por año
            </button>
          </div>
        </div>
      </div>

      {activeBucket && (
        <div className="mt-3 flex flex-col justify-between gap-2 rounded-lg border border-[#262038] bg-[#0c0a12] px-3 py-2 text-xs sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <span className="font-mono font-bold text-[#e5b84b]">
              {activeBucket.label}
            </span>
            <span className="text-[#857ca1]">·</span>
            <span className="font-mono text-[#a69ec0] tabular-nums">
              {activeBucket.wins + activeBucket.losses + activeBucket.draws} guerras
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums">
            <span className="text-[#34d399]">V: {activeBucket.wins}</span>
            <span className="text-[#fb7185]">D: {activeBucket.losses}</span>
            {activeBucket.draws > 0 && (
              <span className="text-[#fbbf24]">E: {activeBucket.draws}</span>
            )}
            <span className="text-[#f4f1f8]">
              {(
                (activeBucket.wins /
                  Math.max(1, activeBucket.wins + activeBucket.losses + activeBucket.draws)) *
                100
              ).toFixed(1)}
              % vic.
            </span>
            <span
              className={
                activeBucket.netGlory >= 0 ? 'text-[#34d399]' : 'text-[#fb7185]'
              }
            >
              Gloria:{' '}
              {activeBucket.netGlory > 0
                ? `+${activeBucket.netGlory.toLocaleString('en-US')}`
                : activeBucket.netGlory.toLocaleString('en-US')}
            </span>
          </div>
        </div>
      )}

      {/* Responsive SVG Stacked Chart */}
      <div className="mt-3 w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          className="h-44 w-full select-none sm:h-52"
          role="img"
          aria-label="Gráfico de victorias y derrotas de Guardia Hispana"
        >
          {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
            const y = padTop + plotHeight * (1 - tick);
            const val = Math.round(maxTotal * tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  x2={chartWidth - padRight}
                  y1={y}
                  y2={y}
                  stroke="#262038"
                  strokeDasharray={tick === 0 ? undefined : '3 3'}
                />
                <text
                  x={padLeft - 6}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-[#857ca1] font-mono text-[10px]"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {buckets.map((bucket, idx) => {
            const total = bucket.wins + bucket.losses + bucket.draws;
            const xCenter = padLeft + slotWidth * idx + slotWidth / 2;
            const x = xCenter - barWidth / 2;

            const winsH = (bucket.wins / maxTotal) * plotHeight;
            const lossesH = (bucket.losses / maxTotal) * plotHeight;
            const drawsH = (bucket.draws / maxTotal) * plotHeight;

            const yWins = padTop + plotHeight - winsH;
            const yDraws = yWins - drawsH;
            const yLosses = yDraws - lossesH;

            const isActive = activeBucket?.key === bucket.key;

            return (
              <g
                key={bucket.key}
                onMouseEnter={() => setHoveredKey(bucket.key)}
                onClick={() => setHoveredKey(bucket.key)}
                className="cursor-pointer"
              >
                <rect
                  x={padLeft + slotWidth * idx}
                  y={padTop}
                  width={slotWidth}
                  height={plotHeight}
                  fill={isActive ? 'rgba(139, 92, 246, 0.08)' : 'transparent'}
                  rx={4}
                />
                {winsH > 0 && (
                  <rect
                    x={x}
                    y={yWins}
                    width={barWidth}
                    height={winsH}
                    fill="#34d399"
                    opacity={isActive ? 1 : 0.85}
                    rx={2}
                  />
                )}
                {drawsH > 0 && (
                  <rect
                    x={x}
                    y={yDraws}
                    width={barWidth}
                    height={drawsH}
                    fill="#fbbf24"
                    opacity={isActive ? 1 : 0.85}
                  />
                )}
                {lossesH > 0 && (
                  <rect
                    x={x}
                    y={yLosses}
                    width={barWidth}
                    height={lossesH}
                    fill="#fb7185"
                    opacity={isActive ? 1 : 0.85}
                    rx={2}
                  />
                )}
                {total > 0 && (
                  <text
                    x={xCenter}
                    y={Math.max(11, yLosses - 4)}
                    textAnchor="middle"
                    className={`font-mono text-[9px] ${
                      isActive ? 'fill-[#f4f1f8] font-bold' : 'fill-[#857ca1]'
                    }`}
                  >
                    {total}
                  </text>
                )}
                <text
                  x={xCenter}
                  y={chartHeight - 9}
                  textAnchor="middle"
                  className={`font-mono text-[9px] sm:text-[10px] ${
                    isActive ? 'fill-[#e5b84b] font-semibold' : 'fill-[#a69ec0]'
                  }`}
                >
                  {bucket.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
