import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowDownAZ,
  ArrowUp,
  ArrowUpZA,
  Check,
  Copy,
  Delete,
  Eraser,
  HelpCircle,
  ListChecks,
  MessageCircle,
  Save,
  Share2,
  Trash2,
  UserCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import salaBannerImg from '../assets/images/sala_guerra_guardia_banner_1795819158642.jpg';
import type { WarPlan, WarPlayer } from '../types';

interface WarRoomTabProps {
  plan: WarPlan;
  onChangePlan: (next: WarPlan) => void;
  isEditor: boolean;
  onSyncPlanToGitHub?: (nextPlan: WarPlan) => Promise<void>;
}

const SELECTION_STORAGE_KEY = 'guardia-hispana-war-selection-v1';

const QUICK_STATES: Array<{ value: 'esperar' | 'libre' | 'espiar'; label: string }> = [
  { value: 'esperar', label: 'Esperar' },
  { value: 'libre', label: 'Libre' },
  { value: 'espiar', label: 'Espiar' },
];

interface StoredSelectionState {
  selectedIds: string[];
  showOnlySelected: boolean;
}

function loadSelectionState(plan: WarPlan): StoredSelectionState {
  const validIds = new Set(plan.players.map((p) => p.id));
  try {
    const raw = localStorage.getItem(SELECTION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredSelectionState>;
      const selectedIds = Array.isArray(parsed.selectedIds)
        ? parsed.selectedIds.filter((id): id is string => typeof id === 'string' && validIds.has(id))
        : [];
      const showOnlySelected = Boolean(parsed.showOnlySelected && selectedIds.length >= 5);
      if (selectedIds.length > 0 || showOnlySelected) {
        return { selectedIds, showOnlySelected };
      }
    }
  } catch {
    // Ignore storage errors
  }

  const planSelected = Array.isArray(plan.selectedIds)
    ? plan.selectedIds.filter((id): id is string => typeof id === 'string' && validIds.has(id))
    : [];
  const planShowOnly = Boolean(plan.showOnlySelected && planSelected.length >= 5);
  return { selectedIds: planSelected, showOnlySelected: planShowOnly };
}

function slugifyId(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${base || 'jugador'}-${Math.random().toString(36).slice(2, 6)}`;
}

function isWaitValue(objective: string): boolean {
  return objective.trim().toLowerCase().includes('esperar');
}

function formatObjectiveInput(prevValue: string, nextValue: string): string {
  // Handle spacebar insertion from mobile/virtual keyboards where onKeyDown may emit Unidentified
  if (nextValue.length > prevValue.length && nextValue.endsWith(' ')) {
    const base = nextValue.slice(0, -1);
    if (!base.trim()) return '';
    if (base.endsWith(', ')) return base;
    if (base.endsWith(',')) return `${base} `;
    return `${base}, `;
  }
  return nextValue;
}

export function WarRoomTab({
  plan,
  onChangePlan,
  isEditor,
  onSyncPlanToGitHub,
}: WarRoomTabProps) {
  const [bannerError, setBannerError] = useState(false);
  const [newPlayerName, setNewPlayerName] = useState('');
  const [showEditHelpModal, setShowEditHelpModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showEditListModal, setShowEditListModal] = useState(false);
  const [showClearConfirmModal, setShowClearConfirmModal] = useState(false);
  const [showMissingAssignmentsModal, setShowMissingAssignmentsModal] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);

  const [selectedIds, setSelectedIds] = useState<string[]>(
    () => loadSelectionState(plan).selectedIds
  );
  const [showOnlySelected, setShowOnlySelected] = useState<boolean>(
    () => loadSelectionState(plan).showOnlySelected
  );
  const [isSelectingRoster, setIsSelectingRoster] = useState(false);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc' | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [syncNotice, setSyncNotice] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [activeKeypadPlayerId, setActiveKeypadPlayerId] = useState<string | null>(null);

  const isCoarsePointer = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const coarse =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;
    const mobileTouch =
      navigator.maxTouchPoints > 0 && window.innerWidth < 1024;
    return coarse || mobileTouch;
  }, []);

  const [playerAdminNote, setPlayerAdminNote] = useState<{
    type: 'ok' | 'removed';
    text: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  // Keep selection valid if players are added/removed
  useEffect(() => {
    const validIds = new Set(plan.players.map((p) => p.id));
    setSelectedIds((prev) => prev.filter((id) => validIds.has(id)));
  }, [plan.players]);

  useEffect(() => {
    try {
      localStorage.setItem(
        SELECTION_STORAGE_KEY,
        JSON.stringify({ selectedIds, showOnlySelected })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [selectedIds, showOnlySelected]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedCount = selectedIds.length;

  const displayedPlayers = useMemo(() => {
    if (isSelectingRoster) return plan.players;
    if (showOnlySelected) {
      return plan.players.filter((p) => selectedSet.has(p.id));
    }
    return plan.players;
  }, [plan.players, isSelectingRoster, showOnlySelected, selectedSet]);

  const missingAssignmentPlayers = useMemo(
    () =>
      displayedPlayers.filter(
        (p) => !p.objective.replace(/,\s*$/, '').trim()
      ),
    [displayedPlayers]
  );

  const stats = useMemo(() => {
    const total = displayedPlayers.length;
    let assigned = 0;
    let waiting = 0;
    for (const p of displayedPlayers) {
      const obj = p.objective.trim();
      if (!obj || isWaitValue(obj)) {
        waiting++;
      } else {
        assigned++;
      }
    }
    return { total, assigned, waiting };
  }, [displayedPlayers]);

  const whatsappMessage = useMemo(() => {
    const lines: string[] = [];
    for (const player of displayedPlayers) {
      const name = player.name.trim();
      const cleanObj = player.objective.replace(/,\s*$/, '').trim();
      if (!name || !cleanObj) continue;
      lines.push(`${name} ${cleanObj}`);
    }

    return [
      '*Asignaciones*',
      '',
      ...lines,
      '',
      'Recuerden hacer su ataque antes de las primeras 12 h, facilita la organización de guerra',
      '',
      '🚨🚨🚨RECORDAD🚨🚨🚨',
      '1.- Usar siempre el mejor Fortín disponible',
      '2.- Siempre LAS TRES COALICIONES',
      '3.- Aportar diariamente en el parlamento',
      '4.- INVESTIGAR en uni la opción de ESPIA',
      '5.- Posible cambio de asignaciones  en top según coaliciones y museos de guerra del enemigo',
    ].join('\n');
  }, [displayedPlayers]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(whatsappMessage);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = whatsappMessage;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  const handleObjectiveChange = (id: string, objective: string) => {
    setIsSaved(false);
    onChangePlan({
      ...plan,
      players: plan.players.map((p) => (p.id === id ? { ...p, objective } : p)),
    });
  };

  const handleObjectiveKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    player: WarPlayer
  ) => {
    if (e.key !== ' ') return;
    e.preventDefault();
    const input = e.currentTarget;
    const start = input.selectionStart ?? player.objective.length;
    const end = input.selectionEnd ?? player.objective.length;
    const before = player.objective.slice(0, start);
    const after = player.objective.slice(end);
    if (!before.trim()) return;
    const insertion = before.endsWith(', ')
      ? ''
      : before.endsWith(',')
        ? ' '
        : ', ';
    const nextVal = `${before}${insertion}${after}`;
    handleObjectiveChange(player.id, nextVal);
    window.requestAnimationFrame(() => {
      const pos = before.length + insertion.length;
      input.setSelectionRange(pos, pos);
    });
  };

  const handleToggleQuickState = (
    player: WarPlayer,
    state: 'esperar' | 'libre' | 'espiar'
  ) => {
    const current = player.objective;
    const stateRegex = new RegExp(`(?:^|\\s+|,\\s*)${state}(?=\\s|,|$)`, 'i');
    if (stateRegex.test(current)) {
      const next = current
        .replace(new RegExp(`(?:,\\s*|\\s+)${state}(?=\\s|,|$)`, 'ig'), '')
        .replace(new RegExp(`^${state}(?:,\\s*|\\s+)?`, 'ig'), '')
        .replace(/,\s*$/, '')
        .trim();
      handleObjectiveChange(player.id, next);
      return;
    }

    if (!current.trim()) {
      handleObjectiveChange(player.id, state);
      return;
    }
    const next = /\s$/.test(current)
      ? `${current}${state}`
      : `${current} ${state}`;
    handleObjectiveChange(player.id, next);
  };

  const handleKeypadComma = (player: WarPlayer) => {
    const current = player.objective;
    if (!current.trim()) return;
    if (current.endsWith(', ')) return;
    if (current.endsWith(',')) {
      handleObjectiveChange(player.id, `${current} `);
      return;
    }
    handleObjectiveChange(player.id, `${current.trimEnd()}, `);
  };

  const handleKeypadDigit = (player: WarPlayer, digit: string) => {
    const current = player.objective;
    if (!current.trim()) {
      handleObjectiveChange(player.id, digit);
      return;
    }
    if (/(?:esperar|libre|espiar)$/i.test(current)) {
      handleObjectiveChange(player.id, `${current} ${digit}`);
      return;
    }
    handleObjectiveChange(player.id, `${current}${digit}`);
  };

  const handleKeypadBackspace = (player: WarPlayer) => {
    const current = player.objective;
    if (!current) return;
    if (current.endsWith(', ')) {
      handleObjectiveChange(player.id, current.slice(0, -2));
      return;
    }
    const stateSuffix = current.match(/(?:,\s*|\s+)?(esperar|libre|espiar)$/i);
    if (stateSuffix && stateSuffix.index !== undefined) {
      handleObjectiveChange(
        player.id,
        current.slice(0, stateSuffix.index).replace(/,\s*$/, '').trimEnd()
      );
      return;
    }
    handleObjectiveChange(player.id, current.slice(0, -1));
  };

  const renderObjectiveKeypad = (player: WarPlayer) => (
    <div className="mt-2 w-full max-w-full overflow-hidden rounded-lg border border-[#3a2f56] bg-[#100d18] p-2 shadow-xl">
      <div className="space-y-1.5">
        <div className="grid grid-cols-5 gap-1.5">
          {['1', '2', '3', '4', '5'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleKeypadDigit(player, digit)}
              className="touch-manipulation rounded-md border border-[#262038] bg-[#191526] py-2 font-mono text-sm font-bold text-[#f4f1f8] transition-colors hover:border-[#8b5cf6] hover:bg-[#251e37] active:bg-[#8b5cf6] active:text-white"
            >
              {digit}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-5 gap-1.5">
          {['6', '7', '8', '9', '0'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleKeypadDigit(player, digit)}
              className="touch-manipulation rounded-md border border-[#262038] bg-[#191526] py-2 font-mono text-sm font-bold text-[#f4f1f8] transition-colors hover:border-[#8b5cf6] hover:bg-[#251e37] active:bg-[#8b5cf6] active:text-white"
            >
              {digit}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {QUICK_STATES.map((st) => {
            const active = new RegExp(
              `(?:^|\\s|,)${st.value}(?=\\s|,|$)`,
              'i'
            ).test(player.objective);
            const activeStyle =
              st.value === 'esperar'
                ? 'border-[#e5b84b]/70 bg-[#e5b84b]/20 text-[#e5b84b]'
                : st.value === 'libre'
                  ? 'border-[#34d399]/70 bg-[#34d399]/20 text-[#34d399]'
                  : 'border-[#a78bfa]/70 bg-[#8b5cf6]/25 text-[#c4b5fd]';
            return (
              <button
                key={st.value}
                type="button"
                onClick={() => handleToggleQuickState(player, st.value)}
                className={`touch-manipulation rounded-md border px-2 py-2 text-center text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? activeStyle
                    : 'border-[#262038] bg-[#0c0a12] text-[#a69ec0] hover:text-[#f4f1f8]'
                }`}
              >
                {st.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => handleKeypadComma(player)}
            aria-label="Coma y espacio"
            title="Agregar coma y espacio"
            className="touch-manipulation rounded-md border border-[#262038] bg-[#191526] py-2 font-mono text-base font-bold text-[#e5b84b] transition-colors hover:border-[#e5b84b]/60 hover:bg-[#251e37]"
          >
            ,
          </button>

          <button
            type="button"
            onClick={() => handleKeypadBackspace(player)}
            aria-label="Borrar"
            title="Borrar"
            className="touch-manipulation inline-flex items-center justify-center rounded-md border border-[#e11d48]/40 bg-[#e11d48]/10 py-2 text-[#fb7185] transition-colors hover:bg-[#e11d48]/20"
          >
            <Delete className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setActiveKeypadPlayerId(null)}
            className="touch-manipulation rounded-md bg-[#8b5cf6] py-2 text-xs font-bold text-white transition-colors hover:bg-[#7c3aed]"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );

  const handleMove = (playerId: string, delta: -1 | 1) => {
    const currentIndex = plan.players.findIndex((p) => p.id === playerId);
    if (currentIndex === -1) return;

    // Move relative to currently displayed players so Up/Down always swaps with the adjacent visible row
    const visibleIdx = displayedPlayers.findIndex((p) => p.id === playerId);
    const targetVisibleIdx = visibleIdx + delta;
    if (targetVisibleIdx < 0 || targetVisibleIdx >= displayedPlayers.length) return;
    const targetPlayerId = displayedPlayers[targetVisibleIdx].id;
    const targetIndex = plan.players.findIndex((p) => p.id === targetPlayerId);
    if (targetIndex === -1) return;

    const next = [...plan.players];
    const [moved] = next.splice(currentIndex, 1);
    next.splice(targetIndex, 0, moved);
    setIsSaved(false);
    onChangePlan({ ...plan, players: next });
  };

  const handleSortAlphabetical = () => {
    const nextDirection: 'asc' | 'desc' = sortOrder === 'asc' ? 'desc' : 'asc';
    const sorted = [...plan.players].sort((a, b) => {
      const cmp = a.name
        .trim()
        .toLowerCase()
        .localeCompare(b.name.trim().toLowerCase(), 'es', { sensitivity: 'base' });
      return nextDirection === 'asc' ? cmp : -cmp;
    });
    const orderById = new Map(sorted.map((p, idx) => [p.id, idx]));
    setSelectedIds((prev) =>
      [...prev].sort((a, b) => (orderById.get(a) ?? 0) - (orderById.get(b) ?? 0))
    );
    setSortOrder(nextDirection);
    setIsSaved(false);
    onChangePlan({ ...plan, players: sorted });
  };

  const handleToggleSelectPlayer = (id: string) => {
    setIsSaved(false);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAssignSelected = () => {
    if (selectedCount < 5) return;
    setIsSelectingRoster(false);
    setShowOnlySelected(true);
    setIsSaved(false);
  };

  const performSaveAssignments = async () => {
    const nextPlan: WarPlan = {
      ...plan,
      updated_at: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
      selectedIds,
      showOnlySelected,
      players: plan.players.map((p) => ({
        ...p,
        objective: p.objective.replace(/,\s*$/, '').trim(),
      })),
    };
    onChangePlan(nextPlan);
    setIsSaved(true);
    setShowMissingAssignmentsModal(false);
    setSyncNotice(null);

    if (isEditor && onSyncPlanToGitHub) {
      try {
        await onSyncPlanToGitHub(nextPlan);
        setSyncNotice({
          type: 'ok',
          text: 'Asignaciones publicadas en GitHub para los visitantes.',
        });
      } catch (err) {
        setSyncNotice({
          type: 'err',
          text:
            err instanceof Error
              ? `Guardado localmente. No se pudo publicar en GitHub: ${err.message}`
              : 'Guardado localmente. No se pudo publicar en GitHub.',
        });
      }
    }
  };

  const handleSaveAssignments = () => {
    if (isSelectingRoster || displayedPlayers.length === 0) return;
    if (missingAssignmentPlayers.length > 0) {
      setShowMissingAssignmentsModal(true);
      return;
    }
    performSaveAssignments();
  };

  const handleConfirmClearObjectives = () => {
    setIsSaved(false);
    onChangePlan({
      ...plan,
      players: plan.players.map((p) => ({
        ...p,
        objective: '',
      })),
    });
    setShowClearConfirmModal(false);
  };

  const handleEditPlayerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPlayerName.trim();
    if (!trimmed) {
      setShowEditHelpModal(true);
      return;
    }

    const existing = plan.players.find(
      (p) => p.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) {
      setIsSaved(false);
      setSelectedIds((prev) => prev.filter((id) => id !== existing.id));
      onChangePlan({
        ...plan,
        players: plan.players.filter((p) => p.id !== existing.id),
      });
      setNewPlayerName('');
      setPlayerAdminNote({
        type: 'removed',
        text: `"${existing.name}" eliminado de modo permanente.`,
      });
      return;
    }

    const newId = slugifyId(trimmed);
    setIsSaved(false);
    onChangePlan({
      ...plan,
      players: [
        ...plan.players,
        {
          id: newId,
          name: trimmed,
          objective: '',
        },
      ],
    });
    setNewPlayerName('');
    setPlayerAdminNote({
      type: 'ok',
      text: `"${trimmed}" agregado de modo permanente.`,
    });
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Sala de Guerra Banner */}
      <div className="relative flex min-h-[150px] items-end overflow-hidden rounded-xl border border-[#33294d] bg-[#14111e] sm:min-h-[195px]">
        {!bannerError ? (
          <img
            src={salaBannerImg}
            alt="Sala de Guerra"
            referrerPolicy="no-referrer"
            onError={() => setBannerError(true)}
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
        ) : (
          <div className="absolute inset-0 bg-[#1a1429]" />
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-[#0c0a12] via-[#0c0a12]/70 to-transparent" />

        <div className="relative z-10 w-full p-4 sm:p-6">
          <div className="font-mono text-[11px] font-semibold tracking-wider text-[#e5b84b] uppercase sm:text-xs">
            Coordinación Táctica
          </div>
          <h2 className="mt-1 font-display text-2xl font-extrabold text-[#f4f1f8] sm:text-3xl">
            Sala de Guerra
          </h2>
        </div>
      </div>

      {/* Main Responsive Split Grid: Visitors only see WhatsApp message & Share */}
      {isEditor ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6">
          {/* Left: Player Roster & Objective Assignments */}
          <div className="min-w-0 space-y-5 lg:col-span-7">
            <div className="rounded-xl border border-[#262038] bg-[#14111e]">
              {/* Box Header */}
              <div className="space-y-3 border-b border-[#262038] p-3.5 sm:p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Users className="h-4 w-4 shrink-0 text-[#a78bfa]" />
                  <div className="min-w-0">
                    <h3 className="font-display text-sm font-bold text-[#f4f1f8] sm:text-base">
                      Alineación
                    </h3>
                    <p className="mt-0.5 font-mono text-xs text-[#a69ec0] tabular-nums">
                      {isSelectingRoster
                        ? `${selectedCount} seleccionados (mínimo 5)`
                        : `${stats.total} jugadores · ${stats.assigned} asignados · ${stats.waiting} en espera`}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowHelpModal(true)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#3a2f56] bg-[#0c0a12] px-2.5 py-1 text-xs font-semibold text-[#c4b5fd] transition-colors hover:border-[#e5b84b]/60 hover:text-[#e5b84b]"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  Ayuda
                </button>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSortAlphabetical}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      sortOrder
                        ? 'border-[#8b5cf6] bg-[#8b5cf6]/15 text-[#f4f1f8]'
                        : 'border-[#262038] bg-[#0c0a12] text-[#c4b5fd] hover:border-[#8b5cf6] hover:text-[#f4f1f8]'
                    }`}
                    title="Organizar jugadores alfabéticamente"
                  >
                    {sortOrder === 'asc' ? (
                      <ArrowUpZA className="h-3.5 w-3.5" />
                    ) : (
                      <ArrowDownAZ className="h-3.5 w-3.5" />
                    )}
                    {sortOrder === 'asc' ? 'Ordenar Z-A' : 'Ordenar A-Z'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowClearConfirmModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#262038] bg-[#0c0a12] px-2.5 py-1.5 text-xs font-semibold text-[#a69ec0] transition-colors hover:text-[#f4f1f8]"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    Limpiar objetivos
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowEditListModal(true)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      isSelectingRoster
                        ? 'border-[#e5b84b]/60 bg-[#e5b84b]/15 text-[#e5b84b]'
                        : 'border-[#262038] bg-[#0c0a12] text-[#a69ec0] hover:text-[#e5b84b]'
                    }`}
                  >
                    <ListChecks className="h-3.5 w-3.5" />
                    Editar lista
                  </button>

                  <button
                    type="button"
                    onClick={handleAssignSelected}
                    disabled={selectedCount < 5}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#8b5cf6] px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#7c3aed] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    Asignar
                  </button>

                  <button
                    type="button"
                    onClick={handleSaveAssignments}
                    disabled={isSelectingRoster || displayedPlayers.length === 0}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                      isSaved
                        ? 'border-[#34d399]/60 bg-[#34d399]/15 text-[#34d399]'
                        : 'border-[#34d399]/40 bg-[#0c0a12] text-[#34d399] hover:border-[#34d399]'
                    }`}
                  >
                    {isSaved ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    {isSaved ? 'Guardado' : 'Guardar'}
                  </button>
                </div>
              </div>
            </div>

            {/* Mobile Portrait Card List (< md) */}
            <div className="divide-y divide-[#262038] md:hidden">
              {displayedPlayers.map((player, index) => {
                const isSelected = selectedSet.has(player.id);
                return (
                  <div
                    key={player.id}
                    className={`space-y-2 p-3.5 ${
                      isSelectingRoster && isSelected ? 'bg-[#8b5cf6]/10' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        {isSelectingRoster && (
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleSelectPlayer(player.id)}
                            aria-label={`Incluir a ${player.name} en la guerra`}
                            className="h-4 w-4 shrink-0 rounded border-[#3a2f56] bg-[#0c0a12] accent-[#8b5cf6]"
                          />
                        )}
                        <span className="font-mono text-xs text-[#857ca1] tabular-nums">
                          #{index + 1}
                        </span>
                        <span className="truncate text-sm font-semibold text-[#f4f1f8]">
                          {player.name}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMove(player.id, -1)}
                          disabled={index === 0}
                          className="rounded p-1.5 text-[#857ca1] hover:bg-[#251e37] hover:text-[#f4f1f8] disabled:opacity-30"
                          title="Subir"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMove(player.id, 1)}
                          disabled={index === displayedPlayers.length - 1}
                          className="rounded p-1.5 text-[#857ca1] hover:bg-[#251e37] hover:text-[#f4f1f8] disabled:opacity-30"
                          title="Bajar"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleObjectiveChange(player.id, '')}
                          className="rounded p-1.5 text-[#857ca1] hover:bg-[#e11d48]/15 hover:text-[#fb7185]"
                          title="Eliminar asignación"
                          aria-label={`Eliminar asignación de ${player.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <input
                        type="text"
                        inputMode="none"
                        readOnly={isCoarsePointer}
                        value={player.objective}
                        onFocus={() => setActiveKeypadPlayerId(player.id)}
                        onClick={() => setActiveKeypadPlayerId(player.id)}
                        onKeyDown={(e) => handleObjectiveKeyDown(e, player)}
                        onChange={(e) =>
                          handleObjectiveChange(
                            player.id,
                            formatObjectiveInput(player.objective, e.target.value)
                          )
                        }
                        placeholder="Objetivo (ej. 1, 5)"
                        className={`touch-manipulation w-full rounded-xl border bg-[#0c0a12] px-2.5 py-1.5 font-mono text-base text-[#f4f1f8] placeholder-[#857ca1] focus:outline-none md:text-xs ${
                          activeKeypadPlayerId === player.id
                            ? 'border-[#8b5cf6]'
                            : 'border-[#262038] focus:border-[#8b5cf6]'
                        }`}
                      />
                      {activeKeypadPlayerId === player.id &&
                        renderObjectiveKeypad(player)}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Tablet & Desktop Table (>= md) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#262038] bg-[#100d18] text-[11px] font-semibold tracking-wider text-[#857ca1] uppercase">
                    <th className="w-10 px-3 py-2.5 text-center">#</th>
                    <th className="px-3 py-2.5">Jugador</th>
                    <th className="px-3 py-2.5">Objetivo / Estado</th>
                    <th className="w-24 px-3 py-2.5 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#262038] text-sm">
                  {displayedPlayers.map((player, index) => {
                    const isSelected = selectedSet.has(player.id);
                    return (
                      <tr
                        key={player.id}
                        className={`align-top transition-colors hover:bg-[#191526] ${
                          isSelectingRoster && isSelected ? 'bg-[#8b5cf6]/10' : ''
                        }`}
                      >
                        <td className="px-3 py-2.5 text-center font-mono text-xs text-[#857ca1] tabular-nums">
                          {index + 1}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-[#f4f1f8]">
                          <div className="flex items-center gap-2">
                            {isSelectingRoster && (
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleSelectPlayer(player.id)}
                                aria-label={`Incluir a ${player.name} en la guerra`}
                                className="h-4 w-4 shrink-0 rounded border-[#3a2f56] bg-[#0c0a12] accent-[#8b5cf6]"
                              />
                            )}
                            <span>{player.name}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="text"
                            inputMode="none"
                            readOnly={isCoarsePointer}
                            value={player.objective}
                            onFocus={() => setActiveKeypadPlayerId(player.id)}
                            onClick={() => setActiveKeypadPlayerId(player.id)}
                            onKeyDown={(e) => handleObjectiveKeyDown(e, player)}
                            onChange={(e) =>
                              handleObjectiveChange(
                                player.id,
                                formatObjectiveInput(player.objective, e.target.value)
                              )
                            }
                            placeholder="ej. 1, 5"
                            className={`touch-manipulation w-full rounded-xl border bg-[#0c0a12] px-2.5 py-1.5 font-mono text-base text-[#f4f1f8] placeholder-[#857ca1] focus:outline-none md:text-xs ${
                              activeKeypadPlayerId === player.id
                                ? 'border-[#8b5cf6]'
                                : 'border-[#262038] focus:border-[#8b5cf6]'
                            }`}
                          />
                          {activeKeypadPlayerId === player.id &&
                            renderObjectiveKeypad(player)}
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => handleMove(player.id, -1)}
                              disabled={index === 0}
                              className="rounded p-1 text-[#857ca1] hover:bg-[#251e37] hover:text-[#f4f1f8] disabled:opacity-30"
                              title="Subir"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMove(player.id, 1)}
                              disabled={index === displayedPlayers.length - 1}
                              className="rounded p-1 text-[#857ca1] hover:bg-[#251e37] hover:text-[#f4f1f8] disabled:opacity-30"
                              title="Bajar"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleObjectiveChange(player.id, '')}
                              className="rounded p-1 text-[#857ca1] hover:bg-[#e11d48]/15 hover:text-[#fb7185]"
                              title="Eliminar asignación"
                              aria-label={`Eliminar asignación de ${player.name}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Relocated Administrador de jugadores card below the Alineación component */}
          <div className="rounded-xl border border-[#262038] bg-[#14111e] p-3.5 sm:p-4">
            <div>
              <h3 className="font-display text-sm font-bold text-[#f4f1f8] sm:text-base">
                Administrador de jugadores
              </h3>
              <p className="mt-0.5 text-xs text-[#a69ec0]">
                Edite jugadores que entren o salgan de la Alianza de modo permanente
              </p>
            </div>

            <form
              onSubmit={handleEditPlayerSubmit}
              className="mt-3 flex items-center gap-2"
            >
              <input
                type="text"
                value={newPlayerName}
                onChange={(e) => {
                  setNewPlayerName(e.target.value);
                  if (playerAdminNote) setPlayerAdminNote(null);
                }}
                placeholder="Nombre del jugador (ej. Magnus)..."
                className="min-w-0 flex-1 rounded-xl border border-[#262038] bg-[#0c0a12] px-3 py-1.5 text-base text-[#f4f1f8] placeholder-[#857ca1] focus:border-[#8b5cf6] focus:outline-none sm:text-sm"
              />
              <button
                type="submit"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#8b5cf6] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#7c3aed]"
              >
                <UserCog className="h-3.5 w-3.5" />
                Editar jugador
              </button>
            </form>

            {playerAdminNote && (
              <div className="mt-2.5 text-xs">
                <span
                  className={
                    playerAdminNote.type === 'ok'
                      ? 'text-[#34d399]'
                      : 'text-[#fb7185]'
                  }
                >
                  {playerAdminNote.text}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Right: WhatsApp Format Generator (Editor View) */}
        <div className="min-w-0 lg:col-span-5">
          <div className="rounded-xl border border-[#262038] bg-[#14111e] p-3.5 sm:p-5 lg:sticky lg:top-20">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#f4f1f8]">
                  Mensaje WhatsApp
                </h3>
                <p className="mt-0.5 text-xs text-[#a69ec0]">
                  {isSaved
                    ? 'Formato oficial listo para compartir en el grupo'
                    : 'Presiona Guardar para habilitar el envío'}
                </p>
              </div>

              <button
                type="button"
                disabled={!isSaved}
                onClick={() => setShowShareModal(true)}
                title={
                  isSaved
                    ? 'Compartir asignaciones'
                    : 'Presiona Guardar para habilitar compartir'
                }
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#e5b84b] px-3.5 py-2 text-xs font-bold text-[#0c0a12] transition-colors hover:bg-[#f0c869] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Share2 className="h-3.5 w-3.5" />
                Compartir mensaje
              </button>
            </div>

            {syncNotice && (
              <div
                className={`mt-2.5 rounded-xl border px-3 py-1.5 text-xs ${
                  syncNotice.type === 'ok'
                    ? 'border-[#34d399]/40 bg-[#34d399]/10 text-[#34d399]'
                    : 'border-[#fbbf24]/40 bg-[#fbbf24]/10 text-[#fbbf24]'
                }`}
              >
                {syncNotice.text}
              </div>
            )}

            <pre className="mt-3 max-h-[520px] overflow-auto rounded-xl border border-[#262038] bg-[#0c0a12] p-3.5 font-sans text-xs leading-relaxed whitespace-pre-wrap break-words text-[#f4f1f8]">
              {whatsappMessage}
            </pre>
          </div>
        </div>
      </div>
      ) : (
        /* Visitor View: Only WhatsApp Message text box + Compartir mensaje */
        <div className="mx-auto w-full max-w-3xl">
          <div className="rounded-xl border border-[#262038] bg-[#14111e] p-3.5 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#f4f1f8]">
                  Mensaje WhatsApp
                </h3>
                <p className="mt-0.5 text-xs text-[#a69ec0]">
                  Formato oficial listo para compartir en el grupo
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowShareModal(true)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#e5b84b] px-3.5 py-2 text-xs font-bold text-[#0c0a12] transition-colors hover:bg-[#f0c869]"
              >
                <Share2 className="h-3.5 w-3.5" />
                Compartir mensaje
              </button>
            </div>

            <pre className="mt-3 max-h-[560px] overflow-auto rounded-xl border border-[#262038] bg-[#0c0a12] p-3.5 font-sans text-xs leading-relaxed whitespace-pre-wrap break-words text-[#f4f1f8]">
              {whatsappMessage}
            </pre>
          </div>
        </div>
      )}

      {/* Modal: Editar jugador help */}
      {showEditHelpModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-player-help-title"
        >
          <div className="w-full max-w-md rounded-xl border border-[#3a2f56] bg-[#14111e] p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <h3
                id="edit-player-help-title"
                className="font-display text-base font-bold text-[#e5b84b]"
              >
                Administrador de jugadores
              </h3>
              <button
                type="button"
                onClick={() => setShowEditHelpModal(false)}
                className="rounded p-1 text-[#857ca1] hover:text-[#f4f1f8]"
                aria-label="Cerrar ventana"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-[#f4f1f8]">
              Escriba el nombre de un jugador nuevo y presione «Editar jugador» para agregarlo de modo permanente, o el de uno ya existente para eliminarlo.
            </p>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowEditHelpModal(false)}
                className="rounded-lg bg-[#8b5cf6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#7c3aed]"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Editar lista */}
      {showEditListModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-list-modal-title"
        >
          <div className="w-full max-w-md rounded-xl border border-[#3a2f56] bg-[#14111e] p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <h3
                id="edit-list-modal-title"
                className="font-display text-base font-bold text-[#e5b84b]"
              >
                Editar lista de guerra
              </h3>
              <button
                type="button"
                onClick={() => setShowEditListModal(false)}
                className="rounded p-1 text-[#857ca1] hover:text-[#f4f1f8]"
                aria-label="Cerrar ventana"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-[#f4f1f8]">
              Podrá editar la lista actual o eliminar por completo a los jugadores seleccionados previamente, en tal caso tendrá que realizar una nueva lista para futuras asignaciones.
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsSelectingRoster(true);
                  setShowOnlySelected(false);
                  setIsSaved(false);
                  setShowEditListModal(false);
                }}
                className="rounded-lg bg-[#8b5cf6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#7c3aed]"
              >
                Editar
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedIds([]);
                  setIsSelectingRoster(true);
                  setShowOnlySelected(false);
                  setIsSaved(false);
                  setShowEditListModal(false);
                }}
                className="rounded-lg border border-[#e11d48]/50 bg-[#e11d48]/15 px-4 py-2 text-xs font-semibold text-[#fb7185] transition-colors hover:bg-[#e11d48]/25"
              >
                Eliminar
              </button>

              <button
                type="button"
                onClick={() => setShowEditListModal(false)}
                className="rounded-lg border border-[#262038] bg-[#0c0a12] px-4 py-2 text-xs font-semibold text-[#a69ec0] transition-colors hover:text-[#f4f1f8]"
              >
                Salir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Limpiar objetivos confirmation */}
      {showClearConfirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-objectives-title"
        >
          <div className="w-full max-w-md rounded-xl border border-[#3a2f56] bg-[#14111e] p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <h3
                id="clear-objectives-title"
                className="font-display text-base font-bold text-[#e5b84b]"
              >
                Limpiar asignaciones
              </h3>
              <button
                type="button"
                onClick={() => setShowClearConfirmModal(false)}
                className="rounded p-1 text-[#857ca1] hover:text-[#f4f1f8]"
                aria-label="Cerrar ventana"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-[#f4f1f8]">
              Está a punto de eliminar las asignaciones realizadas, no se eliminan los jugadores listados, solo las asignaciones.
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleConfirmClearObjectives}
                className="rounded-lg bg-[#e11d48] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#be123c]"
              >
                Continuar
              </button>

              <button
                type="button"
                onClick={() => setShowClearConfirmModal(false)}
                className="rounded-lg border border-[#262038] bg-[#0c0a12] px-4 py-2 text-xs font-semibold text-[#a69ec0] transition-colors hover:text-[#f4f1f8]"
              >
                Salir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Ayuda */}
      {showHelpModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="warroom-help-title"
        >
          <div className="w-full max-w-md rounded-xl border border-[#3a2f56] bg-[#14111e] p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <h3
                id="warroom-help-title"
                className="font-display text-base font-bold text-[#e5b84b]"
              >
                Ayuda · Sala de Guerra
              </h3>
              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                className="rounded p-1 text-[#857ca1] hover:text-[#f4f1f8]"
                aria-label="Cerrar ayuda"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ol className="mt-3 space-y-2 text-sm leading-relaxed text-[#f4f1f8]">
              <li>1. Presione Editar lista, seleccione los jugadores activos en guerra en su respectivo check box. La lista se guarda de modo permanente y puede ser editada en futuras guerras si hay cambios en la alineación.</li>
              <li>2. Presione Asignar cuando haya terminado la selección.</li>
              <li>3. Asigne en los respectivos campos de Objetivo.</li>
              <li>4. Presione Guardar una vez terminado para habilitar el modo compartir las asignaciones a través de WhatsApp.</li>
            </ol>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                className="rounded-lg bg-[#8b5cf6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#7c3aed]"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Compartir asignaciones por WhatsApp */}
      {showShareModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="whatsapp-share-title"
        >
          <div className="w-full max-w-md rounded-xl border border-[#3a2f56] bg-[#14111e] p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="whatsapp-share-title"
                  className="font-display text-base font-bold text-[#e5b84b]"
                >
                  Compartir asignaciones por WhatsApp
                </h3>
                <p className="mt-1 text-xs text-[#a69ec0]">
                  Envía las asignaciones directamente al grupo o copia el mensaje.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="rounded p-1 text-[#857ca1] hover:text-[#f4f1f8]"
                aria-label="Cerrar ventana de compartir"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
                  copied
                    ? 'border-[#34d399]/60 bg-[#34d399]/15 text-[#34d399]'
                    : 'border-[#262038] bg-[#0c0a12] text-[#c4b5fd] hover:border-[#8b5cf6] hover:text-[#f4f1f8]'
                }`}
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copiar mensaje
                  </>
                )}
              </button>

              <a
                href={`https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#25D366] px-4 py-2 text-xs font-bold text-[#0c0a12] transition-colors hover:bg-[#36e276]"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Enviar por WhatsApp
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Jugadores sin asignación al presionar Guardar */}
      {showMissingAssignmentsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="missing-assignments-title"
        >
          <div className="w-full max-w-md rounded-xl border border-[#3a2f56] bg-[#14111e] p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <h3
                id="missing-assignments-title"
                className="font-display text-base font-bold text-[#e5b84b]"
              >
                Jugadores sin asignación
              </h3>
              <button
                type="button"
                onClick={() => setShowMissingAssignmentsModal(false)}
                className="rounded p-1 text-[#857ca1] hover:text-[#f4f1f8]"
                aria-label="Cerrar ventana"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-[#f4f1f8]">
              {missingAssignmentPlayers.length === 1
                ? 'Falta asignar objetivo al siguiente jugador:'
                : 'Faltan por asignación los siguientes jugadores:'}
            </p>

            <ul className="mt-2.5 max-h-48 space-y-1 overflow-auto rounded-lg border border-[#262038] bg-[#0c0a12] px-3 py-2 text-xs font-semibold text-[#c4b5fd]">
              {missingAssignmentPlayers.map((player) => (
                <li key={player.id}>• {player.name}</li>
              ))}
            </ul>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={performSaveAssignments}
                className="rounded-lg bg-[#8b5cf6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#7c3aed]"
              >
                Guardar igual
              </button>

              <button
                type="button"
                onClick={() => setShowMissingAssignmentsModal(false)}
                className="rounded-lg border border-[#262038] bg-[#0c0a12] px-4 py-2 text-xs font-semibold text-[#a69ec0] transition-colors hover:text-[#f4f1f8]"
              >
                Salir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
