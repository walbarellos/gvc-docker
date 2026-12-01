import { snakeToCamel, camelToSnake } from '../utils/caseConverter';

const API_URL = import.meta.env.VITE_API_URL || (typeof window !== 'undefined' ? `${window.location.origin}/api` : 'http://localhost:3001/api');

function getToken(): string | null {
    // Prioritize admin token, fallback to public token
    return localStorage.getItem('gvc_token') || localStorage.getItem('gvc_public_token');
}

function headers(includeAuth = true): Record<string, string> {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (includeAuth) {
        const token = getToken();
        if (token) h['Authorization'] = `Bearer ${token}`;
    }
    return h;
}

async function handleResponse<T>(response: Response): Promise<{ data: T | null; error: { message: string } | null }> {
    if (response.status === 401) {
        const path = typeof window !== 'undefined' ? window.location.pathname : '';
        const isPublicOrLogin = path.startsWith('/agendamento') || path.includes('/login') || path.includes('/gerenciamento');
        if (!isPublicOrLogin) {
            removeToken();
            if (typeof window !== 'undefined') {
                window.location.href = '/gerenciamento';
            }
        }
        const err = await response.json().catch(() => ({ error: 'Credenciais inválidas ou sessão expirada.' }));
        return { data: null, error: { message: err.error || err.message || 'Credenciais inválidas ou sessão expirada.' } };
    }

    if (!response.ok) {
        const err = await response.json().catch(() => ({ error: 'Request failed' }));
        return { data: null, error: { message: err.error || err.message || 'Request failed' } };
    }
    const data = await response.json();
    // Converter resposta de snake_case para camelCase
    const convertedData = snakeToCamel(data);
    return { data: convertedData as T, error: null };
}

export const api = {
    get: async <T>(endpoint: string, includeAuth = true): Promise<{ data: T | null; error: { message: string } | null }> => {
        const res = await fetch(`${API_URL}${endpoint}`, { headers: headers(includeAuth) });
        return handleResponse<T>(res);
    },

    post: async <T>(endpoint: string, data?: any, includeAuth = true): Promise<{ data: T | null; error: { message: string } | null }> => {
        const res = await fetch(`${API_URL}${endpoint}`, {
            method: 'POST',
            headers: headers(includeAuth),
            body: data ? JSON.stringify(camelToSnake(data)) : '{}',
        });
        return handleResponse<T>(res);
    },

    put: async <T>(endpoint: string, data?: any, includeAuth = true): Promise<{ data: T | null; error: { message: string } | null }> => {
        const res = await fetch(`${API_URL}${endpoint}`, {
            method: 'PUT',
            headers: headers(includeAuth),
            body: data ? JSON.stringify(camelToSnake(data)) : undefined,
        });
        return handleResponse<T>(res);
    },

    patch: async <T>(endpoint: string, data?: any, includeAuth = true): Promise<{ data: T | null; error: { message: string } | null }> => {
        const res = await fetch(`${API_URL}${endpoint}`, {
            method: 'PATCH',
            headers: headers(includeAuth),
            body: data ? JSON.stringify(camelToSnake(data)) : undefined,
        });
        return handleResponse<T>(res);
    },

    delete: async <T>(endpoint: string, includeAuth = true): Promise<{ data: T | null; error: { message: string } | null }> => {
        const h: Record<string, string> = {};
        if (includeAuth) {
            const token = getToken();
            if (token) h['Authorization'] = `Bearer ${token}`;
        }
        const res = await fetch(`${API_URL}${endpoint}`, {
            method: 'DELETE',
            headers: h,
        });
        return handleResponse<T>(res);
    },
};

export function setToken(token: string) {
    localStorage.setItem('gvc_token', token);
}

export function setPublicToken(token: string) {
    localStorage.setItem('gvc_public_token', token);
}

export function removeToken() {
    localStorage.removeItem('gvc_token');
}

export function removePublicToken() {
    localStorage.removeItem('gvc_public_token');
}

export function getTokenStored(): string | null {
    return localStorage.getItem('gvc_token');
}

export function getPublicTokenStored(): string | null {
    return localStorage.getItem('gvc_public_token');
}