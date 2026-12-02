import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pencil,
  RotateCcw,
  Save,
  Search,
  Star,
  X,
} from 'lucide-react';
import type { WarEntry } from '../types';
import type { GitHubConfig } from '../utils/githubSync';
import { WarStatsChart } from './WarStatsChart';

interface WarHistoryTabProps {
  wars: WarEntry[];
  filteredWars: WarEntry[];
  search: string;
  onSearchChange: (value: string) => void;
  outcomeFilter: string;
  onOutcomeFilterChange: (value: string) => void;
  sizeFilter: string;
  onSizeFilterChange: (value: string) => void;
  yearFilter: string;
  onYearFilterChange: (value: string) => void;
  onResetFilters: () => void;
  githubConfig: GitHubConfig;
  onChangeGitHubConfig: (next: GitHubConfig) => void;
  onClearGitHubToken: () => void;
  onSaveWarEdit: (params: {
    war: WarEntry;
    stars: [string, string];
    size: string;
  }) => Promise<void>;
  showGitHubModal: boolean;
  onOpenGitHubModal: () => void;
  onCloseGitHubModal: () => void;
}

const PAGE_SIZE = 25;
const MIN_EDITABLE_DATE = '2026/11/18';
const SIZE_OPTIONS = [
  '10 v 10',
  '15 v 15',
  '20 v 20',
  '25 v 25',
  '30 v 30',
  '40 v 40',
  '50 v 50',
  '—',
];

function parseSignedGlory(raw: string): number {
  const num = Number((raw || '').replace(/,/g, '').trim());
  return Number.isFinite(num) ? num : 0;
}

export function WarHistoryTab({
  wars,
  filteredWars,
  search,
  onSearchChange,
  outcomeFilter,
  onOutcomeFilterChange,
  sizeFilter,
  onSizeFilterChange,
  yearFilter,
  onYearFilterChange,
  onResetFilters,
  githubConfig,
  onChangeGitHubConfig,
  onClearGitHubToken,
  onSaveWarEdit,
  showGitHubModal,
  onOpenGitHubModal,
  onCloseGitHubModal,
}: WarHistoryTabProps) {
  const [page, setPage] = useState(1);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [draftStarsLeft, setDraftStarsLeft] = useState('');
  const [draftStarsRight, setDraftStarsRight] = useState('');
  const [draftSize, setDraftSize] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const hasToken = Boolean(githubConfig.token.trim());
  const isGitHubReady = Boolean(
    hasToken && githubConfig.repo.trim().includes('/')
  );
  const canEditWar = (war: WarEntry) =>
    hasToken && (war.date || '').trim() >= MIN_EDITABLE_DATE;

  const summary = useMemo(() => {
    let wins = 0;
    let losses = 0;
    let draws = 0;
    let closeWars = 0;
    let timeWars = 0;
    let currentStreak = 0;
    let streakType: 'W' | 'L' | 'D' | null = null;

    for (let i = 0; i < wars.length; i++) {
      const war = wars[i];
      const res = parseSignedGlory(war.result);
      const outcome: 'W' | 'L' | 'D' = res > 0 ? 'W' : res < 0 ? 'L' : 'D';
      if (outcome === 'W') wins++;
      else if (outcome === 'L') losses++;
      else draws++;

      if (i === 0) {
        streakType = outcome;
        currentStreak = 1;
      } else if (streakType === outcome && currentStreak === i) {
        currentStreak++;
      }

      if (war.notes.includes('Close War')) closeWars++;
      if (war.notes.includes('Time War')) timeWars++;
    }

    const total = wars.length;
    const winRate = total > 0 ? ((wins / total) * 100).toFixed(1) : '0.0';
    return {
      total,
      wins,
      losses,
      draws,
      closeWars,
      timeWars,
      winRate,
      currentStreak,
      streakType,
    };
  }, [wars]);

  const years = useMemo(() => {
    const set = new Set<string>();
    for (const war of wars) {
      const y = (war.date || '').split('/')[0];
      if (y) set.add(y);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [wars]);

  const sizes = useMemo(() => {
    const set = new Set<string>();
    for (const war of wars) {
      if (war.size && war.size !== '—') set.add(war.size);
    }
    return Array.from(set).sort((a, b) => {
      const na = parseInt(a, 10) || 0;
      const nb = parseInt(b, 10) || 0;
      return na - nb;
    });
  }, [wars]);

  const totalPages = Math.max(1, Math.ceil(filteredWars.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredWars.slice(start, start + PAGE_SIZE);
  }, [filteredWars, safePage]);

  const hasActiveFilters =
    search.trim() !== '' ||
    outcomeFilter !== 'all' ||
    sizeFilter !== 'all' ||
    yearFilter !== 'all';

  const getRowKey = (war: WarEntry) => `${war.date}|${war.right.name}`;

  const startEditWar = (war: WarEntry) => {
    setEditingKey(getRowKey(war));
    setDraftStarsLeft(war.stars[0] === '—' ? '' : war.stars[0] || '');
    setDraftStarsRight(war.stars[1] === '—' ? '' : war.stars[1] || '');
    setDraftSize(war.size || '15 v 15');
    setSaveFeedback(null);
    if (!isGitHubReady) {
      onOpenGitHubModal();
    }
  };

  const handleConfirmEdit = async (war: WarEntry) => {
    if (!isGitHubReady) {
      onOpenGitHubModal();
      setSaveFeedback({
        type: 'err',
        text: 'Configura primero tu repositorio y token de GitHub para guardar los cambios.',
      });
      return;
    }

    setSaving(true);
    setSaveFeedback(null);
    try {
      await onSaveWarEdit({
        war,
        stars: [draftStarsLeft.trim() || '—', draftStarsRight.trim() || '—'],
        size: draftSize.trim() || '—',
      });
      setEditingKey(null);
      setSaveFeedback({
        type: 'ok',
        text: `Guerra vs ${war.right.name} (${war.date}) actualizada en GitHub.`,
      });
    } catch (err) {
      setSaveFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo guardar en GitHub.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* KPI Summary Grid */}
      <div className="grid grid-cols-2 divide-y divide-[#262038] overflow-hidden rounded-xl border border-[#262038] bg-[#14111e] lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div className="p-3.5 sm:p-4">
          <div className="text-xs font-medium text-[#a69ec0]">Guerras Totales</div>
          <div className="mt-1 font-mono text-xl font-bold text-[#f4f1f8] tabular-nums sm:text-2xl">
            {summary.total}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-[#857ca1] tabular-nums">
            Desde {wars[wars.length - 1]?.date ?? '—'}
          </div>
        </div>

        <div className="border-l border-[#262038] p-3.5 sm:p-4 lg:border-l-0">
          <div className="text-xs font-medium text-[#a69ec0]">Victorias</div>
          <div className="mt-1 font-mono text-xl font-bold text-[#34d399] tabular-nums sm:text-2xl">
            {summary.wins}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-[#34d399]/80 tabular-nums">
            {summary.winRate}% ratio
          </div>
        </div>

        <div className="p-3.5 sm:p-4">
          <div className="text-xs font-medium text-[#a69ec0]">Derrotas · Empates</div>
          <div className="mt-1 flex items-baseline gap-2 font-mono text-xl font-bold tabular-nums sm:text-2xl">
            <span className="text-[#fb7185]">{summary.losses}</span>
            <span className="text-sm font-normal text-[#857ca1]">·</span>
            <span className="text-lg text-[#fbbf24]">{summary.draws}</span>
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-[#857ca1] tabular-nums">
            Balance neto +{summary.wins - summary.losses}
          </div>
        </div>

        <div className="border-l border-[#262038] p-3.5 sm:p-4 lg:border-l-0">
          <div className="text-xs font-medium text-[#a69ec0]">Racha Actual</div>
          <div
            className={`mt-1 font-mono text-xl font-bold tabular-nums sm:text-2xl ${
              summary.streakType === 'W'
                ? 'text-[#34d399]'
                : summary.streakType === 'L'
                  ? 'text-[#fb7185]'
                  : 'text-[#fbbf24]'
            }`}
          >
            {summary.currentStreak}
            {summary.streakType === 'W'
              ? 'V'
              : summary.streakType === 'L'
                ? 'D'
                : 'E'}
          </div>
          <div className="mt-0.5 text-[11px] text-[#857ca1]">
            Última: {wars[0]?.date ?? '—'}
          </div>
        </div>
      </div>

      {/* Interactive Chart */}
      <WarStatsChart wars={wars} />

      {/* Filter Controls + GitHub Token Editor + Table */}
      <div className="rounded-xl border border-[#262038] bg-[#14111e]">
        <div className="border-b border-[#262038] p-3.5 sm:p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#857ca1]" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  onSearchChange(e.target.value);
                  setPage(1);
                }}
                placeholder="Buscar alianza rival..."
                className="w-full rounded-lg border border-[#262038] bg-[#0c0a12] py-2 pr-3 pl-9 text-sm text-[#f4f1f8] placeholder-[#857ca1] focus:border-[#8b5cf6] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <select
                value={outcomeFilter}
                onChange={(e) => {
                  onOutcomeFilterChange(e.target.value);
                  setPage(1);
                }}
                aria-label="Filtrar por resultado"
                className="rounded-lg border border-[#262038] bg-[#0c0a12] px-2.5 py-2 text-xs font-medium text-[#f4f1f8] focus:border-[#8b5cf6] focus:outline-none sm:px-3 sm:text-sm"
              >
                <option value="all">Todos los resultados</option>
                <option value="win">Solo Victorias</option>
                <option value="loss">Solo Derrotas</option>
                <option value="draw">Solo Empates</option>
                <option value="close">Close War</option>
                <option value="time">Time War</option>
              </select>

              <select
                value={sizeFilter}
                onChange={(e) => {
                  onSizeFilterChange(e.target.value);
                  setPage(1);
                }}
                aria-label="Filtrar por tamaño"
                className="rounded-lg border border-[#262038] bg-[#0c0a12] px-2.5 py-2 text-xs font-medium text-[#f4f1f8] focus:border-[#8b5cf6] focus:outline-none sm:px-3 sm:text-sm"
              >
                <option value="all">Todos los tamaños</option>
                {sizes.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <select
                value={yearFilter}
                onChange={(e) => {
                  onYearFilterChange(e.target.value);
                  setPage(1);
                }}
                aria-label="Filtrar por año"
                className="rounded-lg border border-[#262038] bg-[#0c0a12] px-2.5 py-2 text-xs font-medium text-[#f4f1f8] focus:border-[#8b5cf6] focus:outline-none sm:px-3 sm:text-sm"
              >
                <option value="all">Todos los años</option>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  onResetFilters();
                  setPage(1);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#e5b84b]/50 bg-[#e5b84b]/10 px-3 py-2 text-xs font-semibold text-[#e5b84b] transition-colors hover:bg-[#e5b84b]/20"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                <span>Restablecer filtros</span>
              </button>
            </div>
          </div>

          {saveFeedback && (
            <div
              className={`mt-3 rounded-lg border px-3 py-2 text-xs font-medium ${
                saveFeedback.type === 'ok'
                  ? 'border-[#34d399]/40 bg-[#34d399]/10 text-[#34d399]'
                  : 'border-[#fb7185]/40 bg-[#fb7185]/10 text-[#fb7185]'
              }`}
            >
              {saveFeedback.text}
            </div>
          )}

          <div className="mt-3 flex items-center justify-between text-xs text-[#a69ec0]">
            <span className="font-mono tabular-nums">
              Mostrando {filteredWars.length} de {wars.length} guerras
            </span>
            <span className="font-mono tabular-nums">
              Página {safePage} / {totalPages}
            </span>
          </div>
        </div>

        {/* Top Pagination Bar */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-b border-[#262038] px-3.5 py-3 sm:px-4">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-[#262038] bg-[#0c0a12] px-3 py-1.5 text-xs font-semibold text-[#f4f1f8] transition-colors hover:border-[#8b5cf6] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Anterior
            </button>

            <span className="font-mono text-xs text-[#a69ec0] tabular-nums">
              Página {safePage} de {totalPages}
            </span>

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-[#262038] bg-[#0c0a12] px-3 py-1.5 text-xs font-semibold text-[#f4f1f8] transition-colors hover:border-[#8b5cf6] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Siguiente
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* High-Density Responsive War Rows */}
        {pageItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <p className="font-display text-base font-bold text-[#f4f1f8]">
              Sin enfrentamientos coincidentes
            </p>
            <p className="mt-1 text-sm text-[#a69ec0]">
              Prueba ajustando el buscador de rival, el resultado o el año seleccionado.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  onResetFilters();
                  setPage(1);
                }}
                className="mt-4 rounded-lg bg-[#8b5cf6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#7c3aed]"
              >
                Restablecer filtros
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[#262038]">
            {pageItems.map((war, idx) => {
              const resNum = parseSignedGlory(war.result);
              const isWin = resNum > 0;
              const isLoss = resNum < 0;
              const formattedResult = resNum > 0 ? `+${resNum}` : `${resNum}`;
              const rowKey = getRowKey(war);
              const isEditing = editingKey === rowKey;

              return (
                <div
                  key={`${rowKey}-${idx}`}
                  className="px-3.5 py-3.5 transition-colors hover:bg-[#191526] sm:px-4"
                >
                  <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-12">
                    {/* Date & Size */}
                    <div className="flex items-center justify-between gap-2 md:col-span-2 md:block">
                      <div className="font-mono text-[12px] font-normal not-italic no-underline text-[#f970fa] tabular-nums">
                        {war.date}
                      </div>
                      <div className="font-mono text-[11px] text-[#a69ec0] tabular-nums md:mt-0.5">
                        {war.size}
                        {war.notes && war.notes !== '—' ? (
                          <span className="text-[#e5b84b]"> · {war.notes}</span>
                        ) : null}
                      </div>
                    </div>

                    {/* Guardia Hispana Side */}
                    <div className="min-w-0 md:col-span-3">
                      <div className="flex items-center justify-between gap-2 md:justify-start">
                        <span className="truncate text-sm font-semibold text-[#48cadc]">
                          {war.left.name}
                        </span>
                        <span className="shrink-0 font-mono text-xs text-[#a78bfa] tabular-nums">
                          {war.left.rank}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 font-mono text-[11px] text-[#857ca1] tabular-nums">
                        <span>Gloria {war.left.glory}</span>
                        <span>·</span>
                        <span>{war.left.division}</span>
                      </div>
                    </div>

                    {/* Stars & Signed Glory Outcome */}
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-[#262038] bg-[#0c0a12] px-3 py-2 md:col-span-3 md:flex-col md:items-center md:justify-center md:gap-1 md:py-1.5">
                      <div className="flex items-center gap-1.5 font-mono text-xs font-bold tabular-nums">
                        <span
                          className={
                            isWin
                              ? 'text-[#34d399]'
                              : isLoss
                                ? 'text-[#f4f1f8]'
                                : 'text-[#fbbf24]'
                          }
                        >
                          {war.stars[0] ?? '—'}
                        </span>
                        <Star className="h-3 w-3 fill-[#e5b84b] text-[#e5b84b]" />
                        <span className="text-[#857ca1]">-</span>
                        <Star className="h-3 w-3 fill-[#857ca1] text-[#857ca1]" />
                        <span
                          className={
                            isLoss
                              ? 'text-[#fb7185]'
                              : isWin
                                ? 'text-[#a69ec0]'
                                : 'text-[#fbbf24]'
                          }
                        >
                          {war.stars[1] ?? '—'}
                        </span>
                      </div>

                      <div
                        className={`font-mono text-xs font-bold tabular-nums ${
                          isWin
                            ? 'text-[#34d399]'
                            : isLoss
                              ? 'text-[#fb7185]'
                              : 'text-[#fbbf24]'
                        }`}
                      >
                        {isWin ? 'Victoria' : isLoss ? 'Derrota' : 'Empate'} ({formattedResult})
                      </div>
                    </div>

                    {/* Rival Side + Edit Action */}
                    <div className="flex items-center justify-between gap-3 min-w-0 md:col-span-4 md:justify-end">
                      <div className="min-w-0 flex-1 md:text-right">
                        <div className="flex items-center justify-between gap-2 md:justify-end">
                          <span className="truncate text-sm font-semibold text-[#f4f1f8]">
                            {war.right.name}
                          </span>
                          <span className="shrink-0 font-mono text-xs text-[#e5b84b] tabular-nums">
                            {war.right.rank}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 font-mono text-[11px] text-[#857ca1] tabular-nums md:justify-end">
                          <span>Gloria {war.right.glory}</span>
                          <span>·</span>
                          <span>{war.right.division}</span>
                        </div>
                      </div>

                      {canEditWar(war) && (
                        <button
                          type="button"
                          onClick={() =>
                            isEditing ? setEditingKey(null) : startEditWar(war)
                          }
                          title="Editar tamaño y estrellas en GitHub"
                          className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                            isEditing
                              ? 'border-[#8b5cf6] bg-[#8b5cf6] text-white'
                              : 'border-[#262038] bg-[#0c0a12] text-[#a69ec0] hover:border-[#e5b84b]/60 hover:text-[#e5b84b]'
                          }`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span className="sm:hidden lg:inline">Editar</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Inline War Size & Stars Editor */}
                  {isEditing && canEditWar(war) && (
                    <div className="mt-3 rounded-lg border border-[#3a2f56] bg-[#100d18] p-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 sm:items-end">
                        <div>
                          <label className="block text-[11px] font-medium text-[#a69ec0]">
                            Estrellas GH
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={draftStarsLeft}
                            onChange={(e) => setDraftStarsLeft(e.target.value)}
                            placeholder="ej. 75"
                            className="mt-1 w-full rounded-md border border-[#262038] bg-[#0c0a12] px-2.5 py-1.5 font-mono text-xs text-[#f4f1f8] focus:border-[#8b5cf6] focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-[#a69ec0]">
                            Estrellas Rival
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={draftStarsRight}
                            onChange={(e) => setDraftStarsRight(e.target.value)}
                            placeholder="ej. 64"
                            className="mt-1 w-full rounded-md border border-[#262038] bg-[#0c0a12] px-2.5 py-1.5 font-mono text-xs text-[#f4f1f8] focus:border-[#8b5cf6] focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-[#a69ec0]">
                            Tamaño de guerra
                          </label>
                          <select
                            value={
                              SIZE_OPTIONS.includes(draftSize)
                                ? draftSize
                                : '15 v 15'
                            }
                            onChange={(e) => setDraftSize(e.target.value)}
                            className="mt-1 w-full rounded-md border border-[#262038] bg-[#0c0a12] px-2.5 py-1.5 font-mono text-xs text-[#f4f1f8] focus:border-[#8b5cf6] focus:outline-none"
                          >
                            {SIZE_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleConfirmEdit(war)}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#34d399] px-3 py-1.5 text-xs font-bold text-[#0c0a12] transition-colors hover:bg-[#4ade80] disabled:opacity-50"
                          >
                            {saving ? (
                              <span>Guardando...</span>
                            ) : (
                              <>
                                <Save className="h-3.5 w-3.5" />
                                <span>Guardar</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => setEditingKey(null)}
                            className="inline-flex items-center justify-center rounded-md border border-[#262038] bg-[#0c0a12] px-2.5 py-1.5 text-xs font-semibold text-[#a69ec0] hover:text-[#f4f1f8]"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination Footer */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-[#262038] px-3.5 py-3 sm:px-4">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-[#262038] bg-[#0c0a12] px-3 py-1.5 text-xs font-semibold text-[#f4f1f8] transition-colors hover:border-[#8b5cf6] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Anterior
            </button>

            <span className="font-mono text-xs text-[#a69ec0] tabular-nums">
              Página {safePage} de {totalPages}
            </span>

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-[#262038] bg-[#0c0a12] px-3 py-1.5 text-xs font-semibold text-[#f4f1f8] transition-colors hover:border-[#8b5cf6] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Siguiente
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        {/* Modal Window for entering GitHub Token */}
        {showGitHubModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="github-modal-title"
          >
            <div className="w-full max-w-md rounded-xl border border-[#3a2f56] bg-[#14111e] p-5 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3
                    id="github-modal-title"
                    className="font-display text-base font-bold text-[#e5b84b]"
                  >
                    Ingresar a Modo Edición (GitHub)
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#a69ec0]">
                    Ingresa un token personal de GitHub con permiso{' '}
                    <span className="font-mono text-[#c4b5fd]">
                      Contents: Read &amp; Write
                    </span>{' '}
                    para habilitar la edición de tamaño y estrellas desde la última guerra ({MIN_EDITABLE_DATE}) en adelante.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onCloseGitHubModal}
                  className="rounded p-1 text-[#857ca1] hover:text-[#f4f1f8]"
                  aria-label="Cerrar ventana de token"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[#a69ec0]">
                    Token de GitHub (PAT)
                  </label>
                  <input
                    type="password"
                    value={githubConfig.token}
                    onChange={(e) =>
                      onChangeGitHubConfig({
                        ...githubConfig,
                        token: e.target.value,
                      })
                    }
                    placeholder="ghp_... o github_pat_..."
                    autoFocus
                    className="mt-1 w-full rounded-lg border border-[#262038] bg-[#0c0a12] px-3 py-2 font-mono text-xs text-[#f4f1f8] placeholder-[#857ca1] focus:border-[#8b5cf6] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-[#a69ec0]">
                      Repositorio (usuario/repo)
                    </label>
                    <input
                      type="text"
                      value={githubConfig.repo}
                      onChange={(e) =>
                        onChangeGitHubConfig({
                          ...githubConfig,
                          repo: e.target.value,
                        })
                      }
                      placeholder="usuario/repositorio"
                      className="mt-1 w-full rounded-lg border border-[#262038] bg-[#0c0a12] px-3 py-2 font-mono text-xs text-[#f4f1f8] placeholder-[#857ca1] focus:border-[#8b5cf6] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#a69ec0]">
                      Rama
                    </label>
                    <input
                      type="text"
                      value={githubConfig.branch}
                      onChange={(e) =>
                        onChangeGitHubConfig({
                          ...githubConfig,
                          branch: e.target.value,
                        })
                      }
                      placeholder="main"
                      className="mt-1 w-full rounded-lg border border-[#262038] bg-[#0c0a12] px-3 py-2 font-mono text-xs text-[#f4f1f8] placeholder-[#857ca1] focus:border-[#8b5cf6] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
                {githubConfig.token ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClearGitHubToken();
                      setEditingKey(null);
                    }}
                    className="rounded-lg border border-[#262038] px-3 py-2 text-xs font-semibold text-[#fb7185] hover:bg-[#e11d48]/10"
                  >
                    Salir / Borrar token
                  </button>
                ) : (
                  <span className="text-[11px] text-[#857ca1]">
                    Solo visible en este navegador.
                  </span>
                )}

                <button
                  type="button"
                  onClick={onCloseGitHubModal}
                  className="rounded-lg bg-[#8b5cf6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#7c3aed]"
                >
                  Listo
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
