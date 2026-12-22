// Hora de Madrid (Europe/Madrid), con cambio de hora. Las citas se guardan como instantes UTC (ISO);
// los horarios de los médicos se escriben en hora local de Madrid.
export const ZONA = 'Europe/Madrid';

const formato = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONA, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short',
});

const DIAS: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

export interface FechaMadrid {
  fecha: string; // AAAA-MM-DD
  hora: string; // HH:MM
  diaSemana: number; // 1 = lunes … 7 = domingo
}

export function utcAMadrid(instante: Date): FechaMadrid {
  const p = Object.fromEntries(formato.formatToParts(instante).map((x) => [x.type, x.value]));
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}`, diaSemana: DIAS[p.weekday] };
}

// Minutos que Madrid va por delante de UTC en ese instante (60 en invierno, 120 en verano).
function desfase(instante: Date): number {
  const p = Object.fromEntries(formato.formatToParts(instante).map((x) => [x.type, x.value]));
  const comoUtc = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second));
  return Math.round((comoUtc - Math.floor(instante.getTime() / 1000) * 1000) / 60000);
}

// Hora local de Madrid → instante UTC. Devuelve null si esa hora no existe (salto de la hora en primavera).
export function madridAUtc(fecha: string, hora: string): Date | null {
  const [a, m, d] = fecha.split('-').map(Number);
  const [h, mi] = hora.split(':').map(Number);
  const local = Date.UTC(a, m - 1, d, h, mi);
  let t = local - desfase(new Date(local)) * 60000;
  t = local - desfase(new Date(t)) * 60000;
  const vuelta = utcAMadrid(new Date(t));
  return vuelta.fecha === fecha && vuelta.hora === hora ? new Date(t) : null;
}

// Suma días a una fecha AAAA-MM-DD (sin zonas horarias de por medio).
export function sumarDias(fecha: string, dias: number): string {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
}

export function minutos(hora: string): number {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
}

export function aHora(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

// "lunes, 11 de enero de 2027, 09:30" (o en inglés) en hora de Madrid.
export function fechaLegible(iso: string, idioma: 'es' | 'en' = 'es'): string {
  return new Date(iso).toLocaleString(idioma === 'en' ? 'en-GB' : 'es-ES', {
    timeZone: ZONA, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}
