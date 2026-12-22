// Envío de emails. "consola" para desarrollo (se ven en la terminal y en /dev/emails) y "smtp" para producción.
import nodemailer from 'nodemailer';

export interface Email {
  para: string;
  asunto: string;
  texto: string;
  html: string;
}

export interface EnviadorEmail {
  enviar(email: Email): Promise<void>;
}

export class EnviadorConsola implements EnviadorEmail {
  readonly enviados: (Email & { enviadoEn: string })[] = [];

  constructor(private readonly silencioso = false) {}

  async enviar(email: Email) {
    this.enviados.push({ ...email, enviadoEn: new Date().toISOString() });
    if (this.enviados.length > 200) this.enviados.shift();
    if (!this.silencioso) console.log(`\n📧 Email (solo desarrollo) para ${email.para}\n   ${email.asunto}\n   ${email.texto.split('\n').join('\n   ')}\n`);
  }

  // Último código de 6 dígitos enviado a un email (para desarrollo y pruebas E2E).
  ultimoCodigo(para: string): string | null {
    const e = [...this.enviados].reverse().find((m) => m.para === para.toLowerCase());
    return e ? (/\b(\d{6})\b/.exec(e.texto)?.[1] ?? null) : null;
  }
}

export class EnviadorSmtp implements EnviadorEmail {
  private readonly transporte;

  constructor(private readonly remitente: string, opciones: { host: string; port: number; user?: string; pass?: string }) {
    this.transporte = nodemailer.createTransport({
      host: opciones.host,
      port: opciones.port,
      secure: opciones.port === 465,
      auth: opciones.user ? { user: opciones.user, pass: opciones.pass } : undefined,
    });
  }

  async enviar(email: Email) {
    await this.transporte.sendMail({ from: this.remitente, to: email.para, subject: email.asunto, text: email.texto, html: email.html });
  }
}

export function crearEnviador(env: NodeJS.ProcessEnv = process.env): EnviadorEmail {
  if (env.EMAIL_MODO === 'smtp') {
    if (!env.SMTP_HOST || !env.EMAIL_REMITENTE) throw new Error('Faltan SMTP_HOST o EMAIL_REMITENTE en .env');
    return new EnviadorSmtp(env.EMAIL_REMITENTE, {
      host: env.SMTP_HOST, port: Number(env.SMTP_PUERTO ?? 587), user: env.SMTP_USUARIO, pass: env.SMTP_CLAVE,
    });
  }
  return new EnviadorConsola();
}
