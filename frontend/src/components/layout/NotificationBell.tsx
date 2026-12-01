import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { auditService } from '../../services/auditService';
import { useAuth } from '../../contexts/AuthContext';

export default function NotificationBell() {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { userData } = useAuth();

  const isAdmin = userData?.perfil === 'administrador';

  const fetchNotifications = useCallback(async () => {
    if (!isAdmin) return;
    const { data } = await auditService.getRecent(10);
    if (data) {
      setNotifications(data);
      const lastRead = parseInt(localStorage.getItem('gvc_last_read_audit') || '0', 10);
      const unread = data.filter((n: any) => {
        const raw = n.createdAt || n.created_at || 0;
        return new Date(raw).getTime() > lastRead;
      }).length;
      setUnreadCount(unread);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
  }, [isAdmin, fetchNotifications]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleOpen = () => {
    const opening = !isOpen;
    setIsOpen(opening);
    if (opening) {
      fetchNotifications();
      setUnreadCount(0);
      localStorage.setItem('gvc_last_read_audit', Date.now().toString());
    }
  };

  if (!isAdmin) return null;

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={handleOpen}
        type="button"
        aria-label="Notificações"
        className="text-slate-400 hover:text-primary transition-colors p-2 hover:bg-slate-50 rounded-full relative"
      >
        <Bell size={20} />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="absolute top-full right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden z-50 origin-top-right text-left"
          >
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h3 className="font-bold text-slate-900 text-sm">Notificações e Logs</h3>
              <button
                type="button"
                onClick={fetchNotifications}
                title="Atualizar logs"
                className="text-slate-400 hover:text-primary p-1 rounded-lg transition-colors"
              >
                <RefreshCw size={14} />
              </button>
            </div>
            <div className="max-h-96 overflow-y-auto">
              {notifications.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {notifications.map((notif) => {
                    const rawDate = notif.createdAt || notif.created_at;
                    let dateStr = '';
                    if (rawDate) {
                      const date = new Date(rawDate);
                      const diff = Math.floor((Date.now() - date.getTime()) / 60000);
                      if (diff < 1) dateStr = 'Agora mesmo';
                      else if (diff < 60) dateStr = `há ${diff} min`;
                      else if (diff < 1440) dateStr = `há ${Math.floor(diff / 60)} h`;
                      else dateStr = date.toLocaleString('pt-BR');
                    }

                    const isSystemAlert = [
                      'criar_espaco', 'editar_espaco', 'excluir_espaco',
                      'criar_usuario', 'editar_usuario', 'excluir_usuario',
                      'criou_usuario', 'editou_usuario', 'excluiu_usuario',
                      'exportar_backup', 'novo_agendamento',
                    ].includes(notif.acao);

                    return (
                      <div key={notif.id} className="p-3.5 hover:bg-slate-50 transition-colors">
                        <div className="flex items-start gap-3">
                          <div className={`w-2 h-2 mt-1.5 rounded-full shrink-0 ${isSystemAlert ? 'bg-amber-500' : 'bg-emerald-600'}`} />
                          <div className="min-w-0">
                            <p className="text-xs text-slate-800 leading-snug">
                              <span className="font-bold text-slate-900">{notif.usuario}</span> {notif.detalhes}
                            </p>
                            <p className="text-[11px] text-slate-400 mt-1">{dateStr}</p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-8 text-center">
                  <Bell className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm text-slate-500">Nenhuma notificação registrada</p>
                </div>
              )}
            </div>
            <div className="p-3 border-t border-slate-100 bg-slate-50/70">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  navigate('/configuracoes');
                }}
                className="text-xs font-bold text-primary w-full text-center hover:underline transition-colors"
              >
                Abrir Configurações e Auditoria
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
