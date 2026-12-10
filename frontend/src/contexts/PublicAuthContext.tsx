import React, { createContext, useContext, useEffect, useState } from 'react';
import { api, setPublicToken as setToken, getPublicTokenStored as getTokenStored, removePublicToken as removeToken } from '../lib/api';

export interface PublicUser {
  id: string;
  email: string;
  nome: string;
  telefone?: string;
  tipo: 'cidadao' | 'escola' | 'ong' | 'empresa' | 'pessoa_fisica' | 'universidade';
}

interface PublicAuthContextType {
  user: PublicUser | null;
  loading: boolean;
  googleClientId: string;
  login: (email: string, password: string) => Promise<{ error: { message: string } | null }>;
  register: (nome: string, email: string, password: string) => Promise<{ error: { message: string } | null }>;
  loginWithGoogle: (credential: string) => Promise<{ error: { message: string } | null }>;
  logout: () => Promise<void>;
  publicLoading: boolean;
}

const PublicAuthContext = createContext<PublicAuthContextType | undefined>(undefined);

export function PublicAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [googleClientId, setGoogleClientId] = useState('');

  useEffect(() => {
    api.get<{ googleClientId: string }>('/auth/public-config', false).then(({ data }) => {
      if (data?.googleClientId) setGoogleClientId(data.googleClientId);
    });

    const token = getTokenStored();
    if (token) {
      api.get<{ id: string; nome: string; email: string } | null>('/auth/sessao-publica').then(({ data }) => {
        if (data && data.id) {
          setUser({
            id: data.id,
            email: data.email,
            nome: data.nome,
            tipo: 'cidadao',
          });
        } else {
          removeToken();
        }
        setLoading(false);
      });
    } else {
      setLoading(false);
    }
  }, []);

  const login = async (email: string, password: string) => {
    const { data, error } = await api.post<{ token: string; user: PublicUser }>('/auth/login', { email, senha: password }, false);
    if (data) {
      setToken(data.token);
      setUser({
        ...data.user,
        tipo: data.user.tipo || (data.user as any).perfil || 'cidadao',
      });
      return { error: null };
    }
    return { error: error || { message: 'Não foi possível entrar.' } };
  };

  const register = async (nome: string, email: string, password: string) => {
    const { data, error } = await api.post<{ token: string; user: PublicUser }>('/auth/registro-publico', { nome, email, senha: password }, false);
    if (data) {
      setToken(data.token);
      setUser({
        ...data.user,
        tipo: 'cidadao',
      });
      return { error: null };
    }
    return { error: error || { message: 'Não foi possível criar sua conta.' } };
  };

  const loginWithGoogle = async (credential: string) => {
    const { data, error } = await api.post<{ token: string; user: PublicUser }>('/auth/google', { credential }, false);
    if (data) {
      setToken(data.token);
      setUser({
        ...data.user,
        tipo: 'cidadao',
      });
      return { error: null };
    }
    return { error: error || { message: 'Falha ao autenticar com o Google.' } };
  };

  const logout = async () => {
    removeToken();
    setUser(null);
  };

  return (
    <PublicAuthContext.Provider value={{ user, loading, googleClientId, login, register, loginWithGoogle, logout, publicLoading: loading }}>
      {children}
    </PublicAuthContext.Provider>
  );
}

export function usePublicAuth() {
  const context = useContext(PublicAuthContext);
  if (context === undefined) {
    throw new Error('usePublicAuth must be used within a PublicAuthProvider');
  }
  return context;
}
