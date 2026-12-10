import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  Lock,
  User,
} from 'lucide-react';
import { FIREBASE_PROJECT_ID } from '../firebase';
import { BLUEPRINT_LIMITS } from '../types/vacation';

interface AuthScreenProps {
  availableTeams: string[];
  onSignInWithCredentials: (username: string, password: string) => Promise<void>;
  onFirstRunAdminSetup: (payload: {
    displayName: string;
    team: string;
    password: string;
  }) => Promise<void>;
  authError?: string | null;
  providerNotEnabled?: boolean;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  availableTeams,
  onSignInWithCredentials,
  onFirstRunAdminSetup,
  authError,
  providerNotEnabled = false,
}) => {
  const [setupMode, setSetupMode] = useState(false);
  const [loading, setLoading] = useState(false);

  // Login state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // First-run admin setup state
  const [adminName, setAdminName] = useState('Administrador');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(true);

  const [formError, setFormError] = useState<string | null>(null);

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setFormError('Informe usuário e senha.');
      return;
    }
    setFormError(null);
    setLoading(true);
    try {
      await onSignInWithCredentials(username, password);
    } finally {
      setLoading(false);
    }
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adminName.trim().length < BLUEPRINT_LIMITS.NAME_MIN) {
      setFormError('Informe o nome do administrador.');
      return;
    }
    if (adminPassword.length < BLUEPRINT_LIMITS.MIN_PASSWORD_LENGTH) {
      setFormError(
        `A senha deve ter no mínimo ${BLUEPRINT_LIMITS.MIN_PASSWORD_LENGTH} caracteres.`
      );
      return;
    }
    setFormError(null);
    setLoading(true);
    try {
      await onFirstRunAdminSetup({
        displayName: adminName.trim(),
        team: availableTeams[0] || 'Operações',
        password: adminPassword,
      });
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Não foi possível criar o usuário administrador.'
      );
    } finally {
      setLoading(false);
    }
  };

  const displayedError = formError || authError;

  return (
    <div className="relative min-h-screen bg-slate-900 flex items-center justify-center p-6 md:p-10 overflow-hidden">
      <img
        src="/src/assets/images/praia_palmeiras_fundo_1796416756711.jpg"
        alt="Praia tropical com palmeiras"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover select-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-slate-900/10"
      />
      <main className="relative z-10 w-full flex items-center justify-center">
        <div className="w-full max-w-md">
          <div className="bg-white/35 backdrop-blur-sm border border-white/45 rounded-xl p-6 sm:p-8 shadow-2xl">
            {!setupMode ? (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-xl font-semibold text-slate-900">
                    Entrar no calendário
                  </h2>
                </div>

                {displayedError && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1.5">
                    <p>{displayedError}</p>
                    {providerNotEnabled && (
                      <p className="text-rose-700">
                        Para ativar o login por usuário e senha, abra{' '}
                        <a
                          href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/providers`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline font-semibold hover:text-rose-900"
                        >
                          Authentication → Sign-in method no Firebase Console
                        </a>
                        , clique em <strong>E-mail/senha</strong>, ative a primeira chave e salve.
                      </p>
                    )}
                  </div>
                )}

                <form onSubmit={handleCredentialsSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-900 mb-1.5">
                      Usuário
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        autoComplete="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Seu usuário"
                        className="w-full pl-9 pr-3 py-2 text-sm bg-white/55 text-slate-900 placeholder:text-slate-600 border border-white/60 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-900 mb-1.5">
                      Senha
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Sua senha"
                        className="w-full pl-9 pr-10 py-2 text-sm bg-white/55 text-slate-900 placeholder:text-slate-600 border border-white/60 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {loading ? 'Entrando...' : 'Entrar'}
                  </button>
                </form>
              </div>
            ) : (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-xl font-semibold text-slate-900">
                    Configurar administrador inicial
                  </h2>
                  <p className="text-sm font-medium text-slate-800 mt-1">
                    Defina a senha para o usuário <strong className="font-mono">admin</strong> no
                    primeiro acesso.
                  </p>
                </div>

                {displayedError && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1.5">
                    <p>{displayedError}</p>
                    {providerNotEnabled && (
                      <p className="text-rose-700">
                        Abra{' '}
                        <a
                          href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/providers`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline font-semibold hover:text-rose-900"
                        >
                          Authentication → Sign-in method no Firebase Console
                        </a>
                        , selecione <strong>E-mail/senha</strong>, ative a primeira opção e salve.
                      </p>
                    )}
                  </div>
                )}

                <form onSubmit={handleSetupSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-900 mb-1.5">
                      Usuário
                    </label>
                    <input
                      type="text"
                      readOnly
                      value="admin"
                      className="w-full px-3 py-2 text-sm font-mono border border-white/50 rounded-lg bg-white/40 text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-900 mb-1.5">
                      Nome de exibição
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={BLUEPRINT_LIMITS.NAME_MAX}
                      value={adminName}
                      onChange={(e) => setAdminName(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white/55 text-slate-900 border border-white/60 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-900 mb-1.5">
                      Senha do admin (mín. 6 caracteres)
                    </label>
                    <div className="relative">
                      <input
                        type={showAdminPassword ? 'text' : 'password'}
                        required
                        minLength={BLUEPRINT_LIMITS.MIN_PASSWORD_LENGTH}
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        placeholder="Defina a senha inicial"
                        className="w-full pl-3 pr-10 py-2 text-sm font-mono bg-white/55 text-slate-900 placeholder:text-slate-600 border border-white/60 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPassword(!showAdminPassword)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        {showAdminPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {loading ? 'Configurando...' : 'Criar admin e entrar'}
                  </button>
                </form>

                <div className="pt-2 border-t border-white/40 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setFormError(null);
                      setSetupMode(false);
                    }}
                    className="text-xs font-semibold text-slate-900 hover:text-blue-700 transition-colors cursor-pointer"
                  >
                    Voltar para o login
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
