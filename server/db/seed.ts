// Carga de datos (MEMORIAL.md §1): datos REALES del hospital desde memorial-datos.json
// y datos FICTICIOS (pacientes y horarios simulados). Se puede ejecutar varias veces sin duplicar nada.
import { createHash } from 'node:crypto';
import datosMemorial from '../../memorial-datos.json';
import plantillasResumen from './plantillas-resumen.json';
import { UNIDAD_MEMORIA } from '../../src/logica/subespecialidades';
import { sembrarPiloto } from '../servicios/piloto';
import type { BD } from './conexion';

export type DatosMemorial = typeof datosMemorial;

// Especialidades cuya inclusión en la app está pendiente de confirmar (MEMORIAL.md §11).
export const ESPECIALIDADES_PENDIENTES = ['Reproducción Asistida', 'Genética Clínica'];

// Subespecialidades reales que el MEMORIAL nombra y que no figuran en el listado de la web.
const SUBESPECIALIDADES_EXTRA: Record<string, string[]> = {
  'Neurología': [UNIDAD_MEMORIA],
};

export const PENDIENTES_HOSPITAL = [
  { clave: 'datos-profesionales', tema: 'Datos de cada profesional', detalle: 'Idiomas, videollamada y duración de consulta de cada profesional.' },
  { clave: 'sin-especialidad', tema: 'Profesionales sin especialidad', detalle: 'Especialidad de los 4 profesionales que la web no indica (están inactivos).' },
  { clave: 'reproduccion-genetica', tema: 'Reproducción Asistida y Genética Clínica', detalle: 'Si entran en la app (se excluyeron obstetricia y partos). Mientras tanto no se muestran.' },
  { clave: 'circuito-derivacion', tema: 'Circuito de derivación', detalle: 'Circuito interno de derivación entre Centers y quién atiende la bandeja de solicitudes.' },
  { clave: 'acceso-api', tema: 'Acceso a las API', detalle: 'Acceso a las API de SINA y de MyCare (bluehc).' },
  { clave: 'autorizacion-contenido', tema: 'Autorización de uso', detalle: 'Autorización para usar nombres de profesionales y contenido de la web dentro de la app.' },
  { clave: 'verificacion-identidad', tema: 'Cuentas y verificación del DNI', detalle: 'Entrar con la cuenta de MyCare (opción preferida), verificación presencial en admisión o proveedor de verificación de DNI. Requiere DPD y evaluación de impacto (RGPD); guardar solo el resultado, nunca la imagen del DNI.' },
];

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function sembrarDatosReales(db: BD, datos: DatosMemorial = datosMemorial): void {
  const h = datos.hospital;
  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO hospital (id, nombre, nombre_app, lema, direccion, telefono, telefono_nota, urgencias, emergencias)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET nombre = excluded.nombre, nombre_app = excluded.nombre_app, lema = excluded.lema,
         direccion = excluded.direccion, telefono = excluded.telefono, telefono_nota = excluded.telefono_nota,
         urgencias = excluded.urgencias, emergencias = excluded.emergencias`,
    ).run(h.nombre, h.nombreApp, h.lema, h.direccion, h.telefono, h.telefonoNota, h.urgencias, h.emergencias);

    const insCenter = db.prepare(
      'INSERT INTO center (nombre, orden) VALUES (?, ?) ON CONFLICT(nombre) DO UPDATE SET orden = excluded.orden',
    );
    datos.centers.forEach((c, i) => insCenter.run(c, i + 1));
    const idCenter = db.prepare('SELECT id FROM center WHERE nombre = ?');

    const insEsp = db.prepare(
      `INSERT INTO especialidad (nombre, center_id, acceso_desde_app, activa, pendiente_confirmar) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(nombre) DO UPDATE SET center_id = excluded.center_id, acceso_desde_app = excluded.acceso_desde_app`,
    );
    const insSub = db.prepare('INSERT OR IGNORE INTO subespecialidad (especialidad_id, nombre) VALUES (?, ?)');
    const idEsp = db.prepare('SELECT id FROM especialidad WHERE nombre = ?');
    for (const e of datos.especialidades) {
      const center = idCenter.get(e.center) as { id: number } | undefined;
      if (!center) throw new Error(`La especialidad ${e.nombre} apunta a un Center desconocido: ${e.center}`);
      const pendiente = ESPECIALIDADES_PENDIENTES.includes(e.nombre);
      insEsp.run(e.nombre, center.id, e.accesoDesdeApp, pendiente ? 0 : 1, pendiente ? 1 : 0);
      const esp = idEsp.get(e.nombre) as { id: number };
      for (const s of [...e.subespecialidades, ...(SUBESPECIALIDADES_EXTRA[e.nombre] ?? [])]) insSub.run(esp.id, s);
    }

    const idSub = db.prepare('SELECT id FROM subespecialidad WHERE especialidad_id = ? AND nombre = ?');
    const insProf = db.prepare(
      `INSERT INTO profesional (nombre, especialidad_id, subespecialidad_id, subespecialidad_web, activo, pendiente_confirmar, nota_pendiente)
       VALUES (?, ?, ?, ?, ?, 1, ?)
       ON CONFLICT(nombre) DO UPDATE SET especialidad_id = excluded.especialidad_id,
         subespecialidad_id = excluded.subespecialidad_id, subespecialidad_web = excluded.subespecialidad_web`,
    );
    for (const p of datos.profesionales) {
      const esp = p.especialidad ? (idEsp.get(p.especialidad) as { id: number } | undefined) : undefined;
      if (p.especialidad && !esp) throw new Error(`${p.nombre}: especialidad desconocida ${p.especialidad}`);
      const sub = esp && p.subespecialidadWeb ? (idSub.get(esp.id, p.subespecialidadWeb) as { id: number } | undefined) : undefined;
      // Sin especialidad: inactivo hasta que el hospital lo confirme.
      const nota = 'pendiente' in p ? p.pendiente : null;
      insProf.run(p.nombre, esp?.id ?? null, sub?.id ?? null, p.subespecialidadWeb, esp ? 1 : 0, nota ?? null);
    }

    const insPend = db.prepare('INSERT OR IGNORE INTO pendiente_hospital (clave, tema, detalle) VALUES (?, ?, ?)');
    for (const p of PENDIENTES_HOSPITAL) insPend.run(p.clave, p.tema, p.detalle);

    // Plantillas de resumen pre-consulta (bloque 5): solo si la especialidad aún no tiene una (ADMIN puede haberla editado).
    const insPlantilla = db.prepare(
      `INSERT OR IGNORE INTO plantilla_resumen (especialidad_id, preguntas, actualizada_en)
       SELECT id, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now') FROM especialidad WHERE nombre = ?`,
    );
    for (const t of plantillasResumen) insPlantilla.run(JSON.stringify(t.preguntas), t.especialidad);

    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  // Bloque 8: configuración de ejemplo del piloto (una sola vez; empieza desactivado).
  sembrarPiloto(db);
}

const PACIENTES_FICTICIOS = [
  { nombre: 'Lucía Ficticia Prueba', telefono: '600000001', fecha: '1985-04-12' },
  { nombre: 'Mateo Ficticio Prueba', telefono: '600000002', fecha: '1972-11-03' },
  { nombre: 'Test Patient (ficticio)', telefono: '600000003', fecha: '1990-06-21' },
];

// Pacientes FICTICIOS y un horario SIMULADO (L-V) para los profesionales que se pueden pedir desde la app,
// para poder probar la agenda. Los horarios reales los introduce cada médico o el ADMIN (bloque 3).
// El personal se crea con npm run crear-admin o npm run demo.
export function sembrarFicticios(db: BD): void {
  db.exec('BEGIN');
  try {
    const hay = db.prepare('SELECT COUNT(*) AS n FROM paciente WHERE ficticio = 1').get() as { n: number };
    if (hay.n === 0) {
      const ins = db.prepare('INSERT INTO paciente (nombre, telefono, fecha_nacimiento, ficticio) VALUES (?, ?, ?, 1)');
      for (const p of PACIENTES_FICTICIOS) ins.run(p.nombre, p.telefono, p.fecha);
    }
    const profesionales = db
      .prepare(
        `SELECT p.id FROM profesional p JOIN especialidad e ON e.id = p.especialidad_id
         WHERE p.activo = 1 AND e.activa = 1 AND e.acceso_desde_app <> 'NO_RECOMENDABLE'
           AND NOT EXISTS (SELECT 1 FROM horario h WHERE h.profesional_id = p.id) ORDER BY p.id`,
      )
      .all() as { id: number }[];
    const ins = db.prepare(
      'INSERT INTO horario (profesional_id, dia_semana, hora_inicio, hora_fin, modalidad, duracion_min, simulado) VALUES (?, ?, ?, ?, ?, 30, 1)',
    );
    for (const { id } of profesionales) {
      for (let dia = 1; dia <= 5; dia++) {
        // Mañanas o tardes según el profesional.
        if (id % 2 === 0) ins.run(id, dia, '09:00', '14:00', 'PRESENCIAL');
        else ins.run(id, dia, '15:00', '19:00', 'PRESENCIAL');
      }
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
