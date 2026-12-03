import type { WarPlan, WarsSnapshot } from '../types';

export interface GitHubConfig {
  username: string;
  repo: string;
  branch: string;
  path: string;
  token: string;
  verified: boolean;
}

const GITHUB_CFG_KEY = 'guardia-hispana-github-cfg-v1';
const DEFAULT_REPO = 'DomiPal0/GuardiaHispana-Domi';
const TOKEN_PREFIX_RE = /^(?:ghp_|github_pat_|gho_|ghu_|ghs_|ghr_)[A-Za-z0-9_]{16,}$/;
const USERNAME_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;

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

export function normalizeRepoInput(repoInput: string, username?: string): string {
  const cleaned = repoInput
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  if (!cleaned) return '';
  if (cleaned.includes('/')) return cleaned;
  const cleanUser = (username || '').trim();
  return cleanUser ? `${cleanUser}/${cleaned}` : cleaned;
}

export function loadGitHubConfig(): GitHubConfig {
  const detected = detectDefaultRepo();
  try {
    const raw = localStorage.getItem(GITHUB_CFG_KEY);
    if (!raw) {
      return {
        username: '',
        repo: detected,
        branch: 'main',
        path: 'data/wars.json',
        token: '',
        verified: false,
      };
    }
    const parsed = JSON.parse(raw) as Partial<GitHubConfig>;
    // Never restore secret tokens from localStorage; editor sessions require live verification in memory
    const sanitized = {
      repo: parsed.repo || detected,
      branch: parsed.branch || 'main',
      path: parsed.path || 'data/wars.json',
    };
    localStorage.setItem(GITHUB_CFG_KEY, JSON.stringify(sanitized));
    return {
      username: '',
      repo: sanitized.repo,
      branch: sanitized.branch,
      path: sanitized.path,
      token: '',
      verified: false,
    };
  } catch {
    return {
      username: '',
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
    // Persist only non-secret repository metadata; keep username/token/verified in React memory only
    localStorage.setItem(
      GITHUB_CFG_KEY,
      JSON.stringify({
        repo: cfg.repo,
        branch: cfg.branch,
        path: cfg.path,
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function clearGitHubToken(): GitHubConfig {
  const current = loadGitHubConfig();
  const next: GitHubConfig = {
    ...current,
    username: '',
    token: '',
    verified: false,
  };
  saveGitHubConfig(next);
  return next;
}

export async function verifyGitHubEditorAccess(params: {
  username: string;
  token: string;
  repo: string;
  branch: string;
  path?: string;
}): Promise<GitHubConfig> {
  const username = params.username.trim();
  const token = params.token.trim();
  const branch = params.branch.trim() || 'main';
  const filePath = (params.path || 'data/wars.json').trim().replace(/^\/+/, '') || 'data/wars.json';
  const repo = normalizeRepoInput(params.repo, username);

  if (!username) {
    throw new Error('Debes ingresar tu usuario de GitHub.');
  }
  if (!USERNAME_RE.test(username)) {
    throw new Error('El usuario de GitHub no tiene un formato válido.');
  }
  if (!token) {
    throw new Error('Debes ingresar un token personal de GitHub (PAT).');
  }
  if (/\s/.test(token) || !TOKEN_PREFIX_RE.test(token)) {
    throw new Error(
      'El token no tiene un formato válido de GitHub (debe iniciar con ghp_ o github_pat_).'
    );
  }
  if (!repo || !repo.includes('/')) {
    throw new Error('Ingresa el repositorio con formato usuario/repositorio.');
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
    throw new Error('Token inválido o expirado. GitHub rechazó las credenciales.');
  }
  if (repoRes.status === 404 || repoRes.status === 403) {
    throw new Error(
      'El token no tiene acceso al repositorio indicado o el repositorio no existe.'
    );
  }
  if (!repoRes.ok) {
    throw new Error(`No se pudo validar el repositorio en GitHub (HTTP ${repoRes.status}).`);
  }

  const repoData = (await repoRes.json()) as {
    full_name?: string;
    owner?: { login?: string };
    permissions?: { admin?: boolean; maintain?: boolean; push?: boolean };
  };

  if (!repoData.permissions?.push) {
    throw new Error(
      'El token es de solo lectura o no pertenece a un editor autorizado (requiere permiso Contents: Read & Write).'
    );
  }

  // 2. Verify that the authenticated token belongs to the entered GitHub username
  let usernameVerified = false;
  const userRes = await fetch('https://api.github.com/user', {
    headers,
    cache: 'no-store',
  });

  if (userRes.status === 401) {
    throw new Error('Token inválido. GitHub rechazó la autenticación.');
  }
  if (userRes.ok) {
    const userData = (await userRes.json()) as { login?: string };
    if (!userData.login || userData.login.toLowerCase() !== username.toLowerCase()) {
      throw new Error(
        `El usuario "${username}" no coincide con la cuenta propietaria de este token.`
      );
    }
    usernameVerified = true;
  } else {
    // Repo-scoped fine-grained PATs may not allow GET /user; verify via collaborator permission or owner
    const collabRes = await fetch(
      `https://api.github.com/repos/${repo}/collaborators/${encodeURIComponent(username)}/permission`,
      { headers, cache: 'no-store' }
    );
    if (collabRes.ok) {
      const collabData = (await collabRes.json()) as { permission?: string };
      if (!['admin', 'write'].includes((collabData.permission || '').toLowerCase())) {
        throw new Error(
          `El usuario "${username}" no tiene permisos de escritura en ${repo}.`
        );
      }
      usernameVerified = true;
    } else if (
      repoData.owner?.login &&
      repoData.owner.login.toLowerCase() === username.toLowerCase()
    ) {
      usernameVerified = true;
    }
  }

  if (!usernameVerified) {
    throw new Error(
      `No se pudo verificar que el usuario "${username}" tenga acceso de editor en ${repo}.`
    );
  }

  // 3. Verify branch and target file are accessible
  const fileRes = await fetch(
    `https://api.github.com/repos/${repo}/contents/${filePath}?ref=${encodeURIComponent(branch)}`,
    { headers, cache: 'no-store' }
  );

  if (!fileRes.ok) {
    throw new Error(
      `No se pudo acceder a ${filePath} en la rama "${branch}" (HTTP ${fileRes.status}).`
    );
  }

  return {
    username,
    repo: repoData.full_name || repo,
    branch,
    path: filePath,
    token,
    verified: true,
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
  const repo = normalizeRepoInput(config.repo, config.username);
  const branch = config.branch.trim() || 'main';
  const filePath = config.path.trim().replace(/^\/+/, '') || 'data/wars.json';
  const token = config.token.trim();

  if (!config.verified || !config.username.trim()) {
    throw new Error('Debes verificar primero tu usuario y token de GitHub.');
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
  const repo = normalizeRepoInput(config.repo, config.username);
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
