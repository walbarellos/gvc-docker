import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  AlertCircle,
  ShieldCheck,
  Landmark,
  HelpCircle,
} from 'lucide-react';
import { api, setToken } from '../../lib/api';

const FOTOS = {
  foto1: '/images/123456.jpg',
  foto2: '/images/123.jpg',
  foto3: '/images/1234.jpg',
  foto4: '/images/agents.home-entities.18mpqo8.jpg',
  foto5: '/images/home-header2.home-header.1tbiu2x.jpg',
};

export default function Login() {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const { data, error: authErr } = await api.post<{ token: string; user: any }>(
        '/auth/login',
        { email, senha },
        false
      );

      if (authErr) {
        setError('E-mail ou senha incorretos.');
      } else if (data?.token) {
        setToken(data.token);
        window.location.href = '/dashboard';
      }
    } catch (err: unknown) {
      console.error('Login error:', err);
      setError('Erro ao autenticar. Verifique sua conexão.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex overflow-hidden bg-slate-50">
      {/* Painel Esquerdo — Mosaico Fotográfico dos Espaços da FEM */}
      <div className="hidden lg:flex w-7/12 bg-slate-100 relative overflow-hidden">
        <div className="relative z-10 h-full w-full p-3">
          <div className="grid grid-cols-5 grid-rows-2 gap-2.5 h-full">
            <motion.div
              className="col-span-3 row-span-2 relative overflow-hidden rounded-2xl"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            >
              <motion.img
                src={FOTOS.foto1}
                alt="Espaço cultural do Acre"
                className="w-full h-full object-cover"
                whileHover={{ scale: 1.03 }}
                transition={{ duration: 0.4 }}
              />
            </motion.div>

            <motion.div
              className="col-span-1 row-span-1 relative overflow-hidden rounded-xl"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.08 }}
            >
              <img src={FOTOS.foto4} alt="Detalhe cultural" className="w-full h-full object-cover hover:scale-105 transition-transform duration-300" />
            </motion.div>

            <motion.div
              className="col-span-1 row-span-1 relative overflow-hidden rounded-xl"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.12 }}
            >
              <img src={FOTOS.foto2} alt="Espaço cultural" className="w-full h-full object-cover hover:scale-105 transition-transform duration-300" />
            </motion.div>

            <motion.div
              className="col-span-1 row-span-1 relative overflow-hidden rounded-xl"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.16 }}
            >
              <img src={FOTOS.foto3} alt="Programação cultural" className="w-full h-full object-cover hover:scale-105 transition-transform duration-300" />
            </motion.div>

            <motion.div
              className="col-span-1 row-span-1 relative overflow-hidden rounded-xl"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.2 }}
            >
              <img src={FOTOS.foto5} alt="Patrimônio cultural" className="w-full h-full object-cover hover:scale-105 transition-transform duration-300" />
            </motion.div>
          </div>
        </div>
      </div>

      {/* Painel Direito — Acesso Restrito Interno */}
      <div className="w-full lg:w-5/12 bg-white flex flex-col items-center justify-center relative z-20 shadow-[-12px_0_40px_rgba(0,69,13,0.08)] py-10">
        <div className="w-full max-w-[400px] px-6 sm:px-10">
          <div className="flex flex-col items-center gap-3.5 mb-8">
            <div className="w-16 h-16 bg-gradient-to-br from-[#00450d] to-[#0b6623] rounded-2xl flex items-center justify-center shadow-lg text-white">
              <Landmark size={30} />
            </div>

            <div className="text-center">
              <h1 className="font-display text-3xl font-black text-[#00450d] tracking-tight">
                GVC
              </h1>
              <p className="text-[11px] text-slate-500 uppercase tracking-[0.22em] font-semibold mt-0.5">
                Gerenciamento Cultural — FEM
              </p>
            </div>

            <div className="inline-flex items-center gap-1.5 px-3.5 py-1 bg-emerald-50 border border-emerald-200/80 rounded-full">
              <ShieldCheck size={13} className="text-[#00450d]" />
              <span className="text-[11px] font-semibold text-[#00450d] tracking-wide">
                Acesso Restrito — Rede Interna FEM
              </span>
            </div>
          </div>

          <div className="mb-6">
            <h2 className="font-display text-2xl font-bold text-slate-900">
              Painel Administrativo
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Entre com sua conta institucional para gerenciar espaços, visitantes e agendamentos.
            </p>
          </div>

          <form onSubmit={handleEmailLogin} className="space-y-4">
            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center gap-2"
                >
                  <AlertCircle size={16} className="shrink-0" />
                  <span>{error}</span>
                </motion.div>
              )}
            </AnimatePresence>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="email">
                E-mail Institucional
              </label>
              <div className="relative group">
                <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#00450d]" />
                <input
                  id="email"
                  type="email"
                  placeholder="usuario@fem.ac.gov.br"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#00450d] focus:ring-2 focus:ring-[#00450d]/20 transition-all text-sm"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="password">
                Senha
              </label>
              <div className="relative group">
                <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#00450d]" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Digite sua senha"
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#00450d] focus:ring-2 focus:ring-[#00450d]/20 transition-all text-sm"
                  required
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

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 flex items-center justify-center gap-2 bg-[#00450d] hover:bg-[#0b5a1a] text-white py-3 px-4 rounded-xl text-sm font-semibold shadow-sm transition-colors disabled:opacity-50"
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Autenticando...
                </>
              ) : (
                <>
                  <LogIn size={16} />
                  Acessar Sistema
                </>
              )}
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-slate-100 text-center">
            <button
              type="button"
              onClick={() => setShowHelp(!showHelp)}
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-[#00450d] transition-colors"
            >
              <HelpCircle size={14} />
              Problemas com o acesso?
            </button>

            <AnimatePresence>
              {showHelp && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-2 text-xs text-slate-500 leading-relaxed"
                >
                  Solicite apoio à equipe de TI da FEM<br />
                  Telefone: (68) 3223-1210
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}
