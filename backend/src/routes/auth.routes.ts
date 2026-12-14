/**
 * PATCH gvc-docker — problema-01 + problema-20
 * JWT com expiração + remoção de logs sensíveis no login
 *
 * Arquivo alvo: backend/src/routes/auth.routes.ts
 * Substituir o conteúdo do handler POST /login e garantir uso de config.auth.jwtExpiresIn
 *
 * Também requer: import { config } from '../config/unifiedConfig.js';
import { loginSchema } from '../schemas/user.schema.js';
 */

import type { FastifyInstance } from 'fastify';
import { requireRole } from '../middleware/authorization.js';
import bcrypt from 'bcryptjs';
import { createUser } from '../controllers/userController.js';
import { prisma } from '../lib/prisma.js';
import { config } from '../config/unifiedConfig.js';
import { loginSchema } from '../schemas/user.schema.js';

export async function authRoutes(app: FastifyInstance) {
  app.post('/reset-password', { preHandler: [app.authenticate, requireRole('monitor')] }, async (request: any, reply: any) => {
    const userId = request.body?.userId || request.body?.user_id;
    const senha = request.body?.senha;
    if (!userId || !senha) return reply.status(400).send({ error: 'Faltam dados (userId e senha)' });
    
    if (request.user.id !== userId && request.user.perfil !== 'administrador') {
      return reply.status(403).send({ error: 'Permissão negada' });
    }

    const hashed = await bcrypt.hash(senha, 10);
    
    const updated = await prisma.usuario.update({
      where: { id: userId },
      data: { senha: hashed },
      select: { id: true, nome: true, email: true },
    });

    await prisma.auditoria.create({
      data: {
        usuario: request.user.email || 'administrador',
        perfil: request.user.perfil || 'administrador',
        acao: 'editar_usuario',
        detalhes: `redefiniu a senha de ${updated.nome} (${updated.email})`,
        entidadeId: updated.id,
      },
    }).catch(() => {});
    
    return { success: true };
  });

  // Login
  app.post('/login', { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }, async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Email e senha são obrigatórios' });
    }
    const { email, senha } = parsed.data;
    const normalizedEmail = email.trim().toLowerCase();
    const honeytokens = (process.env.HONEYTOKEN_EMAILS || 'admin.backup@fem.ac.gov.br,suporte.ti@fem.ac.gov.br')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (honeytokens.includes(normalizedEmail)) {
      const cookieHdr = String(request.headers.cookie || '');
      const fsidMatch = cookieHdr.match(/(?:^|;\s*)fsid=([a-zA-Z0-9_-]{8,64})/);
      request.log.warn(
        {
          honeytoken: true,
          email: normalizedEmail,
          remoteAddress: request.ip,
          ua: String(request.headers['user-agent'] || '').slice(0, 240),
          lang: String(request.headers['accept-language'] || '').slice(0, 100),
          xff: String(request.headers['x-forwarded-for'] || '').slice(0, 120),
          via: String(request.headers['via'] || '').slice(0, 120),
          fwd: String(request.headers['forwarded'] || '').slice(0, 160),
          referer: String(request.headers['referer'] || '').slice(0, 200),
          sid: fsidMatch ? fsidMatch[1] : '',
        },
        'HONEYTOKEN_LOGIN_ATTEMPT'
      );
      return reply.status(401).send({ error: 'Credenciais inválidas' });
    }

    const usuario = await prisma.usuario.findUnique({
      where: { email },
      select: {
        id: true,
        nome: true,
        email: true,
        senha: true,
        perfil: true,
        espacoId: true,
        espacoNome: true,
        ativo: true,
      },
    });

    // Resposta uniforme para não permitir enumeração de usuários
    if (!usuario || !usuario.ativo) {
      return reply.status(401).send({ error: 'Credenciais inválidas' });
    }

    try {
      const valid = await bcrypt.compare(senha, usuario.senha || '');
      if (!valid) {
        return reply.status(401).send({ error: 'Credenciais inválidas' });
      }
    } catch {
      return reply.status(500).send({ error: 'Erro interno' });
    }

    // PATCH CRÍTICO: passa expiresIn — antes o token não expirava
    const token = app.jwt.sign(
      {
        id: usuario.id,
        email: usuario.email,
        perfil: usuario.perfil,
        espacoId: usuario.espacoId,
      },
      { expiresIn: config.auth.jwtExpiresIn || '8h' }
    );

    return {
      token,
      user: {
        id: usuario.id,
        nome: usuario.nome,
        email: usuario.email,
        perfil: usuario.perfil,
        espacoId: usuario.espacoId,
        espacoNome: usuario.espacoNome,
      },
    };
  });

  // Sessão atual
  app.get('/sessao', { preHandler: [app.authenticate, requireRole('monitor')] }, async (request: any, reply) => {
    const usuario = await prisma.usuario.findUnique({
      where: { id: request.user.id },
      select: {
        id: true,
        nome: true,
        email: true,
        perfil: true,
        espacoId: true,
        espacoNome: true,
        ativo: true,
      },
    });

    if (!usuario || !usuario.ativo) {
      return reply.status(404).send({ error: 'Usuário não encontrado' });
    }

    return {
      id: usuario.id,
      nome: usuario.nome,
      email: usuario.email,
      perfil: usuario.perfil,
      espacoId: usuario.espacoId,
      espacoNome: usuario.espacoNome,
    };
  });

  // Configuração pública de autenticação (Google Client ID se configurado no .env)
  app.get('/public-config', async () => {
    return {
      googleClientId: process.env.GOOGLE_CLIENT_ID || '',
    };
  });

  // Sessão pública (cidadão ou servidor autenticado no portal de agendamento)
  // Retorna 200 com null se ausente/expirado para evitar ruído 401 no F12
  app.get('/sessao-publica', async (request: any, reply) => {
    try {
      await request.jwtVerify();
    } catch {
      return reply.status(200).send(null);
    }
    const usuario = await prisma.usuario.findUnique({
      where: { id: request.user.id },
      select: { id: true, nome: true, email: true, perfil: true, ativo: true },
    });
    if (!usuario || !usuario.ativo) {
      return reply.status(200).send(null);
    }
    return usuario;
  });

  // Cadastro rápido de cidadão para agendamento de espaços
  app.post('/registro-publico', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (request: any, reply) => {
    const { nome, email, senha } = request.body || {};
    const cleanNome = String(nome || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanSenha = String(senha || '');

    if (cleanNome.length < 3 || !cleanEmail.includes('@') || cleanSenha.length < 6) {
      return reply.status(400).send({ error: 'Informe nome completo, e-mail válido e senha com pelo menos 6 caracteres.' });
    }

    const exists = await prisma.usuario.findUnique({ where: { email: cleanEmail } });
    if (exists) {
      return reply.status(409).send({ error: 'Já existe uma conta cadastrada com este e-mail. Use a aba Entrar.' });
    }

    const hashed = await bcrypt.hash(cleanSenha, 10);
    const usuario = await prisma.usuario.create({
      data: {
        nome: cleanNome,
        email: cleanEmail,
        senha: hashed,
        perfil: 'cidadao',
        ativo: true,
      },
      select: { id: true, nome: true, email: true, perfil: true },
    });

    const token = app.jwt.sign(
      { id: usuario.id, email: usuario.email, perfil: usuario.perfil, espacoId: null },
      { expiresIn: config.auth.jwtExpiresIn || '8h' }
    );

    return { token, user: usuario };
  });

  // Login / Cadastro com Google (OAuth2 ID Token via Google Identity Services)
  app.post('/google', { config: { rateLimit: { max: 15, timeWindow: '1 minute' } } }, async (request: any, reply) => {
    const clientId = process.env.GOOGLE_CLIENT_ID || '';
    if (!clientId) {
      return reply.status(503).send({ error: 'Login com Google ainda não está habilitado neste ambiente.' });
    }

    const { credential } = request.body || {};
    if (!credential || typeof credential !== 'string') {
      return reply.status(400).send({ error: 'Token do Google ausente.' });
    }

    const verifyRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
    if (!verifyRes.ok) {
      return reply.status(401).send({ error: 'Token do Google inválido ou expirado.' });
    }
    const payload: any = await verifyRes.json();

    if (payload.aud !== clientId || payload.email_verified !== 'true' || !payload.email) {
      return reply.status(401).send({ error: 'Conta Google não verificada ou inválida para este sistema.' });
    }

    const cleanEmail = String(payload.email).toLowerCase();
    const cleanNome = String(payload.name || cleanEmail.split('@')[0]).trim();

    let usuario = await prisma.usuario.findUnique({
      where: { email: cleanEmail },
      select: { id: true, nome: true, email: true, perfil: true, ativo: true },
    });

    if (!usuario) {
      usuario = await prisma.usuario.create({
        data: {
          nome: cleanNome,
          email: cleanEmail,
          perfil: 'cidadao',
          ativo: true,
        },
        select: { id: true, nome: true, email: true, perfil: true, ativo: true },
      });
    } else if (!usuario.ativo) {
      return reply.status(403).send({ error: 'Conta desativada.' });
    }

    const token = app.jwt.sign(
      { id: usuario.id, email: usuario.email, perfil: usuario.perfil, espacoId: null },
      { expiresIn: config.auth.jwtExpiresIn || '8h' }
    );

    return {
      token,
      user: { id: usuario.id, nome: usuario.nome, email: usuario.email, perfil: usuario.perfil },
    };
  });

  // Criar usuário — restringir a administrador (ver patch de authz)
  app.post('/create-user', { preHandler: [app.authenticate], config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, createUser);
}
