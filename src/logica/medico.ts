// Lógica de las pantallas de la app del médico (BLOQUE 4): edades, rangos del calendario y rejilla del mes.
import { madridAUtc, sumarDias, utcAMadrid, ZONA } from './zonaHoraria';

export type VistaCalendario = 'dia' | 'semana' | 'mes';

export function edadLegible(meses: number | null): string {
  if (meses === null) return 'Edad desconocida';
  if (meses < 24) return `${meses} ${meses === 1 ? 'mes' : 'meses'}`;
  const anos = Math.floor(meses / 12);
  return `${anos} años`;
}

// Lunes de la semana de una fecha "AAAA-MM-DD".
export function lunesDe(fecha: string): string {
  const dia = new Date(`${fecha}T12:00:00Z`).getUTCDay(); // 0 domingo
  return sumarDias(fecha, dia === 0 ? -6 : 1 - dia);
}

export function primeroDeMes(fecha: string): string {
  return `${fecha.slice(0, 7)}-01`;
}

function diasDelMes(fecha: string): number {
  const [a, m] = fecha.split('-').map(Number);
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
}

// Días (hora de Madrid) que abarca la vista; "hasta" es exclusivo.
export function rangoVista(vista: VistaCalendario, fecha: string): { inicio: string; fin: string; desde: string; hasta: string } {
  const inicio = vista === 'dia' ? fecha : vista === 'semana' ? lunesDe(fecha) : primeroDeMes(fecha);
  const fin = vista === 'dia' ? sumarDias(inicio, 1) : vista === 'semana' ? sumarDias(inicio, 7) : sumarDias(inicio, diasDelMes(inicio));
  return { inicio, fin, desde: madridAUtc(inicio, '00:00')!.toISOString(), hasta: madridAUtc(fin, '00:00')!.toISOString() };
}

export function moverVista(vista: VistaCalendario, fecha: string, paso: 1 | -1): string {
  if (vista === 'dia') return sumarDias(fecha, paso);
  if (vista === 'semana') return sumarDias(fecha, 7 * paso);
  const [a, m] = fecha.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1 + paso, 1));
  return d.toISOString().slice(0, 10);
}

// Rejilla del mes empezando en lunes: semanas de 7 casillas (null = fuera del mes).
export function rejillaMes(fecha: string): (string | null)[][] {
  const primero = primeroDeMes(fecha);
  const huecoInicial = (new Date(`${primero}T12:00:00Z`).getUTCDay() + 6) % 7;
  const casillas: (string | null)[] = Array(huecoInicial).fill(null);
  for (let i = 0; i < diasDelMes(primero); i++) casillas.push(sumarDias(primero, i));
  while (casillas.length % 7) casillas.push(null);
  const semanas: (string | null)[][] = [];
  for (let i = 0; i < casillas.length; i += 7) semanas.push(casillas.slice(i, i + 7));
  return semanas;
}

export function fechaMadrid(iso: string): string {
  return utcAMadrid(new Date(iso)).fecha;
}

export function horaMadrid(iso: string): string {
  return utcAMadrid(new Date(iso)).hora;
}

export function tituloVista(vista: VistaCalendario, fecha: string): string {
  const t = tituloSinMayuscula(vista, fecha);
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function tituloSinMayuscula(vista: VistaCalendario, fecha: string): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  const f = (o: Intl.DateTimeFormatOptions, x = d) => x.toLocaleDateString('es-ES', { timeZone: ZONA, ...o });
  if (vista === 'dia') return f({ weekday: 'long', day: 'numeric', month: 'long' });
  if (vista === 'mes') return f({ month: 'long', year: 'numeric' });
  const lunes = new Date(`${lunesDe(fecha)}T12:00:00Z`);
  const domingo = new Date(`${sumarDias(lunesDe(fecha), 6)}T12:00:00Z`);
  return `${f({ day: 'numeric', month: 'short' }, lunes)} – ${f({ day: 'numeric', month: 'short' }, domingo)}`;
}
