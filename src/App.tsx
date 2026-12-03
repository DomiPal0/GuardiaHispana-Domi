import { useEffect, useMemo, useState } from 'react';
import { KeyRound } from 'lucide-react';
import warsSnapshotRaw from '../data/wars.json';
import warPlanRaw from '../data/war-plan.json';
import { Header } from './components/Header';
import { GitHubAuthModal } from './components/GitHubAuthModal';
import { WarHistoryTab } from './components/WarHistoryTab';
import { WarRoomTab } from './components/WarRoomTab';
import type { AppTab, WarEntry, WarPlan, WarsSnapshot } from './types';
import {
  clearGitHubToken,
  commitWarEditToGitHub,
  commitWarPlanToGitHub,
  GitHubAuthInvalidError,
  loadGitHubConfig,
  saveGitHubConfig,
  verifyGitHubEditorAccess,
  type GitHubConfig,
} from './utils/githubSync';

const STORAGE_KEY = 'guardia-hispana-war-plan-v2';

function deduplicatePlayers(players: WarPlan['players']): WarPlan['players'] {
  const seen = new Set<string>();
  const unique: WarPlan['players'] = [];
  for (const player of players) {
    const cleanName = (player.name || '').trim();
    if (!cleanName) continue;
    const key = cleanName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push({
      ...player,
      name: cleanName,
    });
  }
  return unique;
}

const initialSnapshot = warsSnapshotRaw as WarsSnapshot;
const defaultPlan: WarPlan = {
  ...(warPlanRaw as WarPlan),
  players: deduplicatePlayers((warPlanRaw as WarPlan).players),
};

function parseSignedGlory(raw: string): number {
  const num = Number((raw || '').replace(/,/g, '').trim());
  return Number.isFinite(num) ? num : 0;
}

function loadStoredPlan(): WarPlan {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultPlan;
    const parsed = JSON.parse(raw) as WarPlan;
    if (!Array.isArray(parsed.players) || parsed.players.length === 0) {
      return defaultPlan;
    }
    if (
      defaultPlan.updated_at &&
      parsed.updated_at &&
      defaultPlan.updated_at > parsed.updated_at
    ) {
      return defaultPlan;
    }
    return {
      ...parsed,
      players: deduplicatePlayers(parsed.players),
    };
  } catch {
    return defaultPlan;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('historial');
  const [search, setSearch] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState('all');
  const [sizeFilter, setSizeFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState('all');
  const [snapshot, setSnapshot] = useState<WarsSnapshot>(initialSnapshot);
  const [warPlan, setWarPlan] = useState<WarPlan>(() => loadStoredPlan());
  const [githubConfig, setGithubConfig] = useState<GitHubConfig>(() =>
    loadGitHubConfig()
  );
  const [showGitHubModal, setShowGitHubModal] = useState(false);

  const hasGitHubToken = Boolean(
    githubConfig.verified && githubConfig.token.trim()
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(warPlan));
    } catch {
      // Ignore storage quota errors
    }
  }, [warPlan]);

  useEffect(() => {
    saveGitHubConfig(githubConfig);
  }, [githubConfig]);

  useEffect(() => {
    const initial = loadGitHubConfig();
    if (!initial.verified || !initial.token) return;
    let active = true;
    verifyGitHubEditorAccess({
      token: initial.token,
      repo: initial.repo,
      branch: initial.branch,
      path: initial.path,
    })
      .then((verified) => {
        if (active) setGithubConfig(verified);
      })
      .catch((err) => {
        if (active && err instanceof GitHubAuthInvalidError) {
          setGithubConfig(clearGitHubToken());
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredWars = useMemo<WarEntry[]>(() => {
    const q = search.trim().toLowerCase();
    return snapshot.wars.filter((war) => {
      if (q && !war.right.name.toLowerCase().includes(q)) return false;
      if (sizeFilter !== 'all' && war.size !== sizeFilter) return false;
      if (yearFilter !== 'all' && !war.date.startsWith(`${yearFilter}/`)) {
        return false;
      }

      const res = parseSignedGlory(war.result);
      if (outcomeFilter === 'win' && res <= 0) return false;
      if (outcomeFilter === 'loss' && res >= 0) return false;
      if (outcomeFilter === 'draw' && res !== 0) return false;
      if (outcomeFilter === 'close' && !war.notes.includes('Close War')) {
        return false;
      }
      if (outcomeFilter === 'time' && !war.notes.includes('Time War')) {
        return false;
      }
      return true;
    });
  }, [snapshot.wars, search, outcomeFilter, sizeFilter, yearFilter]);

  const handleResetFilters = () => {
    setSearch('');
    setOutcomeFilter('all');
    setSizeFilter('all');
    setYearFilter('all');
  };

  const handleSaveWarEdit = async (params: {
    war: WarEntry;
    stars: [string, string];
    size: string;
  }) => {
    const nextSnapshot = await commitWarEditToGitHub({
      config: githubConfig,
      warKey: {
        date: params.war.date,
        rightName: params.war.right.name,
      },
      stars: params.stars,
      size: params.size,
      localSnapshot: snapshot,
    });
    setSnapshot(nextSnapshot);
  };

  const handleClearGitHubToken = () => {
    setGithubConfig(clearGitHubToken());
  };

  const handleSyncPlanToGitHub = async (nextPlan: WarPlan) => {
    await commitWarPlanToGitHub({
      config: githubConfig,
      plan: nextPlan,
    });
  };

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#0c0a12] text-[#f4f1f8]">
      <Header activeTab={activeTab} onTabChange={setActiveTab} />

      <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-5 sm:px-6 sm:py-8 lg:px-8">
        {activeTab === 'historial' ? (
          <WarHistoryTab
            wars={snapshot.wars}
            filteredWars={filteredWars}
            search={search}
            onSearchChange={setSearch}
            outcomeFilter={outcomeFilter}
            onOutcomeFilterChange={setOutcomeFilter}
            sizeFilter={sizeFilter}
            onSizeFilterChange={setSizeFilter}
            yearFilter={yearFilter}
            onYearFilterChange={setYearFilter}
            onResetFilters={handleResetFilters}
            githubConfig={githubConfig}
            onSaveWarEdit={handleSaveWarEdit}
            onOpenGitHubModal={() => setShowGitHubModal(true)}
          />
        ) : (
          <WarRoomTab
            plan={warPlan}
            onChangePlan={setWarPlan}
            isEditor={hasGitHubToken}
            onSyncPlanToGitHub={handleSyncPlanToGitHub}
          />
        )}
      </main>

      <GitHubAuthModal
        open={showGitHubModal}
        config={githubConfig}
        onAuthenticated={(verifiedConfig) => setGithubConfig(verifiedConfig)}
        onLogout={handleClearGitHubToken}
        onClose={() => setShowGitHubModal(false)}
      />

      <footer className="border-t border-[#262038] bg-[#100d18] py-4 sm:py-5">
        <div
          className={`mx-auto flex max-w-7xl items-center gap-3 px-4 text-xs text-[#857ca1] sm:px-6 lg:px-8 ${
            activeTab === 'historial' ? 'justify-between' : 'justify-end'
          }`}
        >
          {activeTab === 'historial' && (
            <div className="flex min-w-0 flex-col gap-0.5 text-left sm:flex-row sm:items-center sm:gap-2.5">
              <span className="font-medium text-[#a69ec0]">GUARDIA HISPANA</span>
              <span className="hidden text-[#3a2f56] sm:inline">·</span>
              <span className="font-mono tabular-nums">
                {snapshot.wars.length} guerras archivadas
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowGitHubModal(true)}
            className={`inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
              hasGitHubToken
                ? 'border-[#34d399]/50 bg-[#14111e] text-[#34d399] hover:border-[#34d399]'
                : 'border-[#3a2f56] bg-[#14111e] text-[#c4b5fd] hover:border-[#e5b84b]/60 hover:text-[#e5b84b]'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5 shrink-0" />
            <span>{hasGitHubToken ? 'Modo edición activo' : 'Modo edición'}</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
