/*!
 * @license Institutional — Fundação de Cultura Elias Mansour (FEM), Governo do Estado do Acre
 * @author Yuri Barbosa (@yuribarbosaac)
 * @author Willian Albarello (@walbarellos <willianalbarellos@gmail.com>)
 * @preserve Legal/institutional authorship attribution. Do not remove.
 */
import { Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AnimatePresence } from 'motion/react';
import { useState, useEffect, lazy } from 'react';
import { useAuth } from './contexts/AuthContext';
import { PublicAuthProvider } from './contexts/PublicAuthContext';
import { useAutoCheckout } from './hooks/useAutoCheckout';

import Sidebar from './components/layout/Sidebar';
import Header from './components/layout/Header';

import Dashboard from './components/pages/Dashboard';
import Visitors from './components/pages/Visitors';
import Lockers from './components/pages/Lockers';
import Telecentro from './components/pages/Telecentro';
import Agendamento from './components/pages/Agendamento';
import AgendamentoPublico from './components/pages/AgendamentoPublico';
import Login from './components/pages/Login';
import TermoCompromisso from './components/pages/TermoCompromisso';

import CheckInModal from './components/modals/CheckInModal';
import ErrorBoundary from './components/ErrorBoundary';
import ProtectedRoute from './components/ProtectedRoute';

const Reports = lazy(() => import('./components/pages/Reports'));
const SettingsPage = lazy(() => import('./components/pages/Settings'));

import ConfirmacaoEmail from './components/pages/ConfirmacaoEmail';

function PublicRoutes() {
  return (
    <Routes>
      <Route path="/gerenciamento" element={<Login />} />
      <Route path="/login" element={<Navigate to="/gerenciamento" replace />} />
      <Route path="/agendamento" element={<AgendamentoPublico />} />
      <Route path="/agendamento/confirmar/:token" element={<ConfirmacaoEmail />} />
      <Route path="/agendamento/termo" element={<TermoCompromisso />} />
      <Route path="/" element={<Navigate to="/gerenciamento" replace />} />
      <Route path="*" element={<Navigate to="/gerenciamento" replace />} />
    </Routes>
  );
}

function InternalRoutes({ onNewCheckIn }: { onNewCheckIn: () => void }) {
  const { userData } = useAuth();
  
  useAutoCheckout();

  useEffect(() => {
    if (userData) {
      if (userData.espacoId === 'todos' || !userData.espacoId) {
        document.title = 'GVC - Gestão Cultural';
      } else if (userData.espacoNome) {
        document.title = `GVC - ${userData.espacoNome}`;
      } else {
        document.title = 'GVC';
      }
    } else {
      document.title = 'GVC';
    }
  }, [userData]);

  const RouteSuspense = ({ children }: { children: React.ReactNode }) => (
    <Suspense fallback={
      <div className="min-h-[calc(100vh-64px)] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
          <p className="text-slate-400 font-bold text-xs uppercase tracking-widest animate-pulse">Carregando...</p>
        </div>
      </div>
    }>
      {children}
    </Suspense>
  );

  return (
    <div className="min-h-screen bg-surface font-sans selection:bg-primary/10 selection:text-primary">
      <Sidebar onNewCheckIn={onNewCheckIn} />
      <div className="pl-72">
        <Header />
        <main className="pt-16 min-h-[calc(100vh-64px)] relative">
          <AnimatePresence mode="wait">
            <Routes>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<ProtectedRoute requiredRole="monitor"><Dashboard /></ProtectedRoute>} />
              <Route path="/visitantes" element={<ProtectedRoute requiredRole="monitor"><Visitors /></ProtectedRoute>} />
              <Route path="/armarios" element={<ProtectedRoute requiredRole="monitor"><Lockers /></ProtectedRoute>} />
              <Route path="/telecentro" element={<ProtectedRoute requiredRole="monitor"><Telecentro /></ProtectedRoute>} />
              <Route path="/agendamento-interno" element={<ProtectedRoute requiredRole="monitor"><Agendamento /></ProtectedRoute>} />
              <Route path="/relatorios" element={
                <ProtectedRoute requiredRole="coordenador">
                  <RouteSuspense><Reports /></RouteSuspense>
                </ProtectedRoute>
              } />
              <Route path="/configuracoes" element={
                <ProtectedRoute requiredRole="administrador">
                  <RouteSuspense><SettingsPage /></RouteSuspense>
                </ProtectedRoute>
              } />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  const [isCheckInOpen, setIsCheckInOpen] = useState(false);
  const { user, loading, isAdmin } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
          <p className="text-slate-400 font-bold text-xs uppercase tracking-widest animate-pulse">Iniciando GVC...</p>
        </div>
      </div>
    );
  }

  const isLoggedIn = !!user;
  const isPublicBookingPath = typeof window !== 'undefined' && window.location.pathname.startsWith('/agendamento');

  return (
    <ErrorBoundary>
      <Router>
        <AnimatePresence mode="wait">
          {isLoggedIn && !isPublicBookingPath ? (
            <>
              <InternalRoutes onNewCheckIn={() => setIsCheckInOpen(true)} />
              <CheckInModal isOpen={isCheckInOpen} onClose={() => setIsCheckInOpen(false)} />
            </>
          ) : (
            <PublicAuthProvider><PublicRoutes /></PublicAuthProvider>
          )}
        </AnimatePresence>
      </Router>
    </ErrorBoundary>
  );
}
