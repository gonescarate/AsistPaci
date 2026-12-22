// Plantillas de email en español e inglés. NUNCA incluyen datos de salud: solo avisan y remiten a la app.
import { HOSPITAL } from '../../src/logica/hospital';
import type { Email } from './enviador';

export type Idioma = 'es' | 'en';

export type Plantilla =
  | { tipo: 'CODIGO'; codigo: string }
  | { tipo: 'CODIGO_STAFF'; codigo: string }
  | { tipo: 'INVITACION_STAFF'; enlace: string; rol: string }
  | { tipo: 'SOLICITUD_RECIBIDA' }
  | { tipo: 'CITA_CONFIRMADA'; fecha: string; profesional: string; enlaceVideo?: string | null }
  | { tipo: 'CITA_CAMBIADA'; fecha: string; profesional: string }
  | { tipo: 'CITA_CANCELADA'; fecha: string; profesional: string }
  | { tipo: 'RECORDATORIO'; fecha: string; profesional: string; enlaceVideo?: string | null }
  | { tipo: 'INFO_MEDICO' };

const T = {
  es: {
    pie: `${HOSPITAL.nombre} · ${HOSPITAL.direccion} · ${HOSPITAL.telefono} (24 h)`,
    aviso: 'Si no has solicitado este mensaje, puedes ignorarlo.',
    CODIGO: (p: { codigo: string }) => ({
      asunto: `Tu código de acceso: ${p.codigo}`,
      cuerpo: `Tu código para entrar en ${HOSPITAL.nombreApp} es:\n\n${p.codigo}\n\nCaduca en 10 minutos. No lo compartas con nadie: el hospital nunca te lo pedirá.`,
    }),
    CODIGO_STAFF: (p: { codigo: string }) => ({
      asunto: `Código de verificación del personal: ${p.codigo}`,
      cuerpo: `Tu código para entrar en la zona del personal es:\n\n${p.codigo}\n\nCaduca en 10 minutos.`,
    }),
    INVITACION_STAFF: (p: { enlace: string; rol: string }) => ({
      asunto: `Invitación al equipo de ${HOSPITAL.nombreApp}`,
      cuerpo: `Te han dado de alta como ${p.rol}. Crea tu contraseña aquí (el enlace caduca en 72 horas):\n\n${p.enlace}`,
    }),
    SOLICITUD_RECIBIDA: () => ({
      asunto: 'Hemos recibido tu solicitud',
      cuerpo: 'Hemos recibido tu solicitud. Un Gestor Personal de Salud te llamará para darte día y hora. Puedes ver cómo va en la app, en «Mi cuenta».',
    }),
    CITA_CONFIRMADA: (p: { fecha: string; profesional: string; enlaceVideo?: string | null }) => ({
      asunto: 'Tu cita está confirmada',
      cuerpo: `Tu cita está confirmada:\n\n${p.fecha}\n${p.profesional}\n${HOSPITAL.direccion}${p.enlaceVideo ? `\n\nEnlace de la videollamada: ${p.enlaceVideo}` : ''}\n\nSi no puedes venir, cámbiala o cancélala desde la app.`,
    }),
    CITA_CAMBIADA: (p: { fecha: string; profesional: string }) => ({
      asunto: 'Tu cita ha cambiado',
      cuerpo: `Tu cita ha cambiado. Nueva fecha:\n\n${p.fecha}\n${p.profesional}`,
    }),
    CITA_CANCELADA: (p: { fecha: string; profesional: string }) => ({
      asunto: 'Tu cita se ha cancelado',
      cuerpo: `Se ha cancelado tu cita del ${p.fecha} con ${p.profesional}. Si quieres otra, pídela en la app o llama al ${HOSPITAL.telefono}.`,
    }),
    RECORDATORIO: (p: { fecha: string; profesional: string; enlaceVideo?: string | null }) => ({
      asunto: 'Recordatorio: tienes cita mañana',
      cuerpo: `Te recordamos tu cita:\n\n${p.fecha}\n${p.profesional}\n${HOSPITAL.direccion}${p.enlaceVideo ? `\n\nEnlace de la videollamada: ${p.enlaceVideo}` : ''}`,
    }),
    INFO_MEDICO: () => ({
      asunto: 'Tu médico ha publicado información en la app',
      cuerpo: 'Tu médico ha publicado información para ti. Entra en la app, en «Mi cuenta» > «Información de mi médico», para leerla.',
    }),
  },
  en: {
    pie: `${HOSPITAL.nombre} · ${HOSPITAL.direccion} · +34 ${HOSPITAL.telefono} (24 h)`,
    aviso: 'If you did not request this message, you can ignore it.',
    CODIGO: (p: { codigo: string }) => ({
      asunto: `Your access code: ${p.codigo}`,
      cuerpo: `Your code to sign in to ${HOSPITAL.nombreApp} is:\n\n${p.codigo}\n\nIt expires in 10 minutes. Do not share it: the hospital will never ask you for it.`,
    }),
    CODIGO_STAFF: (p: { codigo: string }) => ({
      asunto: `Staff verification code: ${p.codigo}`,
      cuerpo: `Your code to sign in to the staff area is:\n\n${p.codigo}\n\nIt expires in 10 minutes.`,
    }),
    INVITACION_STAFF: (p: { enlace: string; rol: string }) => ({
      asunto: `Invitation to the ${HOSPITAL.nombreApp} team`,
      cuerpo: `You have been added as ${p.rol}. Create your password here (the link expires in 72 hours):\n\n${p.enlace}`,
    }),
    SOLICITUD_RECIBIDA: () => ({
      asunto: 'We have received your request',
      cuerpo: 'We have received your request. A Personal Health Manager will call you to set the day and time. You can follow it in the app, under “My account”.',
    }),
    CITA_CONFIRMADA: (p: { fecha: string; profesional: string; enlaceVideo?: string | null }) => ({
      asunto: 'Your appointment is confirmed',
      cuerpo: `Your appointment is confirmed:\n\n${p.fecha}\n${p.profesional}\n${HOSPITAL.direccion}${p.enlaceVideo ? `\n\nVideo call link: ${p.enlaceVideo}` : ''}\n\nIf you cannot come, change or cancel it in the app.`,
    }),
    CITA_CAMBIADA: (p: { fecha: string; profesional: string }) => ({
      asunto: 'Your appointment has changed',
      cuerpo: `Your appointment has changed. New date:\n\n${p.fecha}\n${p.profesional}`,
    }),
    CITA_CANCELADA: (p: { fecha: string; profesional: string }) => ({
      asunto: 'Your appointment has been cancelled',
      cuerpo: `Your appointment on ${p.fecha} with ${p.profesional} has been cancelled. To book another, use the app or call +34 ${HOSPITAL.telefono}.`,
    }),
    RECORDATORIO: (p: { fecha: string; profesional: string; enlaceVideo?: string | null }) => ({
      asunto: 'Reminder: you have an appointment tomorrow',
      cuerpo: `This is a reminder of your appointment:\n\n${p.fecha}\n${p.profesional}\n${HOSPITAL.direccion}${p.enlaceVideo ? `\n\nVideo call link: ${p.enlaceVideo}` : ''}`,
    }),
    INFO_MEDICO: () => ({
      asunto: 'Your doctor has posted information in the app',
      cuerpo: 'Your doctor has posted information for you. Open the app, go to “My account” > “Information from my doctor” to read it.',
    }),
  },
};

const escapar = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function componerEmail(para: string, idioma: Idioma, p: Plantilla): Email {
  const t = T[idioma];
  const { asunto, cuerpo } = (t[p.tipo] as (x: Plantilla) => { asunto: string; cuerpo: string })(p);
  const texto = `${cuerpo}\n\n${t.aviso}\n\n— ${t.pie}`;
  const html = `<!doctype html><html><body style="margin:0;background:#F6F4F0;font-family:Roboto,Arial,sans-serif;color:#292929">
<div style="max-width:560px;margin:0 auto;padding:24px">
  <div style="font-family:Georgia,serif;font-size:26px;color:#763F46;font-weight:600">Memorial</div>
  <div style="font-size:11px;letter-spacing:2px;color:#7C8A93;text-transform:uppercase">Publio Cordón · Hospital</div>
  <div style="background:#fff;border:1px solid #E3E7EA;border-radius:12px;padding:24px;margin-top:16px;font-size:16px;line-height:1.5">
    ${escapar(cuerpo).replace(/\n/g, '<br>').replace(/\b(\d{6})\b/, '<span style="font-size:32px;letter-spacing:6px;font-weight:700;color:#763F46">$1</span>')}
  </div>
  <p style="font-size:13px;color:#5F6B73">${escapar(t.aviso)}</p>
  <p style="font-size:12px;color:#5F6B73">${escapar(t.pie)}</p>
</div></body></html>`;
  return { para: para.toLowerCase(), asunto, texto, html };
}
