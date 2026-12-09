# AGENTS.md — Regras Obrigatorias para Agentes de IA (OpenCode, DeepSeek, Nemotron e Outros)

> **LEITURA OBRIGATORIA ANTES DE QUALQUER ACAO.**
> Se voce e um agente de IA operando no repositorio **GVC (`gvc-docker`)**, siga TODAS as regras abaixo sem excecao.
> Para arquitetura completa, arvore de pastas, modelos Prisma e passo a passo de implementacao, leia tambem: **`docs/ARQUITETURA_E_GUIA_COMPLETO.md`**.

---

## 1. Protocolo Obrigatorio Antes de Editar Qualquer Arquivo

1. **Identifique se a mudanca e no Frontend (`frontend/src/`), Backend (`backend/src/`) ou Schema (`backend/prisma/schema.prisma`).**
2. **Leia o arquivo alvo inteiro antes de editar** — nunca reescreva um arquivo as cegas.
3. **Verifique `git status` e `git diff`** antes de fazer build ou deploy.
4. **Mudancas de banco (Prisma):** sempre crie migration aditiva (`prisma migrate deploy` em producao). **NUNCA** rode `prisma migrate reset` ou `prisma db push --force-reset`.

---

## 2. Mapa Oficial de Arquivos Criticos (Frontend e Backend)

### Frontend (`frontend/src/`)
| Funcionalidade | Arquivo Correto |
| :--- | :--- |
| Definicao de todas as rotas | `frontend/src/App.tsx` |
| Agendamento Publico (`/agendamento`) | `frontend/src/components/pages/AgendamentoPublico.tsx` |
| Confirmacao por E-mail | `frontend/src/components/pages/ConfirmacaoEmail.tsx` |
| Termo de Compromisso | `frontend/src/components/pages/TermoCompromisso.tsx` |
| Login Interno (`/gerenciamento`) | `frontend/src/components/pages/Login.tsx` |
| Painel / Dashboard | `frontend/src/components/pages/Dashboard.tsx` |
| Visitantes | `frontend/src/components/pages/Visitors.tsx` |
| Armarios (Lockers) | `frontend/src/components/pages/Lockers.tsx` |
| Telecentro (Computadores) | `frontend/src/components/pages/Telecentro.tsx` |
| Agendamento Interno | `frontend/src/components/pages/Agendamento.tsx` |
| Relatorios | `frontend/src/components/pages/Reports.tsx` |
| Configuracoes | `frontend/src/components/pages/Settings.tsx` |
| Cliente HTTP / API | `frontend/src/lib/api.ts` e `frontend/src/services/*.ts` |
| SEO / Indexacao | `frontend/index.html` e `frontend/public/robots.txt` |

### Backend (`backend/src/`)
| Funcionalidade | Arquivo Correto |
| :--- | :--- |
| Rotas de Agendamento | `backend/src/routes/agendamento.routes.ts` |
| Rotas Publicas (sem login interno) | `backend/src/routes/public.routes.ts` |
| Autenticacao e JWT | `backend/src/routes/auth.routes.ts` |
| Usuarios e Permissoes | `backend/src/routes/user.routes.ts` e `backend/src/middleware/authorization.ts` |
| Visitantes e Visitas | `backend/src/routes/visitor.routes.ts`, `visit.routes.ts`, `services/visitorService.ts` |
| Espacos Culturais | `backend/src/routes/space.routes.ts` |
| Armarios e Telecentro | `backend/src/routes/locker.routes.ts`, `computador.routes.ts` |
| Assinatura Digital e Auditoria | `backend/src/routes/assinatura.routes.ts`, `auditoria.routes.ts` |
| **E-mails Institucionais (SMTP)** | `backend/src/services/emailService.ts` |
| Schema do Banco (Prisma) | `backend/prisma/schema.prisma` |

---

## 3. Acoes PROIBIDAS (NUNCA FACA)

1. **PROIBIDO rodar `docker compose down -v`** ou apagar volumes do PostgreSQL em producao.
2. **PROIBIDO rodar `prisma migrate reset`** ou comandos destrutivos de banco na VM `105`.
3. **PROIBIDO commitar `.env`**, `SMTP_PASS`, `JWT_SECRET`, `DATABASE_URL` com senhas reais ou qualquer credencial.
4. **PROIBIDO remover ou alterar creditos de autoria**: nao toque em `AUTHORS.md`, `package.json` (`contributors`) nem em cabecalhos `/*! @preserve @license @author ... */`.
5. **PROIBIDO usar emojis** na UI, nos 5 templates de e-mail (`emailService.ts`) ou na documentacao.
6. **PROIBIDO alterar `robots.txt` para indexar `/gerenciamento` ou `/api/`**: apenas `/agendamento` deve ser indexavel pelo Google.
7. **PROIBIDO quebrar os 5 templates institucionais de e-mail** (`Recebido`, `Editado`, `Aprovado`, `Nao Aprovado`, `Cancelado`) ou remover `replyTo: gabinete.fem@ac.gov.br` e versao multipart texto+HTML (prevencao de spam).
8. **PROIBIDO tocar em outras VMs** (`10.24.18.15` Portal FEM ou `10.24.18.25` Biblivre).
9. **PROIBIDO usar `git push --force`** na branch `main`.

---

## 4. Deploy Seguro na VM `105` (`10.24.18.20`)

No diretorio `/home/srvportal/gvc-docker`:

```bash
cd /home/srvportal/gvc-docker
# Rebuild apenas do servico alterado (backend e/ou frontend):
docker compose -f docker-compose.prod.yml up -d --build backend frontend
```

Se houver nova migration Prisma:
```bash
docker compose -f docker-compose.prod.yml exec backend npx prisma migrate deploy
```

---

## 5. Validacao OBRIGATORIA Antes de Dizer "Pronto"

**NENHUM agente pode encerrar a tarefa sem rodar os comandos abaixo e confirmar o resultado:**

```bash
# 1. Confirmar paginas publicas e login respondendo HTTP 200
for rota in /agendamento /gerenciamento /robots.txt; do
  code=$(curl -s -o /dev/null -w "%{http_code}" "http://10.24.18.20${rota}")
  echo "${rota} -> HTTP ${code}"
done

# 2. Confirmar API respondendo
curl -sI http://10.24.18.20/api/public/espacos | head -n 1

# 3. Confirmar todos os containers saudaveis
docker ps --format "table {{.Names}}\t{{.Status}}"
```

Se qualquer servico retornar `500`, `502` ou reiniciar em loop, **PARE IMEDIATAMENTE**, verifique `docker logs <container> --tail 80` e corrija antes de responder ao usuario.

---

## 6. Referencia Completa

Leia **`docs/ARQUITETURA_E_GUIA_COMPLETO.md`** para diagramas completos, dicionario de modelos Prisma, servico de e-mails SMTP, watchdog e procedimentos de backup/rollback.
