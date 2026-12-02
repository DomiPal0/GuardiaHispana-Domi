import type { WarsSnapshot } from '../types';

export interface GitHubConfig {
  repo: string;
  branch: string;
  path: string;
  token: string;
}

const GITHUB_CFG_KEY = 'guardia-hispana-github-cfg-v1';

export function detectDefaultRepo(): string {
  if (typeof window === 'undefined') return '';
  const host = window.location.hostname;
  const parts = window.location.pathname.split('/').filter(Boolean);
  if (host.endsWith('.github.io')) {
    const owner = host.replace(/\.github\.io$/i, '');
    const repo = parts[0] || `${owner}.github.io`;
    return `${owner}/${repo}`;
  }
  return '';
}

export function loadGitHubConfig(): GitHubConfig {
  const detected = detectDefaultRepo();
  try {
    const raw = localStorage.getItem(GITHUB_CFG_KEY);
    if (!raw) {
      return {
        repo: detected,
        branch: 'main',
        path: 'data/wars.json',
        token: '',
      };
    }
    const parsed = JSON.parse(raw) as Partial<GitHubConfig>;
    return {
      repo: parsed.repo || detected,
      branch: parsed.branch || 'main',
      path: parsed.path || 'data/wars.json',
      token: parsed.token || '',
    };
  } catch {
    return {
      repo: detected,
      branch: 'main',
      path: 'data/wars.json',
      token: '',
    };
  }
}

export function saveGitHubConfig(cfg: GitHubConfig): void {
  try {
    localStorage.setItem(GITHUB_CFG_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearGitHubToken(): GitHubConfig {
  const current = loadGitHubConfig();
  const next = { ...current, token: '' };
  saveGitHubConfig(next);
  return next;
}

function toBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function fromBase64Utf8(b64: string): string {
  const clean = b64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export async function commitWarEditToGitHub(params: {
  config: GitHubConfig;
  warKey: { date: string; rightName: string };
  stars: [string, string];
  size: string;
  localSnapshot: WarsSnapshot;
}): Promise<WarsSnapshot> {
  const { config, warKey, stars, size, localSnapshot } = params;
  const repo = config.repo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
  const branch = config.branch.trim() || 'main';
  const filePath = config.path.trim().replace(/^\/+/, '') || 'data/wars.json';
  const token = config.token.trim();

  if (!repo || !repo.includes('/')) {
    throw new Error('Ingresa el repositorio con formato usuario/repositorio.');
  }
  if (!token) {
    throw new Error('Ingresa un token de GitHub válido para guardar los cambios.');
  }

  const endpoint = `https://api.github.com/repos/${repo}/contents/${filePath}`;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  const getRes = await fetch(`${endpoint}?ref=${encodeURIComponent(branch)}`, {
    headers,
  });

  if (!getRes.ok) {
    const errBody = await getRes.json().catch(() => ({}));
    throw new Error(
      errBody?.message
        ? `Error al leer ${filePath} en GitHub: ${errBody.message}`
        : `No se pudo leer ${filePath} en GitHub (HTTP ${getRes.status}).`
    );
  }

  const fileMeta = (await getRes.json()) as { sha: string; content?: string };
  let baseSnapshot: WarsSnapshot = localSnapshot;
  if (fileMeta.content) {
    try {
      baseSnapshot = JSON.parse(fromBase64Utf8(fileMeta.content)) as WarsSnapshot;
    } catch {
      baseSnapshot = localSnapshot;
    }
  }

  let matched = false;
  const updatedWars = baseSnapshot.wars.map((w) => {
    if (
      w.date === warKey.date &&
      w.right.name.trim().toUpperCase() === warKey.rightName.trim().toUpperCase()
    ) {
      matched = true;
      return {
        ...w,
        stars: [stars[0].trim() || '—', stars[1].trim() || '—'],
        size: size.trim() || '—',
      };
    }
    return w;
  });

  if (!matched) {
    throw new Error('No se encontró la guerra seleccionada en data/wars.json.');
  }

  const nextSnapshot: WarsSnapshot = {
    ...baseSnapshot,
    wars: updatedWars,
  };

  const putRes = await fetch(endpoint, {
    method: 'PUT',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message: `chore: editar tamaño y estrellas de guerra vs ${warKey.rightName} (${warKey.date})`,
      content: toBase64Utf8(JSON.stringify(nextSnapshot, null, 2) + '\n'),
      sha: fileMeta.sha,
      branch,
    }),
  });

  if (!putRes.ok) {
    const errBody = await putRes.json().catch(() => ({}));
    throw new Error(
      errBody?.message
        ? `Error al guardar en GitHub: ${errBody.message}`
        : `No se pudo guardar en GitHub (HTTP ${putRes.status}).`
    );
  }

  return nextSnapshot;
}
