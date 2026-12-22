// Rutas públicas: datos del hospital, centros, especialidades y profesionales (MEMORIAL.md §1, §2).
import { HOSPITAL } from '../../../src/logica/hospital';
import { especialidadesEnPiloto, pilotoActivo } from '../../servicios/piloto';
import type { Enrutador } from '../enrutador';
import { ErrorHttp } from '../http';
import type { Servicios } from '../servicios';

export function enlacesMyCare(srv: Servicios) {
  const m = srv.dep.integraciones.mycare;
  return { web: m.enlaceGestion('web'), android: m.enlaceGestion('android') };
}

export function rutasPublicas(r: Enrutador, srv: Servicios) {
  const { db } = srv;

  r.ruta('GET', '/api/config', 'publico', () => {
    const h = db.prepare('SELECT * FROM hospital WHERE id = 1').get() as Record<string, string> | undefined;
    return {
      modoReserva: srv.dep.modoReserva,
      hospital: h
        ? { nombre: h.nombre, nombreApp: h.nombre_app, lema: h.lema, direccion: h.direccion, telefono: h.telefono,
            telefonoNota: h.telefono_nota, urgencias: h.urgencias, emergencias: h.emergencias }
        : HOSPITAL,
      myCare: enlacesMyCare(srv),
      piloto: pilotoActivo(db),
    };
  });

  r.ruta('GET', '/api/centros', 'publico', () => {
    const piloto = especialidadesEnPiloto(db);
    const filas = db
      .prepare(
        `SELECT c.id AS centerId, c.nombre AS center, e.id, e.nombre, e.acceso_desde_app AS acceso,
           (SELECT COUNT(*) FROM profesional p WHERE p.especialidad_id = e.id AND p.activo = 1) AS profesionales
         FROM center c JOIN especialidad e ON e.center_id = c.id WHERE e.activa = 1 ORDER BY c.orden, e.nombre`,
      )
      .all() as { centerId: number; center: string; id: number; nombre: string; acceso: string; profesionales: number }[];
    const centros = new Map<number, { id: number; nombre: string; especialidades: unknown[] }>();
    for (const f of filas) {
      if (!centros.has(f.centerId)) centros.set(f.centerId, { id: f.centerId, nombre: f.center, especialidades: [] });
      centros.get(f.centerId)!.especialidades.push({
        id: f.id, nombre: f.nombre, acceso: f.acceso, profesionales: f.profesionales, reservable: f.acceso !== 'NO_RECOMENDABLE',
        enPiloto: piloto ? piloto.has(f.id) : true,
      });
    }
    return [...centros.values()];
  });

  r.ruta('GET', '/api/especialidades/:id', 'publico', ({ params }) => {
    const e = db
      .prepare(
        `SELECT e.id, e.nombre, e.acceso_desde_app AS acceso, c.nombre AS center FROM especialidad e
         JOIN center c ON c.id = e.center_id WHERE e.id = ? AND e.activa = 1`,
      )
      .get(Number(params[0])) as { id: number; nombre: string; acceso: string; center: string } | undefined;
    if (!e) throw new ErrorHttp(404, 'Especialidad no encontrada');
    const profesionales = db
      .prepare(
        `SELECT p.id, p.nombre, s.nombre AS subespecialidad FROM profesional p
         LEFT JOIN subespecialidad s ON s.id = p.subespecialidad_id
         WHERE p.especialidad_id = ? AND p.activo = 1 ORDER BY s.nombre, p.nombre`,
      )
      .all(e.id);
    const subespecialidades = (db.prepare('SELECT nombre FROM subespecialidad WHERE especialidad_id = ? ORDER BY nombre').all(e.id) as { nombre: string }[])
      .map((s) => s.nombre);
    return { ...e, reservable: e.acceso !== 'NO_RECOMENDABLE', subespecialidades, profesionales };
  });

  r.ruta('GET', '/api/profesionales', 'publico', () =>
    db
      .prepare(
        `SELECT p.id, p.nombre, e.id AS especialidadId, e.nombre AS especialidad, s.nombre AS subespecialidad
         FROM profesional p JOIN especialidad e ON e.id = p.especialidad_id
         LEFT JOIN subespecialidad s ON s.id = p.subespecialidad_id
         WHERE p.activo = 1 AND e.activa = 1 ORDER BY p.nombre`,
      )
      .all(),
  );

  r.ruta('GET', '/api/profesionales/:id', 'publico', ({ params }) => {
    const p = db
      .prepare(
        `SELECT p.id, p.nombre, p.idiomas, p.videollamada, p.duracion_consulta_min, p.pendiente_confirmar,
           e.id AS especialidadId, e.nombre AS especialidad, e.acceso_desde_app AS acceso, c.nombre AS center,
           s.nombre AS subespecialidad
         FROM profesional p JOIN especialidad e ON e.id = p.especialidad_id JOIN center c ON c.id = e.center_id
         LEFT JOIN subespecialidad s ON s.id = p.subespecialidad_id
         WHERE p.id = ? AND p.activo = 1 AND e.activa = 1`,
      )
      .get(Number(params[0])) as Record<string, unknown> | undefined;
    if (!p) throw new ErrorHttp(404, 'Profesional no encontrado');
    return {
      id: p.id, nombre: p.nombre, especialidadId: p.especialidadId, especialidad: p.especialidad, center: p.center,
      subespecialidad: p.subespecialidad, reservable: p.acceso !== 'NO_RECOMENDABLE',
      idiomas: JSON.parse(p.idiomas as string), videollamada: p.videollamada === 1,
      duracionConsultaMin: p.duracion_consulta_min, pendienteConfirmar: p.pendiente_confirmar === 1,
    };
  });
}
