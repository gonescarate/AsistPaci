// Datos reales del Hospital Memorial Publio Cordón (MEMORIAL.md §1), sacados de memorial-datos.json.
import datos from '../../memorial-datos.json';

export const HOSPITAL = datos.hospital;

export const URL_NEXUS_HEALTH = datos.contenidoNexusHealth.url;

export const URL_MYCARE_WEB = datos.hospital.myCare.web;
export const URL_MYCARE_ANDROID = `https://play.google.com/store/apps/details?id=${datos.hospital.myCare.appAndroid}`;

export function telefonoMarcable(telefono: string): string {
  return `tel:${telefono.replace(/\s/g, '')}`;
}

export const TEL_HOSPITAL = telefonoMarcable(HOSPITAL.telefono);
export const TEL_EMERGENCIAS = telefonoMarcable(HOSPITAL.emergencias);

// Enlace "Cómo llegar" a Google Maps con la dirección del hospital.
export function urlComoLlegar(direccion: string = HOSPITAL.direccion): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(direccion)}`;
}
