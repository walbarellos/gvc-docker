import nodemailer from 'nodemailer';

// Configuração do Transportador SMTP (Gmail App Password ou Zimbra institucional)
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: Number(process.env.SMTP_PORT) || 587,
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
  },
  tls: {
    rejectUnauthorized: false,
  },
});

interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

function htmlToPlainText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<\/(p|div|h1|h2|h3|tr|li)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&copy;/g, '(c)')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function sendEmail(options: EmailOptions) {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    console.warn('[EmailService] SMTP_USER ou SMTP_PASS não configurados. E-mail simulado:', options.to);
    return;
  }

  try {
    const info = await transporter.sendMail({
      from: `"${process.env.SMTP_SENDER_NAME || 'GVC - Fundação de Cultura Elias Mansour'}" <${process.env.SMTP_USER}>`,
      replyTo: process.env.SMTP_REPLY_TO || 'gabinete.fem@ac.gov.br',
      to: options.to,
      subject: options.subject,
      text: options.text || htmlToPlainText(options.html),
      html: options.html,
    });
    console.log('[EmailService] E-mail enviado com sucesso:', info.messageId);
    return info;
  } catch (error) {
    console.error('[EmailService] Erro ao enviar e-mail:', error);
    throw error;
  }
}

interface BannerConfig {
  badge: string;
  title: string;
  subtitle: string;
  gradient: string;
  accentColor: string;
  bodyHtml: string;
}

function wrapInstitutionalLayout(cfg: BannerConfig): string {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin: 0; padding: 0; background-color: #f2f5ec; font-family: 'Segoe UI', Arial, Helvetica, sans-serif; color: #1a241b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f2f5ec; padding: 28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width: 600px; width: 100%; background-color: #ffffff; border-radius: 14px; overflow: hidden; border: 1px solid #dfe6d8; box-shadow: 0 6px 24px rgba(0, 69, 13, 0.08);">
          <!-- Banner Superior -->
          <tr>
            <td style="background: ${cfg.gradient}; padding: 30px 32px; text-align: left;">
              <div style="display: inline-block; padding: 4px 12px; border-radius: 999px; background-color: rgba(255,255,255,0.16); border: 1px solid rgba(255,255,255,0.28); color: #ffffff; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; margin-bottom: 12px;">
                ${cfg.badge}
              </div>
              <h1 style="margin: 0 0 6px 0; color: #ffffff; font-size: 22px; line-height: 1.25; font-weight: 700;">
                ${cfg.title}
              </h1>
              <p style="margin: 0; color: rgba(255,255,255,0.88); font-size: 13px; line-height: 1.4;">
                ${cfg.subtitle}
              </p>
            </td>
          </tr>

          <!-- Conteúdo Principal -->
          <tr>
            <td style="padding: 30px 32px; font-size: 15px; line-height: 1.6; color: #243025;">
              ${cfg.bodyHtml}
            </td>
          </tr>

          <!-- Rodapé Institucional -->
          <tr>
            <td style="background-color: #f7faf3; border-top: 1px solid #e4ebdc; padding: 20px 32px; text-align: left;">
              <p style="margin: 0 0 4px 0; font-size: 13px; font-weight: 700; color: #00450d;">
                Fundação de Cultura Elias Mansour — FEM
              </p>
              <p style="margin: 0 0 8px 0; font-size: 12px; color: #526354; line-height: 1.5;">
                Governo do Estado do Acre &middot; Rua Senador Eduardo Assmar, 187 — Seis de Agosto, Rio Branco - AC &middot; (68) 3224-0116
              </p>
              <p style="margin: 0; font-size: 11px; color: #7a8a7c;">
                Mensagem automática enviada pelo Sistema de Agendamento Cultural (GVC). Em caso de dúvidas, responda para gabinete.fem@ac.gov.br.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildDetailsCard(rows: Array<{ label: string; value: string }>, accentColor: string): string {
  const trs = rows
    .map(
      (r) => `
      <tr>
        <td style="padding: 7px 0; font-size: 13px; color: #526354; width: 130px; vertical-align: top; font-weight: 600;">${r.label}</td>
        <td style="padding: 7px 0; font-size: 14px; color: #1a241b; font-weight: 600;">${r.value}</td>
      </tr>`
    )
    .join('');

  return `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f7faf3; border: 1px solid #dfe6d8; border-left: 4px solid ${accentColor}; border-radius: 10px; padding: 14px 18px; margin: 20px 0;">
      ${trs}
    </table>`;
}

export function buildRecebidoEmailHtml(nome: string, espaco: string, data: string, horario: string, protocolo: string) {
  return wrapInstitutionalLayout({
    badge: 'Solicitação Recebida',
    title: 'Recebemos seu pedido de agendamento',
    subtitle: 'Sistema de Agendamento de Espaços Culturais — FEM / Acre',
    gradient: 'linear-gradient(135deg, #00450d 0%, #0b5a1a 55%, #146c25 100%)',
    accentColor: '#00450d',
    bodyHtml: `
      <p style="margin: 0 0 14px 0;">Olá, <strong>${nome}</strong>.</p>
      <p style="margin: 0 0 14px 0;">
        Sua solicitação de agendamento foi registrada com sucesso e encaminhada para análise da coordenação do espaço cultural. Assim que houver atualização, você será notificado neste e-mail.
      </p>
      ${buildDetailsCard(
        [
          { label: 'Protocolo', value: protocolo },
          { label: 'Espaço Cultural', value: espaco },
          { label: 'Data Solicitada', value: data },
          { label: 'Horário', value: horario },
        ],
        '#00450d'
      )}
      <p style="margin: 0; font-size: 13px; color: #526354;">
        Guarde o número de protocolo acima para acompanhar ou consultar o andamento do seu agendamento.
      </p>
    `,
  });
}

export function buildEditionEmailHtml(nome: string, espaco: string, data: string, horario: string, resposta: string) {
  return wrapInstitutionalLayout({
    badge: 'Agendamento Atualizado',
    title: 'Os dados do seu agendamento foram ajustados',
    subtitle: 'Atualização realizada pela coordenação do espaço cultural — FEM',
    gradient: 'linear-gradient(135deg, #1e3a8a 0%, #1d4ed8 60%, #2563eb 100%)',
    accentColor: '#1d4ed8',
    bodyHtml: `
      <p style="margin: 0 0 14px 0;">Olá, <strong>${nome}</strong>.</p>
      <p style="margin: 0 0 14px 0;">
        A coordenação do espaço realizou uma atualização nos dados da sua solicitação de agendamento. Confira abaixo as informações atualizadas:
      </p>
      ${buildDetailsCard(
        [
          { label: 'Espaço Cultural', value: espaco },
          { label: 'Nova Data', value: data },
          { label: 'Novo Horário', value: horario },
        ],
        '#1d4ed8'
      )}
      ${
        resposta
          ? `<div style="background-color: #eff6ff; border-left: 4px solid #1d4ed8; border-radius: 8px; padding: 14px 16px; margin: 18px 0;">
              <p style="margin: 0 0 4px 0; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #1e3a8a;">Observação da Coordenação</p>
              <p style="margin: 0; font-size: 14px; color: #1e293b;">${resposta}</p>
            </div>`
          : ''
      }
    `,
  });
}

export function buildApprovalEmailHtml(nome: string, espaco: string, data: string, horario: string, resposta: string) {
  return wrapInstitutionalLayout({
    badge: 'Agendamento Aprovado',
    title: 'Seu agendamento foi aprovado',
    subtitle: 'Confirmação oficial de reserva de espaço cultural — FEM / Acre',
    gradient: 'linear-gradient(135deg, #00450d 0%, #047857 60%, #059669 100%)',
    accentColor: '#059669',
    bodyHtml: `
      <p style="margin: 0 0 14px 0;">Olá, <strong>${nome}</strong>.</p>
      <p style="margin: 0 0 14px 0;">
        Temos o prazer de informar que sua solicitação de uso do espaço cultural foi <strong>aprovada</strong> pela coordenação responsável.
      </p>
      ${buildDetailsCard(
        [
          { label: 'Espaço Cultural', value: espaco },
          { label: 'Data Confirmada', value: data },
          { label: 'Horário', value: horario },
          { label: 'Situação', value: 'Aprovado' },
        ],
        '#059669'
      )}
      ${
        resposta
          ? `<div style="background-color: #ecfdf5; border-left: 4px solid #059669; border-radius: 8px; padding: 14px 16px; margin: 18px 0;">
              <p style="margin: 0 0 4px 0; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #065f46;">Mensagem do Coordenador</p>
              <p style="margin: 0; font-size: 14px; color: #1a241b;">${resposta}</p>
            </div>`
          : ''
      }
      <p style="margin: 0; font-size: 13px; color: #526354;">
        Por favor, compareça ao espaço com antecedência na data e horário confirmados.
      </p>
    `,
  });
}

export function buildRejectionEmailHtml(nome: string, espaco: string, data: string, resposta: string) {
  return wrapInstitutionalLayout({
    badge: 'Agendamento Não Aprovado',
    title: 'Atualização sobre sua solicitação',
    subtitle: 'Sistema de Agendamento de Espaços Culturais — FEM / Acre',
    gradient: 'linear-gradient(135deg, #7f1d1d 0%, #b91c1c 60%, #dc2626 100%)',
    accentColor: '#dc2626',
    bodyHtml: `
      <p style="margin: 0 0 14px 0;">Olá, <strong>${nome}</strong>.</p>
      <p style="margin: 0 0 14px 0;">
        Informamos que sua solicitação de agendamento não pôde ser aprovada para a data solicitada.
      </p>
      ${buildDetailsCard(
        [
          { label: 'Espaço Cultural', value: espaco },
          { label: 'Data Solicitada', value: data },
          { label: 'Situação', value: 'Não Aprovado' },
        ],
        '#dc2626'
      )}
      ${
        resposta
          ? `<div style="background-color: #fef2f2; border-left: 4px solid #dc2626; border-radius: 8px; padding: 14px 16px; margin: 18px 0;">
              <p style="margin: 0 0 4px 0; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #991b1b;">Justificativa</p>
              <p style="margin: 0; font-size: 14px; color: #1f2937;">${resposta}</p>
            </div>`
          : ''
      }
      <p style="margin: 0; font-size: 13px; color: #526354;">
        Você pode realizar uma nova solicitação selecionando outra data ou horário disponível no sistema.
      </p>
    `,
  });
}

export function buildCancellationEmailHtml(nome: string, espaco: string, data: string, horario: string, resposta: string) {
  return wrapInstitutionalLayout({
    badge: 'Agendamento Cancelado',
    title: 'Seu agendamento foi cancelado',
    subtitle: 'Sistema de Agendamento de Espaços Culturais — FEM / Acre',
    gradient: 'linear-gradient(135deg, #1e293b 0%, #334155 60%, #475569 100%)',
    accentColor: '#475569',
    bodyHtml: `
      <p style="margin: 0 0 14px 0;">Olá, <strong>${nome}</strong>.</p>
      <p style="margin: 0 0 14px 0;">
        Confirmamos que o agendamento abaixo foi registrado como <strong>cancelado</strong> em nosso sistema.
      </p>
      ${buildDetailsCard(
        [
          { label: 'Espaço Cultural', value: espaco },
          { label: 'Data', value: data },
          { label: 'Horário', value: horario },
          { label: 'Situação', value: 'Cancelado' },
        ],
        '#475569'
      )}
      ${
        resposta
          ? `<div style="background-color: #f1f5f9; border-left: 4px solid #475569; border-radius: 8px; padding: 14px 16px; margin: 18px 0;">
              <p style="margin: 0 0 4px 0; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #334155;">Motivo do Cancelamento</p>
              <p style="margin: 0; font-size: 14px; color: #1e293b;">${resposta}</p>
            </div>`
          : ''
      }
      <p style="margin: 0; font-size: 13px; color: #526354;">
        Em caso de dúvidas ou para realizar uma nova reserva, entre em contato com a administração do espaço.
      </p>
    `,
  });
}
