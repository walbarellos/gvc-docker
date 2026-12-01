import type { FastifyInstance } from 'fastify';
import { requireRole } from '../middleware/authorization.js';
import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma.js';
import { createUserSchema, updateUserBodySchema } from '../schemas/index.js';

export async function userRoutes(app: FastifyInstance) {
  app.patch('/:id', { preHandler: [app.authenticate, requireRole('monitor')] }, async (request: any, reply: any) => {
    if (request.user.perfil !== 'administrador') return reply.status(403).send({ error: 'Permissão negada' });
    const { id } = request.params;
    const { ativo } = request.body;
    const user = await prisma.usuario.update({
      where: { id },
      data: { ativo }
    });
    return user;
  });

  // Listar todos (com filtro opcional por espacoId)
  app.get('/', { preHandler: [app.authenticate, requireRole('monitor')] }, async (request: any) => {
    const { espacoId } = request.query;
    const where: any = {};
    if (espacoId) where.espacoId = espacoId;
    // select explícito — NUNCA expor o hash de senha
    return prisma.usuario.findMany({
      where,
      orderBy: { nome: 'asc' },
      select: {
        id: true,
        nome: true,
        email: true,
        perfil: true,
        espacoId: true,
        espacoNome: true,
        ativo: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  });

  // Buscar por email (para validação de unicidade)
  app.get('/email/:email', { preHandler: [app.authenticate, requireRole('monitor')] }, async (request: any, reply: any) => {
    const { email } = request.params;
    const usuario = await prisma.usuario.findUnique({
      where: { email },
      select: { id: true }
    });
    return { exists: !!usuario };
  });

  // Buscar por ID
  app.get('/:id', { preHandler: [app.authenticate, requireRole('monitor')] }, async (request: any) => {
    const { id } = request.params;
    return prisma.usuario.findUnique({
      where: { id },
      select: {
        id: true,
        nome: true,
        email: true,
        perfil: true,
        espacoId: true,
        espacoNome: true,
        ativo: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  });

  // Criar
  app.post('/', { preHandler: [app.authenticate, requireRole('monitor')] }, async (request: any, reply: any) => {
    if (request.user.perfil !== 'administrador') {
      return reply.status(403).send({ error: 'Apenas administrador pode criar usuários' });
    }
    const parsed = createUserSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'Dados inválidos',
        details: parsed.error.issues,
      });
    }
    const body = parsed.data;
    const data: Record<string, unknown> = {
      nome: body.nome,
      email: body.email,
      senha: await bcrypt.hash(body.senha, 10),
      perfil: body.perfil,
      espacoId: body.espacoId ?? null,
      ativo: body.ativo ?? true,
    };
    const created = await prisma.usuario.create({
      data: data as any,
      select: {
        id: true,
        nome: true,
        email: true,
        perfil: true,
        espacoId: true,
        espacoNome: true,
        ativo: true,
        createdAt: true,
      },
    });
    await prisma.auditoria.create({
      data: {
        usuario: request.user.email || 'administrador',
        perfil: request.user.perfil || 'administrador',
        acao: 'criar_usuario',
        detalhes: `criou o usuário ${created.nome} (${created.email}) [${created.perfil}]`,
        entidadeId: created.id,
      },
    }).catch(() => {});
    return created;
  });

  // Atualizar
  app.put('/:id', { preHandler: [app.authenticate, requireRole('monitor')] }, async (request: any, reply: any) => {
    if (request.user.perfil !== 'administrador') {
      return reply.status(403).send({ error: 'Apenas administrador pode atualizar usuários' });
    }
    const { id } = request.params;
    const parsed = updateUserBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Dados inválidos', details: parsed.error.issues });
    }
    const body = parsed.data!;

    const { senha, espaco_id, espaco_nome, ativo, ...rest } = body;

    const updateData: any = {
      nome: rest.nome,
      email: rest.email,
      perfil: rest.perfil,
      espacoNome: espaco_nome || rest.espacoNome || null,
      ativo: ativo !== undefined ? ativo : true
    };
    
    if (senha) {
      updateData.senha = await bcrypt.hash(senha, 10);
    }
    
    const espacoId = espaco_id || rest.espacoId;
    if (espacoId && espacoId !== 'null') {
      updateData.espaco = { connect: { id: espacoId } };
    } else if (espacoId === 'null' || (rest.espacoId === null)) {
      updateData.espaco = { disconnect: true };
    }
    
    try {
      const updated = await prisma.usuario.update({
        where: { id },
        data: updateData,
        select: {
          id: true,
          nome: true,
          email: true,
          perfil: true,
          espacoId: true,
          espacoNome: true,
          ativo: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      await prisma.auditoria.create({
        data: {
          usuario: request.user.email || 'administrador',
          perfil: request.user.perfil || 'administrador',
          acao: 'editar_usuario',
          detalhes: `atualizou os dados de ${updated.nome} (${updated.email})${senha ? ' incluindo senha' : ''}`,
          entidadeId: updated.id,
        },
      }).catch(() => {});

      return updated;
    } catch (error: any) {
      console.error('Erro no update:', error);
      throw error;
    }
  });

  // Deletar
  app.delete('/:id', { preHandler: [app.authenticate, requireRole('monitor')] }, async (request: any, reply: any) => {
    if (request.user.perfil !== 'administrador') {
      return reply.status(403).send({ error: 'Apenas administrador pode excluir usuários' });
    }
    const { id } = request.params;
    await prisma.usuario.delete({ where: { id } });
    return { success: true };
  });
}