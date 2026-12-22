// BLOQUE 9 — Resultados para dirección. Siempre por separado: datos REALES y SIMULADOS (demo, pacientes ficticios,
// agendas simuladas). Un dato es simulado si lo es él mismo o si su paciente es ficticio.
import { lunesDe } from '../../src/logica/medico';
import { utcAMadrid } from '../../src/logica/zonaHoraria';
import type { BD } from '../db/conexion';

export type Agrupacion = 'dia' | 'semana';
export type Datos = 'REAL' | 'SIMULADO';

export interface FiltroResultados { desde: string; hasta: string; agrupacion: Agrupacion }

interface Fila { creada: string; simulado: number; especialidad: string | null }

// Día (o lunes de la semana) en hora de Madrid.
export function periodoDe(iso: string, agrupacion: Agrupacion): string {
  const dia = utcAMadrid(new Date(iso)).fecha;
  return agrupacion === 'semana' ? lunesDe(dia) : dia;
}

const media = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const redondear = (x: number | null, d = 1) => (x === null ? null : Math.round(x * 10 ** d) / 10 ** d);

export function calcularResultados(db: BD, f: FiltroResultados) {
  // La consulta trae un margen de un día por cada lado; el filtro exacto por día de Madrid (hasta incluido) lo hace "dentro".
  const desde = new Date(new Date(`${f.desde}T00:00:00Z`).getTime() - 86_400_000).toISOString();
  const hasta = new Date(new Date(`${f.hasta}T00:00:00Z`).getTime() + 2 * 86_400_000).toISOString();
  const dentro = (iso: string) => periodoDe(iso, 'dia') >= f.desde && periodoDe(iso, 'dia') <= f.hasta;

  const conversaciones = (db.prepare(
    `SELECT c.id, c.creada_en AS creada, c.urgencia, c.especialidad_sugerida AS especialidad,
       MAX(c.simulado, COALESCE(pa.ficticio, 0)) AS simulado
     FROM conversacion c LEFT JOIN paciente pa ON pa.id = c.paciente_id WHERE c.creada_en >= ? AND c.creada_en < ?`,
  ).all(desde, hasta) as unknown as (Fila & { id: number; urgencia: string | null })[]).filter((x) => dentro(x.creada));

  const solicitudes = (db.prepare(
    `SELECT s.id, s.creada_en AS creada, e.nombre AS especialidad, s.le_llamamos AS leLlamamos, s.origen, s.resumen_triaje AS resumen,
       MAX(s.simulado, COALESCE(pa.ficticio, 0)) AS simulado
     FROM solicitud_cita s JOIN paciente pa ON pa.id = s.paciente_id LEFT JOIN especialidad e ON e.id = s.especialidad_id
     WHERE s.creada_en >= ? AND s.creada_en < ?`,
  ).all(desde, hasta) as unknown as (Fila & { id: number; leLlamamos: number; origen: string | null; resumen: string | null })[]).filter((x) => dentro(x.creada));

  const citas = (db.prepare(
    `SELECT c.id, c.creada_en AS creada, e.nombre AS especialidad, c.estado, s.creada_en AS solicitudCreada,
       MAX(c.simulado, COALESCE(pa.ficticio, 0)) AS simulado
     FROM cita c JOIN paciente pa ON pa.id = c.paciente_id JOIN profesional pr ON pr.id = c.profesional_id
     LEFT JOIN especialidad e ON e.id = pr.especialidad_id LEFT JOIN solicitud_cita s ON s.id = c.solicitud_id
     WHERE c.creada_en >= ? AND c.creada_en < ?`,
  ).all(desde, hasta) as unknown as (Fila & { id: number; estado: string; solicitudCreada: string | null })[]).filter((x) => dentro(x.creada));

  const valoracionesDerivacion = (db.prepare(
    `SELECT v.correcta, v.especialidad_sugerida AS sugerida, v.especialidad_correcta AS correctaEsp, v.creada_en AS creada,
       MAX(c.simulado, COALESCE(pa.ficticio, 0)) AS simulado
     FROM valoracion_derivacion v JOIN cita c ON c.id = v.cita_id JOIN paciente pa ON pa.id = c.paciente_id
     WHERE v.creada_en >= ? AND v.creada_en < ?`,
  ).all(desde, hasta) as unknown as { correcta: number; sugerida: string | null; correctaEsp: string | null; creada: string; simulado: number }[])
    .filter((x) => dentro(x.creada));

  const valoracionesPaciente = (db.prepare(
    `SELECT v.puntuacion, v.creada_en AS creada, MAX(c.simulado, COALESCE(pa.ficticio, 0)) AS simulado
     FROM valoracion_paciente v JOIN conversacion c ON c.id = v.conversacion_id LEFT JOIN paciente pa ON pa.id = c.paciente_id
     WHERE v.creada_en >= ? AND v.creada_en < ?`,
  ).all(desde, hasta) as unknown as { puntuacion: number; creada: string; simulado: number }[]).filter((x) => dentro(x.creada));

  const calcular = (datos: Datos) => {
    const es = (x: { simulado: number }) => (x.simulado === 1) === (datos === 'SIMULADO');
    const conv = conversaciones.filter(es);
    const sol = solicitudes.filter(es);
    const cit = citas.filter(es);
    const der = valoracionesDerivacion.filter(es);
    const val = valoracionesPaciente.filter(es);

    // Por día o semana.
    const periodos = new Map<string, { periodo: string; conversaciones: number; solicitudes: number; citas: number }>();
    const sumar = (iso: string, campo: 'conversaciones' | 'solicitudes' | 'citas') => {
      const p = periodoDe(iso, f.agrupacion);
      if (!periodos.has(p)) periodos.set(p, { periodo: p, conversaciones: 0, solicitudes: 0, citas: 0 });
      periodos.get(p)![campo]++;
    };
    conv.forEach((x) => sumar(x.creada, 'conversaciones'));
    sol.forEach((x) => sumar(x.creada, 'solicitudes'));
    cit.forEach((x) => sumar(x.creada, 'citas'));

    // Por especialidad (la sugerida por el asistente en las conversaciones).
    const especialidades = new Map<string, { especialidad: string; conversaciones: number; solicitudes: number; citas: number }>();
    const sumarEsp = (e: string | null, campo: 'conversaciones' | 'solicitudes' | 'citas') => {
      const k = e ?? 'Sin especialidad';
      if (!especialidades.has(k)) especialidades.set(k, { especialidad: k, conversaciones: 0, solicitudes: 0, citas: 0 });
      especialidades.get(k)![campo]++;
    };
    conv.forEach((x) => sumarEsp(x.especialidad, 'conversaciones'));
    sol.forEach((x) => sumarEsp(x.especialidad, 'solicitudes'));
    cit.forEach((x) => sumarEsp(x.especialidad, 'citas'));

    // Correcciones de los médicos: "de" lo que propuso el asistente "a" lo que habría sido correcto.
    const correcciones = new Map<string, { de: string; a: string; veces: number }>();
    for (const d of der.filter((x) => x.correcta === 0)) {
      const k = `${d.sugerida ?? '—'}→${d.correctaEsp ?? '—'}`;
      if (!correcciones.has(k)) correcciones.set(k, { de: d.sugerida ?? '—', a: d.correctaEsp ?? '—', veces: 0 });
      correcciones.get(k)!.veces++;
    }

    const horas = cit.filter((x) => x.solicitudCreada).map((x) => (new Date(x.creada).getTime() - new Date(x.solicitudCreada!).getTime()) / 3600_000);
    const conResumenCompleto = sol.filter((x) => !x.leLlamamos && x.resumen && x.resumen.trim() && !x.resumen.includes('No consta'));

    return {
      datos,
      totales: { conversaciones: conv.length, solicitudes: sol.length, citas: cit.length },
      porPeriodo: [...periodos.values()].sort((a, b) => a.periodo.localeCompare(b.periodo)),
      porEspecialidad: [...especialidades.values()].sort((a, b) => b.conversaciones + b.solicitudes + b.citas - (a.conversaciones + a.solicitudes + a.citas)),
      derivaciones: {
        valoradas: der.length,
        correctas: der.filter((x) => x.correcta === 1).length,
        porcentajeCorrectas: der.length ? redondear((100 * der.filter((x) => x.correcta === 1).length) / der.length) : null,
        correcciones: [...correcciones.values()].sort((a, b) => b.veces - a.veces).slice(0, 5),
      },
      urgencias: {
        llamar112: conv.filter((x) => x.urgencia === 'EMERGENCIA_112').length,
        urgenciasMemorial: conv.filter((x) => x.urgencia && x.urgencia !== 'EMERGENCIA_112').length,
      },
      tiempoMedioSolicitudACitaHoras: redondear(media(horas)),
      hablarConPersona: { usos: sol.filter((x) => x.origen === 'HABLAR_PERSONA').length },
      valoracion: { media: redondear(media(val.map((x) => x.puntuacion))), numero: val.length },
      // Cada solicitud que llega con el resumen completo es una llamada de recogida de datos que el gestor se ahorra.
      llamadasEvitadas: conResumenCompleto.length,
    };
  };

  return { desde: f.desde, hasta: f.hasta, agrupacion: f.agrupacion, real: calcular('REAL'), simulado: calcular('SIMULADO') };
}

export type Resultados = ReturnType<typeof calcularResultados>;

function celda(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// CSV (separado por ";" para que Excel en español lo abra bien). Una fila por dato, con la columna "datos" REAL/SIMULADO.
export function resultadosCsv(r: Resultados): string {
  const filas: unknown[][] = [['datos', 'metrica', 'periodo', 'especialidad', 'valor']];
  for (const b of [r.real, r.simulado]) {
    const d = b.datos;
    for (const [k, v] of Object.entries(b.totales)) filas.push([d, `total_${k}`, `${r.desde}..${r.hasta}`, '', v]);
    for (const p of b.porPeriodo) for (const k of ['conversaciones', 'solicitudes', 'citas'] as const) filas.push([d, k, p.periodo, '', p[k]]);
    for (const e of b.porEspecialidad) for (const k of ['conversaciones', 'solicitudes', 'citas'] as const) filas.push([d, k, '', e.especialidad, e[k]]);
    filas.push([d, 'derivaciones_valoradas', '', '', b.derivaciones.valoradas]);
    filas.push([d, 'derivaciones_correctas_pct', '', '', b.derivaciones.porcentajeCorrectas]);
    for (const c of b.derivaciones.correcciones) filas.push([d, 'correccion', '', `${c.de} -> ${c.a}`, c.veces]);
    filas.push([d, 'urgencias_112', '', '', b.urgencias.llamar112]);
    filas.push([d, 'urgencias_memorial', '', '', b.urgencias.urgenciasMemorial]);
    filas.push([d, 'horas_medias_solicitud_a_cita', '', '', b.tiempoMedioSolicitudACitaHoras]);
    filas.push([d, 'hablar_con_una_persona', '', '', b.hablarConPersona.usos]);
    filas.push([d, 'valoracion_media', '', '', b.valoracion.media]);
    filas.push([d, 'valoraciones', '', '', b.valoracion.numero]);
    filas.push([d, 'llamadas_evitadas_estimadas', '', '', b.llamadasEvitadas]);
  }
  return `﻿${filas.map((f) => f.map(celda).join(';')).join('\r\n')}\r\n`;
}
