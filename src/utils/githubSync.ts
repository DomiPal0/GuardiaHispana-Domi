import type { WarPlan, WarsSnapshot } from '../types';

export interface GitHubConfig {
  repo: string;
  branch: string;
  path: string;
  token: string;
  verified: boolean;
  accountLogin?: string;
}

const GITHUB_CFG_KEY = 'guardia-hispana-github-cfg-v1';
const DEFAULT_REPO = 'DomiPal0/GuardiaHispana-Domi';
const TOKEN_PREFIX_RE = /^(?:ghp_|github_pat_|gho_|ghu_|ghs_|ghr_)[A-Za-z0-9_]{16,}$/;

export function detectDefaultRepo(): string {
  if (typeof window === 'undefined') return DEFAULT_REPO;
  const host = window.location.hostname;
  const parts = window.location.pathname.split('/').filter(Boolean);
  if (host.endsWith('.github.io')) {
    const owner = host.replace(/\.github\.io$/i, '');
    const repo = parts[0] || `${owner}.github.io`;
    return `${owner}/${repo}`;
  }
  return DEFAULT_REPO;
}

export function normalizeRepoInput(repoInput: string): string {
  return repoInput
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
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
        verified: false,
      };
    }
    const parsed = JSON.parse(raw) as Partial<GitHubConfig>;
    const repo = normalizeRepoInput(parsed.repo || detected) || detected;
    const branch = (parsed.branch || 'main').trim() || 'main';
    const path = (parsed.path || 'data/wars.json').trim() || 'data/wars.json';
    const token = typeof parsed.token === 'string' ? parsed.token.trim() : '';
    const hasValidSavedSession = Boolean(
      parsed.verified && token && TOKEN_PREFIX_RE.test(token) && repo.includes('/')
    );

    return {
      repo,
      branch,
      path,
      token: hasValidSavedSession ? token : '',
      verified: hasValidSavedSession,
      accountLogin: hasValidSavedSession ? parsed.accountLogin || '' : '',
    };
  } catch {
    return {
      repo: detected,
      branch: 'main',
      path: 'data/wars.json',
      token: '',
      verified: false,
    };
  }
}

export function saveGitHubConfig(cfg: GitHubConfig): void {
  try {
    const payload =
      cfg.verified && cfg.token.trim()
        ? {
            repo: cfg.repo,
            branch: cfg.branch,
            path: cfg.path,
            token: cfg.token.trim(),
            verified: true,
            accountLogin: cfg.accountLogin || '',
          }
        : {
            repo: cfg.repo,
            branch: cfg.branch,
            path: cfg.path,
          };
    localStorage.setItem(GITHUB_CFG_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearGitHubToken(): GitHubConfig {
  const current = loadGitHubConfig();
  const next: GitHubConfig = {
    ...current,
    token: '',
    verified: false,
    accountLogin: '',
  };
  saveGitHubConfig(next);
  return next;
}

export class GitHubAuthInvalidError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GitHubAuthInvalidError';
  }
}

export async function verifyGitHubEditorAccess(params: {
  token: string;
  repo: string;
  branch: string;
  path?: string;
}): Promise<GitHubConfig> {
  const token = params.token.trim();
  const branch = params.branch.trim() || 'main';
  const filePath = (params.path || 'data/wars.json').trim().replace(/^\/+/, '') || 'data/wars.json';
  const repo = normalizeRepoInput(params.repo);

  if (!token) {
    throw new GitHubAuthInvalidError('Debes ingresar un token personal de GitHub (PAT).');
  }
  if (/\s/.test(token) || !TOKEN_PREFIX_RE.test(token)) {
    throw new GitHubAuthInvalidError(
      'El token no tiene un formato válido de GitHub (debe iniciar con ghp_ o github_pat_).'
    );
  }
  if (!repo || !repo.includes('/')) {
    throw new GitHubAuthInvalidError(
      'Ingresa el repositorio con formato usuario/repositorio.'
    );
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  // 1. Validate repository access & write (push) permission
  const repoRes = await fetch(`https://api.github.com/repos/${repo}`, {
    headers,
    cache: 'no-store',
  });

  if (repoRes.status === 401) {
    throw new GitHubAuthInvalidError(
      'Token inválido o expirado. GitHub rechazó las credenciales.'
    );
  }
  if (repoRes.status === 404 || repoRes.status === 403) {
    throw new GitHubAuthInvalidError(
      'El token no tiene acceso al repositorio indicado o el repositorio no existe.'
    );
  }
  if (!repoRes.ok) {
    throw new Error(`No se pudo validar el repositorio en GitHub (HTTP ${repoRes.status}).`);
  }

  const repoData = (await repoRes.json()) as {
    full_name?: string;
    permissions?: { admin?: boolean; maintain?: boolean; push?: boolean };
  };

  if (!repoData.permissions?.push) {
    throw new GitHubAuthInvalidError(
      'El token es de solo lectura o no pertenece a un editor autorizado (requiere permiso Contents: Read & Write).'
    );
  }

  // 2. Verify branch and target file are accessible
  const fileRes = await fetch(
    `https://api.github.com/repos/${repo}/contents/${filePath}?ref=${encodeURIComponent(branch)}`,
    { headers, cache: 'no-store' }
  );

  if (fileRes.status === 401 || fileRes.status === 403) {
    throw new GitHubAuthInvalidError(
      'El token no tiene autorización para acceder al contenido del repositorio.'
    );
  }
  if (!fileRes.ok) {
    throw new GitHubAuthInvalidError(
      `No se pudo acceder a ${filePath} en la rama "${branch}" (HTTP ${fileRes.status}).`
    );
  }

  // 3. Optionally fetch authenticated account handle for display
  let accountLogin = '';
  try {
    const userRes = await fetch('https://api.github.com/user', {
      headers,
      cache: 'no-store',
    });
    if (userRes.status === 401) {
      throw new GitHubAuthInvalidError('Token inválido. GitHub rechazó la autenticación.');
    }
    if (userRes.ok) {
      const userData = (await userRes.json()) as { login?: string };
      accountLogin = userData.login || '';
    }
  } catch (err) {
    if (err instanceof GitHubAuthInvalidError) throw err;
  }

  return {
    repo: repoData.full_name || repo,
    branch,
    path: filePath,
    token,
    verified: true,
    accountLogin,
  };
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
  const repo = normalizeRepoInput(config.repo);
  const branch = config.branch.trim() || 'main';
  const filePath = config.path.trim().replace(/^\/+/, '') || 'data/wars.json';
  const token = config.token.trim();

  if (!config.verified) {
    throw new Error('Debes verificar primero tu token de GitHub.');
  }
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
    cache: 'no-store',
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

export async function commitWarPlanToGitHub(params: {
  config: GitHubConfig;
  plan: WarPlan;
}): Promise<void> {
  const { config, plan } = params;
  const repo = normalizeRepoInput(config.repo);
  const branch = config.branch.trim() || 'main';
  const token = config.token.trim();

  if (!config.verified || !token || !repo.includes('/')) {
    throw new Error('Modo edición no verificado.');
  }

  const endpoint = `https://api.github.com/repos/${repo}/contents/data/war-plan.json`;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  const getRes = await fetch(`${endpoint}?ref=${encodeURIComponent(branch)}`, {
    headers,
    cache: 'no-store',
  });

  if (!getRes.ok) {
    const errBody = await getRes.json().catch(() => ({}));
    throw new Error(
      errBody?.message || `No se pudo leer data/war-plan.json (HTTP ${getRes.status}).`
    );
  }

  const fileMeta = (await getRes.json()) as { sha: string };

  const putRes = await fetch(endpoint, {
    method: 'PUT',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message: `chore: actualizar asignaciones de Sala de Guerra (${plan.updated_at})`,
      content: toBase64Utf8(JSON.stringify(plan, null, 2) + '\n'),
      sha: fileMeta.sha,
      branch,
    }),
  });

  if (!putRes.ok) {
    const errBody = await putRes.json().catch(() => ({}));
    throw new Error(
      errBody?.message || `No se pudo guardar data/war-plan.json (HTTP ${putRes.status}).`
    );
  }
}
