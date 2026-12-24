import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Moon,
  Package,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import loginWarehouseBg from '../../assets/images/login_warehouse_bg_1798118035174.jpg';
import { BrandMark } from '../../components/BrandMark';
import { ApiError } from '../../lib/api';
import { useAuth } from './AuthContext';

const THEME_STORAGE_KEY = 'stockflow_state_v1';

function getInitialDarkMode() {
  if (document.documentElement.classList.contains('dark')) {
    return true;
  }
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return parsed?.settings?.theme === 'dark';
  } catch {
    return false;
  }
}

function getSafeRedirect(raw) {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw === '/login') {
    return '/';
  }
  return raw;
}

function mapLoginError(err) {
  if (err instanceof ApiError) {
    switch (err.code) {
      case 'INVALID_CREDENTIALS':
        return 'E-mail ou senha inválidos.';
      case 'USER_INACTIVE':
        return 'Sua conta está inativa. Procure um administrador.';
      case 'RATE_LIMIT_EXCEEDED':
        return 'Muitas tentativas. Aguarde um momento e tente novamente.';
      case 'VALIDATION_ERROR':
        return 'Verifique o formato do e-mail e da senha.';
      default:
        return err.message || 'Não foi possível autenticar. Tente novamente.';
    }
  }
  return 'Não foi possível conectar ao servidor. Verifique se a API está ativa.';
}

export function LoginPage() {
  const { login, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTo = getSafeRedirect(searchParams.get('redirect'));

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [bgFailed, setBgFailed] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [isDark, setIsDark] = useState(() => getInitialDarkMode());

  useEffect(() => {
    if (isAuthenticated) {
      navigate(redirectTo, { replace: true });
    }
  }, [isAuthenticated, navigate, redirectTo]);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      const next = {
        ...parsed,
        settings: {
          ...(parsed?.settings ?? {}),
          theme: isDark ? 'dark' : 'light',
        },
      };
      window.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  useEffect(() => {
    if (!forgotOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setForgotOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [forgotOpen]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedEmail || !password) {
      setError('Preencha e-mail e senha para entrar.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Informe um endereço de e-mail válido.');
      return;
    }

    setError('');
    setIsSubmitting(true);

    try {
      await login({ email: trimmedEmail, password });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(mapLoginError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center overflow-hidden bg-surface text-on-surface font-body antialiased">
      {/* Background Warehouse Image + Warm Scrim + Terracotta Wave */}
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
        {!bgFailed ? (
          <img
            src={loginWarehouseBg}
            alt=""
            onError={() => setBgFailed(true)}
            className="w-full h-full object-cover object-right opacity-45 dark:opacity-20"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-surface-low via-surface-container to-surface-variant" />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-surface via-surface/90 to-surface/30" />
        <svg
          className="absolute bottom-0 left-0 w-[460px] max-w-[85vw] h-52 text-brand-terracotta"
          viewBox="0 0 400 220"
          fill="none"
          preserveAspectRatio="none"
        >
          <path
            d="M0 40 C95 30, 150 115, 245 140 C315 158, 365 185, 400 220 L0 220 Z"
            fill="currentColor"
            opacity="0.85"
          />
          <path
            d="M0 95 C110 85, 180 155, 290 175 C340 184, 375 202, 400 220 L0 220 Z"
            fill="currentColor"
          />
        </svg>
      </div>

      {/* Top Header with Theme Toggle */}
      <header className="absolute top-0 inset-x-0 z-20 w-full max-w-[1880px] mx-auto px-6 py-5 flex items-center justify-end">
        <button
          type="button"
          onClick={() => setIsDark((prev) => !prev)}
          aria-label={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
          title={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
          className="inline-flex items-center justify-center p-2 rounded-lg bg-surface-lowest/80 border border-outline-variant text-on-surface-variant hover:text-on-surface hover:bg-surface-low transition-colors"
        >
          {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>
      </header>

      {/* Main Split Content */}
      <main className="relative z-10 w-full max-w-5xl mx-auto px-6 py-16 grid grid-cols-1 lg:grid-cols-12 items-center gap-10">
        {/* Left Value Proposition */}
        <section className="lg:col-span-6 flex flex-col gap-6 max-w-md mx-auto lg:mx-0">
          <BrandMark size="lg" />

          <div className="flex flex-col gap-3">
            <h1 className="font-headline text-[34px] sm:text-[38px] leading-[1.15] text-on-surface">
              Seu estoque sob controle, sem conflitos.
            </h1>
            <p className="text-[15px] leading-relaxed text-on-surface-variant">
              Acompanhe saldos por depósito, reservas atômicas e histórico auditável em um único
              painel.
            </p>
          </div>

          <ul className="flex flex-col gap-4 pt-2">
            <li className="flex items-center gap-3.5">
              <span className="w-9 h-9 rounded-full bg-brand-terracotta bg-gradient-to-br from-white/25 via-transparent to-transparent text-on-brand-terracotta flex items-center justify-center shrink-0">
                <Package className="w-4 h-4" />
              </span>
              <span className="text-[15px] font-medium text-on-surface">
                Controle em tempo real por depósito
              </span>
            </li>
            <li className="flex items-center gap-3.5">
              <span className="w-9 h-9 rounded-full bg-brand-terracotta bg-gradient-to-br from-white/25 via-transparent to-transparent text-on-brand-terracotta flex items-center justify-center shrink-0">
                <BarChart3 className="w-4 h-4" />
              </span>
              <span className="text-[15px] font-medium text-on-surface">
                Alertas críticos e métricas claras
              </span>
            </li>
            <li className="flex items-center gap-3.5">
              <span className="w-9 h-9 rounded-full bg-brand-terracotta bg-gradient-to-br from-white/25 via-transparent to-transparent text-on-brand-terracotta flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </span>
              <span className="text-[15px] font-medium text-on-surface">
                Reservas seguras e auditoria completa
              </span>
            </li>
          </ul>
        </section>

        {/* Right Auth Card */}
        <section className="lg:col-span-6 flex justify-center">
          <article className="w-full max-w-md rounded-2xl bg-surface-lowest border border-outline-variant p-7 sm:p-8 sf-card-shadow flex flex-col gap-6">
            <header className="flex flex-col items-center text-center gap-3">
              <BrandMark size="md" stacked />
              <div className="flex flex-col gap-1">
                <h2 className="font-headline text-[24px] leading-tight text-on-surface">
                  Entrar no StockFlow
                </h2>
                <p className="text-[13px] text-on-surface-variant">
                  Acesse com suas credenciais corporativas
                </p>
              </div>
            </header>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
              {/* E-mail */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="login-email" className="text-[12px] font-semibold text-on-surface">
                  E-mail
                </label>
                <div className="flex items-center gap-2.5 px-3.5 h-11 rounded-lg bg-surface-low border border-outline-variant focus-within:border-brand-terracotta focus-within:bg-surface-lowest transition-colors">
                  <Mail className="w-4 h-4 text-brand-terracotta shrink-0" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    autoFocus
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="voce@empresa.com"
                    required
                    className="w-full bg-transparent border-0 p-0 text-[14px] text-on-surface placeholder:text-on-surface-variant focus:outline-none"
                  />
                </div>
              </div>

              {/* Password */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="login-password"
                    className="text-[12px] font-semibold text-on-surface"
                  >
                    Senha
                  </label>
                  <button
                    type="button"
                    onClick={() => setForgotOpen(true)}
                    className="text-[12px] font-medium text-brand-terracotta hover:underline"
                  >
                    Esqueci minha senha
                  </button>
                </div>
                <div className="flex items-center gap-2.5 px-3.5 h-11 rounded-lg bg-surface-low border border-outline-variant focus-within:border-brand-terracotta focus-within:bg-surface-lowest transition-colors">
                  <Lock className="w-4 h-4 text-brand-terracotta shrink-0" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Digite sua senha"
                    required
                    className="w-full bg-transparent border-0 p-0 text-[14px] text-on-surface placeholder:text-on-surface-variant focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Exibir senha'}
                    className="text-on-surface-variant hover:text-on-surface transition-colors shrink-0"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Inline Error */}
              {error && (
                <div
                  role="alert"
                  className="rounded-lg bg-error-container text-on-error-container px-3.5 py-2.5 text-[13px] font-medium"
                >
                  {error}
                </div>
              )}

              {/* Submit */}
              <button
                type="submit"
                disabled={isSubmitting}
                aria-busy={isSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 h-11 mt-1 rounded-lg bg-primary hover:bg-primary-hover disabled:opacity-70 text-on-primary text-[14px] font-semibold transition-colors cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Entrando...</span>
                  </>
                ) : (
                  <>
                    <span>Entrar</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            <p className="text-center text-[12px] text-on-surface-variant">
              Precisa de acesso? Solicite uma conta ao administrador do sistema.
            </p>
          </article>
        </section>
      </main>

      {/* Forgot Password Info Modal */}
      {forgotOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4"
          onClick={() => setForgotOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="forgot-dialog-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-xl bg-surface-lowest border border-outline-variant p-6 sf-card-shadow flex flex-col gap-4"
          >
            <div className="flex items-start justify-between gap-3">
              <h3 id="forgot-dialog-title" className="text-[18px] font-semibold text-on-surface">
                Redefinição de senha
              </h3>
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                aria-label="Fechar"
                className="text-on-surface-variant hover:text-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[13px] text-on-surface-variant leading-relaxed">
              No momento, a redefinição de senha é realizada diretamente pelo administrador do
              sistema. Entre em contato com o responsável pela conta da sua equipe.
            </p>
            <button
              type="button"
              onClick={() => setForgotOpen(false)}
              className="w-full h-10 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-[13px] font-semibold transition-colors"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

