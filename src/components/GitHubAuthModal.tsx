import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { verifyGitHubEditorAccess, type GitHubConfig } from '../utils/githubSync';

interface GitHubAuthModalProps {
  open: boolean;
  config: GitHubConfig;
  onAuthenticated: (verifiedConfig: GitHubConfig) => void;
  onLogout: () => void;
  onClose: () => void;
}

export function GitHubAuthModal({
  open,
  config,
  onAuthenticated,
  onLogout,
  onClose,
}: GitHubAuthModalProps) {
  const [draftUsername, setDraftUsername] = useState(config.username);
  const [draftToken, setDraftToken] = useState(config.token);
  const [draftRepo, setDraftRepo] = useState(config.repo);
  const [draftBranch, setDraftBranch] = useState(config.branch);
  const [verifying, setVerifying] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraftUsername(config.username);
    setDraftToken(config.token);
    setDraftRepo(config.repo);
    setDraftBranch(config.branch);
    setErrorText(null);
    setVerifying(false);
  }, [open, config.username, config.token, config.repo, config.branch]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText(null);
    setVerifying(true);
    try {
      const verified = await verifyGitHubEditorAccess({
        username: draftUsername,
        token: draftToken,
        repo: draftRepo,
        branch: draftBranch,
        path: config.path,
      });
      onAuthenticated(verified);
      onClose();
    } catch (err) {
      setErrorText(
        err instanceof Error
          ? err.message
          : 'No se pudo verificar el usuario y token en GitHub.'
      );
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-x-hidden overflow-y-auto bg-black/75 p-3 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="github-modal-title"
    >
      <div className="max-h-[90dvh] w-full max-w-md min-w-0 overflow-y-auto rounded-xl border border-[#3a2f56] bg-[#14111e] p-4 shadow-2xl sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3
              id="github-modal-title"
              className="font-display text-base font-bold text-[#e5b84b]"
            >
              Ingresar a Modo Edición (GitHub)
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#a69ec0]">
              Ingresa tu usuario de GitHub y un token personal válido con permiso{' '}
              <span className="font-mono text-[#c4b5fd]">
                Contents: Read &amp; Write
              </span>
              . Las credenciales se validan directamente con GitHub antes de activar la edición.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg p-1 text-[#857ca1] hover:text-[#f4f1f8]"
            aria-label="Cerrar ventana de token"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {config.verified && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#34d399]/40 bg-[#34d399]/10 px-3 py-2 text-xs text-[#34d399]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span className="min-w-0 break-words">
              Sesión verificada como{' '}
              <strong className="font-mono">@{config.username}</strong> en{' '}
              <span className="font-mono">{config.repo}</span>
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label
              htmlFor="github-username-input"
              className="block text-xs font-medium text-[#a69ec0]"
            >
              Usuario de GitHub <span className="text-[#fb7185]">*</span>
            </label>
            <input
              id="github-username-input"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={draftUsername}
              onChange={(e) => {
                setDraftUsername(e.target.value);
                if (errorText) setErrorText(null);
              }}
              placeholder="ej. DomiPal0"
              className="touch-manipulation mt-1 w-full min-w-0 rounded-xl border border-[#262038] bg-[#0c0a12] px-3 py-2 font-mono text-base text-[#f4f1f8] placeholder-[#857ca1] focus:border-[#8b5cf6] focus:outline-none sm:text-xs"
            />
          </div>

          <div>
            <label
              htmlFor="github-token-input"
              className="block text-xs font-medium text-[#a69ec0]"
            >
              Token de GitHub (PAT) <span className="text-[#fb7185]">*</span>
            </label>
            <input
              id="github-token-input"
              type="password"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={draftToken}
              onChange={(e) => {
                setDraftToken(e.target.value);
                if (errorText) setErrorText(null);
              }}
              placeholder="ghp_... o github_pat_..."
              className="touch-manipulation mt-1 w-full min-w-0 rounded-xl border border-[#262038] bg-[#0c0a12] px-3 py-2 font-mono text-base text-[#f4f1f8] placeholder-[#857ca1] focus:border-[#8b5cf6] focus:outline-none sm:text-xs"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <label
                htmlFor="github-repo-input"
                className="block text-xs font-medium text-[#a69ec0]"
              >
                Repositorio (usuario/repo)
              </label>
              <input
                id="github-repo-input"
                type="text"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={draftRepo}
                onChange={(e) => {
                  setDraftRepo(e.target.value);
                  if (errorText) setErrorText(null);
                }}
                placeholder="usuario/repositorio"
                className="touch-manipulation mt-1 w-full min-w-0 rounded-xl border border-[#262038] bg-[#0c0a12] px-3 py-2 font-mono text-base text-[#f4f1f8] placeholder-[#857ca1] focus:border-[#8b5cf6] focus:outline-none sm:text-xs"
              />
            </div>

            <div className="min-w-0">
              <label
                htmlFor="github-branch-input"
                className="block text-xs font-medium text-[#a69ec0]"
              >
                Rama
              </label>
              <input
                id="github-branch-input"
                type="text"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={draftBranch}
                onChange={(e) => {
                  setDraftBranch(e.target.value);
                  if (errorText) setErrorText(null);
                }}
                placeholder="main"
                className="touch-manipulation mt-1 w-full min-w-0 rounded-xl border border-[#262038] bg-[#0c0a12] px-3 py-2 font-mono text-base text-[#f4f1f8] placeholder-[#857ca1] focus:border-[#8b5cf6] focus:outline-none sm:text-xs"
              />
            </div>
          </div>

          {errorText && (
            <div className="flex items-start gap-2 rounded-xl border border-[#fb7185]/40 bg-[#fb7185]/10 px-3 py-2 text-xs text-[#fb7185]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="min-w-0 break-words">{errorText}</span>
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
            {config.verified ? (
              <button
                type="button"
                disabled={verifying}
                onClick={() => {
                  onLogout();
                  onClose();
                }}
                className="rounded-xl border border-[#262038] px-3 py-2 text-xs font-semibold text-[#fb7185] hover:bg-[#e11d48]/10 disabled:opacity-50"
              >
                Salir / Cerrar sesión
              </button>
            ) : (
              <span className="text-[11px] text-[#857ca1]">
                Solo se mantiene en memoria durante esta sesión.
              </span>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={verifying}
                onClick={onClose}
                className="rounded-xl border border-[#262038] bg-[#0c0a12] px-3.5 py-2 text-xs font-semibold text-[#a69ec0] hover:text-[#f4f1f8] disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={verifying}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#8b5cf6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#7c3aed] disabled:opacity-60"
              >
                {verifying ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Verificando...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Verificar y activar</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
