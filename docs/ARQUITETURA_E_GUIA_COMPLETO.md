# Arquitetura e Guia Completo de Desenvolvimento — GVC (FEM)

> **Documento de Referencia Oficial — Sistema GVC (Gestao de Visitantes e Agendamento de Espacos Culturais)**
> Fundacao de Cultura Elias Mansour (FEM) — Governo do Estado do Acre.
> Leitura obrigatoria em conjunto com [README.md](../README.md) e [AGENTS.md](../AGENTS.md).

---

## 1. Visao Geral da Infraestrutura (Proxmox + Isolamento de VMs)

| VM | IP Interno | Servico | Diretorio na VM | Repositorio GitHub Oficial |
| :--- | :--- | :--- | :--- | :--- |
| **VM 105** | `10.24.18.20` | **GVC** (Este projeto — Agendamento, Visitantes, Telecentro, Armarios) | `/home/srvportal/gvc-docker` | `walbarellos/gvc-docker` |
| **VM 101** | `10.24.18.15` | **Portal FEM** (Astro + Directus + TTS) | `/home/srvportal/portalfem` | `walbarellos/portalfem` |
| **VM 100** | `10.24.18.25` | **Biblivre** (Biblioteca) | Isolado | Isolado |

### 1.1 Diagrama de Arquitetura (Mermaid)

```mermaid
flowchart LR
    CID["Cidadao (/agendamento)"] -->|HTTP 80| NGX["Nginx Reverse Proxy (prod.conf)"]
    SRV["Servidor FEM (/gerenciamento)"] -->|HTTP 80| NGX

    NGX -->|"Arquivos estaticos SPA"| FE["Frontend React + Vite"]
    NGX -->|"/api/*"| BE["Backend Node.js + Express + Prisma"]

    BE --> PG["PostgreSQL (Volume Persistente)"]
    BE -->|"STARTTLS :587 (naoresponda.fem@gmail.com)"| SMTP["Gmail SMTP (5 Templates Institucionais)"]

    WD["watchdog-gvc.sh (Cron VM 105)"] -.->|"Monitora containers (ignora running:starting)"| NGX
    WD -.-> BE
    WD -.-> PG
```

### 1.2 Fluxo em ASCII (Para Modelos de Texto Puro)

```text
[Cidadao / Servidor FEM]
        |
        v
[Nginx :80]  (nginx/prod.conf)
  |-- /agendamento, /agendamento/termo       --> [Frontend React SPA] (Publico, indexavel)
  |-- /gerenciamento, /dashboard, /visitantes --> [Frontend React SPA] (Restrito por JWT/Role)
  |-- /api/public/*                          --> [Backend Express] (Sem login interno)
  |-- /api/*                                 --> [Backend Express] (Protegido por auth + authorization.ts)
        |
        +---> [PostgreSQL] (via Prisma ORM — 14 modelos)
        +---> [smtp.gmail.com:587] (via backend/src/services/emailService.ts)
```

---

## 2. Arvore Completa de Arquivos do Projeto

```text
gvc-docker/
├── README.md                              # Entrada critica com regras de ouro
├── AGENTS.md                              # Regras obrigatorias para OpenCode / IAs
├── AUTHORS.md                             # Registro oficial de autoria (NAO ALTERAR)
├── docker-compose.yml                     # Compose desenvolvimento
├── docker-compose.prod.yml                # Compose producao (VM 105)
├── .env.example                           # Modelo de variaveis (NUNCA commitar .env real)
├── nginx/
│   └── prod.conf                          # Proxy reverso producao
├── scripts/
│   └── deploy-remoto.sh                   # Auxiliar de deploy
├── docs/
│   └── ARQUITETURA_E_GUIA_COMPLETO.md     # Este documento
├── backend/
│   ├── Dockerfile
│   ├── package.json                       # Dependencias + campo contributors
│   ├── prisma/
│   │   ├── schema.prisma                  # Fonte unica de verdade do banco PostgreSQL
│   │   └── migrations/                    # Historico de migrations aditivas
│   ├── scripts/                           # Utilitarios administrativos (create-admin, seed-computers)
│   └── src/
│       ├── config/unifiedConfig.ts        # Configuracao centralizada de env
│       ├── controllers/                   # BaseController, userController, VisitorController
│       ├── domain/                        # Entidades e interfaces de repositorio
│       ├── repositories/                  # VisitorRepository
│       ├── lib/                           # prisma.ts, dateUtils.ts, enumMapper.ts, fieldMapper.ts, queryParser.ts
│       ├── middleware/
│       │   ├── authorization.ts           # Controle de acesso por perfil (PerfilUsuario)
│       │   └── validationMiddleware.ts    # Validacao de payloads de entrada
│       ├── services/
│       │   ├── emailService.ts            # 5 templates HTML+texto institucionais FEM via SMTP
│       │   └── visitorService.ts          # Regras de negocio de visitantes e visitas
│       └── routes/
│           ├── agendamento.routes.ts      # CRUD e fluxo de aprovacao/edicao/recusa/cancelamento
│           ├── public.routes.ts           # Endpoints publicos do formulario /agendamento
│           ├── auth.routes.ts             # Login, refresh e sessao JWT
│           ├── user.routes.ts             # Gestao de usuarios internos
│           ├── space.routes.ts            # Espacos culturais agendaveis
│           ├── visitor.routes.ts          # Cadastro e busca de visitantes
│           ├── visit.routes.ts            # Check-in / check-out de visitas
│           ├── locker.routes.ts           # Controle de armarios
│           ├── computador.routes.ts       # Controle de computadores do Telecentro
│           ├── assinatura.routes.ts       # Assinatura digital de termos
│           ├── auditoria.routes.ts        # Logs de auditoria e rastreabilidade
│           ├── configuracao.routes.ts     # Configuracoes do sistema
│           └── dashboard.routes.ts        # Metricas e indicadores do painel
└── frontend/
    ├── index.html                         # SEO, meta tags e favicon oficial FEM
    ├── vite.config.ts
    ├── public/
    │   ├── robots.txt                     # Allow: /agendamento | Disallow: /gerenciamento, /api/
    │   ├── favicon.svg                    # Icone oficial FEM
    │   └── PORTARIA-169-2023.html         # Portaria de uso dos espacos
    └── src/
        ├── App.tsx                        # Definicao central de todas as rotas React
        ├── main.tsx
        ├── index.css
        ├── contexts/                      # AuthContext (interno), PublicAuthContext (cidadao)
        ├── hooks/                         # useAgendamentos, useAutoCheckout, useDebounce
        ├── lib/                           # api.ts, utils.ts, validators.ts
        ├── services/                      # 12 clientes de servico (agendamento, auth, visitor, space, etc.)
        ├── types/                         # api.types.ts e types.ts
        ├── utils/                         # auditoria, crypto, datetime, caseConverter, network
        └── components/
            ├── ProtectedRoute.tsx         # Guarda de autenticacao/role
            ├── PublicAuthGate.tsx         # Fluxo publico autenticado por token/email
            ├── ErrorBoundary.tsx          # Captura de erros de renderizacao
            ├── layout/                    # Cabecalho, sidebar e shell
            ├── modals/                    # Modais de acao e confirmacao
            ├── settings/                  # Subcomponentes da tela de configuracoes
            ├── ui/                        # Componentes visuais base
            └── pages/
                ├── AgendamentoPublico.tsx # Formulario publico (/agendamento)
                ├── ConfirmacaoEmail.tsx   # Confirmacao por link (/agendamento/confirmar/:token)
                ├── TermoCompromisso.tsx   # Termo de responsabilidade (/agendamento/termo)
                ├── Login.tsx              # Tela de login (/gerenciamento)
                ├── Dashboard.tsx          # Painel principal (/dashboard)
                ├── Visitors.tsx           # Gestao de visitantes (/visitantes)
                ├── Lockers.tsx            # Gestao de armarios (/armarios)
                ├── Telecentro.tsx         # Gestao do telecentro (/telecentro)
                ├── Agendamento.tsx        # Gestao interna de agendamentos (/agendamento-interno)
                ├── Reports.tsx            # Relatorios (/relatorios)
                └── Settings.tsx           # Configuracoes (/configuracoes)
```

---

## 3. Dicionario de Dados (Modelos Prisma em `backend/prisma/schema.prisma`)

### Enums
- **`PerfilUsuario`**: perfis de acesso dos servidores (`admin`, `monitor`, etc.).
- **`AgendamentoStatus`**: ciclo de vida do agendamento (pendente, aprovado, recusado, cancelado, etc.).
- **`VisitStatus`**: estado da visita (ativa, finalizada).
- **`LockerStatus`**: estado do armario (disponivel, ocupado, manutencao).
- **`Gender`**: genero para registro estatistico de visitantes.

### Modelos Principais (14 Tabelas)
| Modelo | Funcao |
| :--- | :--- |
| **`Usuario`** | Servidores e administradores com acesso ao `/gerenciamento`. |
| **`Espaco`** | Espacos culturais disponiveis para reserva (teatros, salas, auditorios). |
| **`Agendamento`** | Solicitacoes oficiais de reserva de espacos culturais. |
| **`AgendamentoRascunho`** | Rascunhos salvos durante o preenchimento do formulario publico. |
| **`DocumentoAgendamento`** | Documentos e anexos enviados pelo solicitante. |
| **`AssinaturaDigital`** | Registro de aceite/assinatura do Termo de Compromisso (Portaria 169/2023). |
| **`LogAgendamento`** | Historico completo de alteracoes de status de cada agendamento. |
| **`Visitor`** | Cadastro de visitantes presenciais dos espacos culturais/biblioteca. |
| **`Visit`** | Registros de entrada/saida (check-in/check-out) vinculados a `Visitor`. |
| **`Computador`** | Estacoes do Telecentro e controle de uso. |
| **`Locker`** | Armarios fisicos emprestados aos visitantes. |
| **`Auditoria`** | Trilha de auditoria de acoes administrativas no sistema. |
| **`AuthorizationLog`** | Logs de autorizacao e tentativas de acesso. |
| **`Configuracao`** | Parametros dinamicos do sistema salvos no banco. |

---

## 4. Guia Pratico — Onde e Como Implementar

### 4.1 Sistema de E-mails Institucionais (`backend/src/services/emailService.ts`)
- **Conta SMTP de producao (definida apenas no `.env` da VM `105`):**
  - Host: `smtp.gmail.com` | Porta: `587` (STARTTLS)
  - Remetente: `GVC - Fundacao de Cultura Elias Mansour <naoresponda.fem@gmail.com>`
  - `replyTo`: `gabinete.fem@ac.gov.br`
- **5 categorias oficiais de e-mail (todas com banner institucional FEM, sem emojis, multipart texto+HTML):**
  1. Agendamento Recebido (confirmacao de protocolo)
  2. Agendamento Editado
  3. Agendamento Aprovado
  4. Agendamento Nao Aprovado (com motivo)
  5. Agendamento Cancelado
- **Regra:** Sempre preserve a versao `text` (texto puro) junto do `html` para evitar classificacao como spam no Gmail/Outlook, e nunca adicione emojis nos assuntos ou no corpo.

### 4.2 Como Adicionar um Novo Endpoint no Backend
1. Crie ou edite a rota em `backend/src/routes/<modulo>.routes.ts`.
2. Valide os dados de entrada usando `backend/src/middleware/validationMiddleware.ts`.
3. Para rotas internas, aplique obrigatoriamente autenticacao JWT + `authorization.ts` com o perfil minimo adequado.
4. Registre acoes criticas na tabela `Auditoria` ou `LogAgendamento`.
5. Crie o metodo correspondente no frontend em `frontend/src/services/<modulo>Service.ts`.

### 4.3 Como Alterar o Banco de Dados (Prisma) com Seguranca
1. Edite `backend/prisma/schema.prisma` apenas com mudancas aditivas ou migracoes seguras.
2. Gere a migration localmente (`npx prisma migrate dev --name descricao_clara`) e revise o SQL gerado.
3. Em producao (VM `105`), faca backup antes e aplique com:
   ```bash
   docker compose -f docker-compose.prod.yml exec backend npx prisma migrate deploy
   ```
4. **NUNCA** rode `prisma migrate reset` nem `docker compose down -v`.

### 4.4 SEO e Seguranca de Rotas
- `frontend/public/robots.txt` permite indexar `/agendamento` (para cidadaos encontrarem no Google) e bloqueia `/gerenciamento`, `/dashboard` e `/api/`.
- A integracao com o Portal FEM aponta o card "Solicitar Espaco" diretamente para `http://10.24.18.20/agendamento` (em producao com dominio oficial, ajustar na configuracao).

---

## 5. Leis Inegociaveis do Projeto

| Lei | Regra |
| :--- | :--- |
| **1. Protecao de Dados** | Nunca execute `docker compose down -v` ou `prisma migrate reset` na VM `105`. |
| **2. Seguranca de Segredos** | Nunca commite `.env`, `SMTP_PASS` (Senha de App Gmail) ou `JWT_SECRET`. |
| **3. Autoria e Propriedade** | Preserve `AUTHORS.md`, `package.json` (`contributors`) e comentarios `/*! @preserve @license @author ... */`. |
| **4. Padrao Institucional** | Zero emojis na UI, nos e-mails e na documentacao. |
| **5. Watchdog Independente** | A VM `105` possui seu proprio `watchdog-gvc.sh` (ignora estado transitorio `running:starting`). |
| **6. Isolamento de VMs** | GVC = VM `105` (`10.24.18.20`). Nunca altere a VM `101` (Portal FEM) ou VM `100` (Biblivre) por tarefas deste repo. |

---

## 6. Deploy Seguro e Validacao Obrigatoria na VM `105`

```bash
cd /home/srvportal/gvc-docker
docker compose -f docker-compose.prod.yml up -d --build backend frontend

# Validacao obrigatoria pos-deploy:
for r in /agendamento /gerenciamento /robots.txt; do
  printf "%-20s -> HTTP %s\n" "$r" "$(curl -s -o /dev/null -w '%{http_code}' http://10.24.18.20$r)"
done
docker ps --format "table {{.Names}}\t{{.Status}}"
```
