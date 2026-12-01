import React, { useEffect, useRef, useState } from 'react';
import {
  CalendarDays,
  Mail,
  Lock,
  User,
  AlertCircle,
  ShieldCheck,
  Eye,
  EyeOff,
  UserCheck,
  MapPin,
  MailCheck,
  LogIn,
  UserPlus,
  HelpCircle,
} from 'lucide-react';
import { usePublicAuth } from '../contexts/PublicAuthContext';

declare global {
  interface Window {
    google?: any;
  }
}

const FOTOS = {
  foto1: '/images/123456.jpg',
  foto2: '/images/123.jpg',
  foto3: '/images/1234.jpg',
  foto4: '/images/agents.home-entities.18mpqo8.jpg',
  foto5: '/images/home-header2.home-header.1tbiu2x.jpg',
};

export default function PublicAuthGate() {
  const { login, register, loginWithGoogle, googleClientId } = usePublicAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const googleBtnRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!googleClientId || !googleBtnRef.current) return;

    const initGoogle = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async (response: { credential?: string }) => {
          if (!response.credential) return;
          setError(null);
          setSubmitting(true);
          const { error: err } = await loginWithGoogle(response.credential);
          if (err) setError(err.message);
          setSubmitting(false);
        },
      });
      googleBtnRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        width: 340,
        text: 'continue_with',
        locale: 'pt-BR',
      });
    };

    if (window.google?.accounts?.id) {
      initGoogle();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = initGoogle;
    document.head.appendChild(script);
  }, [googleClientId, loginWithGoogle]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'register') {
      if (nome.trim().length < 3) {
        setError('Informe seu nome completo.');
        return;
      }
      if (senha.length < 6) {
        setError('A senha deve ter pelo menos 6 caracteres.');
        return;
      }
      if (senha !== confirmarSenha) {
        setError('As senhas digitadas não coincidem.');
        return;
      }
    }

    setSubmitting(true);
    if (mode === 'register') {
      const { error: err } = await register(nome.trim(), email.trim(), senha);
      if (err) setError(err.message);
    } else {
      const { error: err } = await login(email.trim(), senha);
      if (err) setError(err.message);
    }
    setSubmitting(false);
  };

  return (
    <div className="min-h-screen w-full flex bg-slate-50">
      {/* Painel Esquerdo Institucional com Mosaico dos Espaços Culturais */}
      <div className="hidden lg:flex lg:w-7/12 relative overflow-hidden bg-[#00330a]">
        <div className="absolute inset-0 p-3 grid grid-cols-5 grid-rows-2 gap-2.5 opacity-45">
          <div className="col-span-3 row-span-2 rounded-2xl overflow-hidden">
            <img src={FOTOS.foto1} alt="Espaço cultural do Acre" className="w-full h-full object-cover" />
          </div>
          <div className="col-span-1 row-span-1 rounded-xl overflow-hidden">
            <img src={FOTOS.foto4} alt="Acervo cultural" className="w-full h-full object-cover" />
          </div>
          <div className="col-span-1 row-span-1 rounded-xl overflow-hidden">
            <img src={FOTOS.foto2} alt="Espaço cultural" className="w-full h-full object-cover" />
          </div>
          <div className="col-span-1 row-span-1 rounded-xl overflow-hidden">
            <img src={FOTOS.foto3} alt="Programação cultural" className="w-full h-full object-cover" />
          </div>
          <div className="col-span-1 row-span-1 rounded-xl overflow-hidden">
            <img src={FOTOS.foto5} alt="Patrimônio cultural" className="w-full h-full object-cover" />
          </div>
        </div>

        <div className="absolute inset-0 bg-gradient-to-t from-[#002908]/95 via-[#003b0c]/80 to-[#00450d]/60" />

        <div className="relative z-10 flex flex-col justify-between p-12 text-white w-full">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-white/15 border border-white/20 backdrop-blur-sm flex items-center justify-center">
              <CalendarDays size={22} />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-200">
                Governo do Estado do Acre
              </p>
              <p className="text-sm font-bold text-white">
                Fundação de Cultura Elias Mansour — FEM
              </p>
            </div>
          </div>

          <div className="max-w-lg space-y-6">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/20 text-xs font-semibold text-emerald-100 mb-4">
                <ShieldCheck size={14} />
                Portal Oficial de Agendamento
              </span>
              <h2 className="text-3xl font-display font-bold leading-tight">
                Solicite o uso de espaços culturais públicos do Acre
              </h2>
              <p className="text-sm text-white/80 mt-3 leading-relaxed">
                Aberto para cidadãos, produtores culturais, instituições de ensino, entidades e órgãos públicos.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 pt-2">
              <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-sm">
                <div className="w-9 h-9 rounded-xl bg-emerald-400/20 text-emerald-200 flex items-center justify-center shrink-0">
                  <UserCheck size={18} />
                </div>
                <div>
                  <p className="text-sm font-semibold">1. Identifique-se</p>
                  <p className="text-xs text-white/75">Seus dados básicos são preenchidos automaticamente no formulário.</p>
                </div>
              </div>
              <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-sm">
                <div className="w-9 h-9 rounded-xl bg-emerald-400/20 text-emerald-200 flex items-center justify-center shrink-0">
                  <MapPin size={18} />
                </div>
                <div>
                  <p className="text-sm font-semibold">2. Escolha o espaço e a data</p>
                  <p className="text-xs text-white/75">Consulte teatros, museus, bibliotecas e centros culturais do Estado.</p>
                </div>
              </div>
              <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-sm">
                <div className="w-9 h-9 rounded-xl bg-emerald-400/20 text-emerald-200 flex items-center justify-center shrink-0">
                  <MailCheck size={18} />
                </div>
                <div>
                  <p className="text-sm font-semibold">3. Acompanhe por e-mail</p>
                  <p className="text-xs text-white/75">Receba protocolo e notificações da análise pela coordenação do espaço.</p>
                </div>
              </div>
            </div>
          </div>

          <p className="text-xs text-white/60">
            Sistema GVC — Gestão de Visitantes e Espaços Culturais
          </p>
        </div>
      </div>

      {/* Painel Direito — Formulário de Acesso */}
      <div className="w-full lg:w-5/12 flex items-center justify-center p-6 sm:p-10 bg-white">
        <div className="w-full max-w-[400px] space-y-6">
          <div className="text-center lg:text-left">
            <div className="lg:hidden inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-[#00450d] text-white mb-3">
              <CalendarDays size={24} />
            </div>
            <h1 className="text-2xl font-display font-bold text-slate-900">
              {mode === 'login' ? 'Acesse sua conta' : 'Crie sua conta'}
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              {mode === 'login'
                ? 'Entre para solicitar ou acompanhar agendamentos de espaços.'
                : 'Cadastro rápido para cidadãos, instituições e órgãos públicos.'}
            </p>
          </div>

          <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(null); }}
              className={`py-2 text-sm font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <LogIn size={15} />
              Entrar
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError(null); }}
              className={`py-2 text-sm font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                mode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <UserPlus size={15} />
              Criar conta
            </button>
          </div>

          {googleClientId && (
            <div className="space-y-3">
              <div ref={googleBtnRef} className="flex justify-center" />
              <div className="relative flex items-center justify-center">
                <div className="border-t border-slate-200 w-full" />
                <span className="bg-white px-3 text-xs text-slate-400 uppercase tracking-wider">ou</span>
                <div className="border-t border-slate-200 w-full" />
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="pub-nome">
                  Nome Completo *
                </label>
                <div className="relative">
                  <User size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    id="pub-nome"
                    type="text"
                    required
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder="Seu nome completo"
                    className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00450d]/25 focus:border-[#00450d]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="pub-email">
                E-mail *
              </label>
              <div className="relative">
                <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="pub-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu@email.com"
                  className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00450d]/25 focus:border-[#00450d]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="pub-senha">
                Senha *
              </label>
              <div className="relative">
                <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="pub-senha"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  placeholder={mode === 'register' ? 'Mínimo 6 caracteres' : 'Sua senha'}
                  className="w-full pl-10 pr-10 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00450d]/25 focus:border-[#00450d]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="pub-confirm">
                  Confirmar Senha *
                </label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    id="pub-confirm"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmarSenha}
                    onChange={(e) => setConfirmarSenha(e.target.value)}
                    placeholder="Repita sua senha"
                    className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00450d]/25 focus:border-[#00450d]"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-[#00450d] hover:bg-[#0b5a1a] disabled:opacity-60 text-white font-semibold text-sm transition-colors shadow-sm flex items-center justify-center gap-2"
            >
              {submitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Aguarde...
                </>
              ) : mode === 'register' ? (
                <>
                  <UserPlus size={16} />
                  Criar conta e continuar
                </>
              ) : (
                <>
                  <LogIn size={16} />
                  Entrar para agendar
                </>
              )}
            </button>
          </form>

          <div className="pt-4 border-t border-slate-100 text-center space-y-2">
            <button
              type="button"
              onClick={() => setShowHelp(!showHelp)}
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-[#00450d] transition-colors"
            >
              <HelpCircle size={14} />
              Dúvidas sobre o agendamento?
            </button>
            {showHelp && (
              <p className="text-xs text-slate-500 leading-relaxed">
                Fundação de Cultura Elias Mansour — FEM<br />
                Atendimento: (68) 3223-1210
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
