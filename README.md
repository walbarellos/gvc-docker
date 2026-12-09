# GVC — Sistema de Gestao de Visitantes e Agendamento de Espacos Culturais (FEM)

> **ATENCAO CRITICA — LEIA ANTES DE EDITAR QUALQUER ARQUIVO (HUMANOS E AGENTES DE IA)**
>
> Este repositorio contem o sistema oficial em producao de **Gestao de Visitantes, Telecentro, Armarios e Agendamento de Espacos Culturais** da **Fundacao de Cultura Elias Mansour (FEM — Governo do Estado do Acre)**.
> Qualquer agente de IA (OpenCode, DeepSeek, Nemotron, Qwen, Codex ou qualquer outro modelo) **DEVE OBRIGATORIAMENTE** ler os documentos abaixo antes de propor ou aplicar qualquer alteracao:
>
> 1. **[AGENTS.md](./AGENTS.md)** — Regras rigidas, tabela exata de rotas e endpoints, acoes proibidas e comandos obrigatorios de validacao.
> 2. **[docs/ARQUITETURA_E_GUIA_COMPLETO.md](./docs/ARQUITETURA_E_GUIA_COMPLETO.md)** — Diagramas (Mermaid e ASCII), arvore completa de pastas, modelos Prisma, sistema de e-mails institucionais SMTP, regras de seguranca/LGPD e deploy seguro.
> 3. **[AUTHORS.md](./AUTHORS.md)** — Creditos oficiais de autoria (proibido remover ou alterar).

---

## Regras de Ouro (Resumo de Emergencia)

1. **NUNCA execute `docker compose down -v`** ou `prisma migrate reset` na VM `105`. Isso apaga o banco PostgreSQL de producao (visitantes, agendamentos, auditoria e termos assinados).
2. **NUNCA faca commit de `.env`, senhas de App do Gmail (`SMTP_PASS`) ou segredos JWT.**
3. **NUNCA quebre a rota publica `/agendamento`** (usada por cidadaos e linkada diretamente no Portal FEM) nem exponha rotas administrativas (`/gerenciamento`, `/dashboard`, `/api/users`, `/api/auditoria`) sem autenticacao/autorizacao.
4. **NUNCA remova creditos de autoria**, `AUTHORS.md`, `package.json` (`contributors`) ou blocos `/*! @preserve @license @author ... */`.
5. **NUNCA adicione emojis** na interface, nos 5 templates institucionais de e-mail (`backend/src/services/emailService.ts`) ou na documentacao.
6. **NUNCA altere outras VMs** a partir deste repositorio. Este projeto pertence exclusivamente a **VM `105` (`10.24.18.20`)**.
7. **NUNCA considere uma alteracao concluida sem validar no servidor** com `curl` confirmando HTTP `200` em `/agendamento`, `/gerenciamento` e `/api/health` (ou endpoint de saude).
8. **Repositorio oficial unico:** GitHub (`walbarellos/gvc-docker`).

---

## Mapa Rapido de Rotas (Frontend React)

| URL | Acesso | Componente Real |
| :--- | :--- | :--- |
| `/agendamento` | Publico (Cidadao) | `frontend/src/components/pages/AgendamentoPublico.tsx` |
| `/agendamento/confirmar/:token` | Publico | `frontend/src/components/pages/ConfirmacaoEmail.tsx` |
| `/agendamento/termo` | Publico | `frontend/src/components/pages/TermoCompromisso.tsx` |
| `/gerenciamento` | Login Interno | `frontend/src/components/pages/Login.tsx` |
| `/dashboard` | Protegido (`monitor`+) | `frontend/src/components/pages/Dashboard.tsx` |
| `/visitantes` | Protegido (`monitor`+) | `frontend/src/components/pages/Visitors.tsx` |
| `/armarios` | Protegido (`monitor`+) | `frontend/src/components/pages/Lockers.tsx` |
| `/telecentro` | Protegido (`monitor`+) | `frontend/src/components/pages/Telecentro.tsx` |
| `/agendamento-interno` | Protegido (`monitor`+) | `frontend/src/components/pages/Agendamento.tsx` |
| `/relatorios` | Protegido | `frontend/src/components/pages/Reports.tsx` |
| `/configuracoes` | Protegido (`admin`) | `frontend/src/components/pages/Settings.tsx` |

---

## Stack Tecnologica e Infraestrutura

| Componente | Tecnologia / Localizacao |
| :--- | :--- |
| **Frontend** | React + Vite + TypeScript + Tailwind CSS (`frontend/`) |
| **Backend API** | Node.js + Express + TypeScript + Prisma ORM (`backend/`) |
| **Banco de Dados** | PostgreSQL (`database/` / volume Docker persistente) |
| **E-mail Transacional** | Nodemailer via Gmail SMTP (`naoresponda.fem@gmail.com`, `smtp.gmail.com:587`) |
| **Proxy Reverso** | Nginx (`nginx/prod.conf`) |
| **VM de Producao** | VM `105` (`10.24.18.20`) — diretorio `/home/srvportal/gvc-docker` |
| **Outros Servicos FEM** | VM `101` (`10.24.18.15`) = Portal FEM; VM `100` (`10.24.18.25`) = Biblivre |

---

## Documentacao Completa

- **[AGENTS.md](./AGENTS.md)** — Regras obrigatorias para agentes de IA (OpenCode, DeepSeek, Nemotron, etc.).
- **[docs/ARQUITETURA_E_GUIA_COMPLETO.md](./docs/ARQUITETURA_E_GUIA_COMPLETO.md)** — Arquitetura completa, arvore de pastas, dicionario Prisma, rotas da API, e-mails institucionais, seguranca, watchdog e deploy.
- **[AUTHORS.md](./AUTHORS.md)** — Registro oficial de autoria.
