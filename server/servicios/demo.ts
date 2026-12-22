// BLOQUE 10 — Datos de demostración para enseñar la app al hospital. TODO es ficticio y queda marcado como SIMULADO.
// Personal de prueba (ADMIN, gestor y médicos) con una contraseña conocida, pacientes ficticios con cuenta,
// conversaciones, solicitudes y citas de esta semana. Se puede ejecutar varias veces: no duplica nada.
import { hashClave } from '../auth/claves';
import type { Servicios } from '../api/servicios';
import { utcAMadrid } from '../../src/logica/zonaHoraria';
import { crearCita, huecosLibres } from './agenda';
import { prepararHipotesis } from './medico';
import { guardarFamiliar, guardarTitular, registrarConsentimiento } from './pacientes';
import { crearPersonal } from './personal';

export const CLAVE_DEMO = 'DemoMemorial2027';
export const MEDICO_DEMO = 'Dr. Carlos Alberto Encinas Ullán'; // Traumatología · Rodilla
export const OTRO_MEDICO_DEMO = 'Dra. Covadonga Fernández-Golfín'; // Cardiología

export interface Acceso { rol: string; nombre: string; email: string; clave?: string }

function idProfesional(srv: Servicios, nombre: string): number {
  const p = srv.db.prepare('SELECT id FROM profesional WHERE nombre = ?').get(nombre) as { id: number } | undefined;
  if (!p) throw new Error(`No existe el profesional ${nombre}: ejecuta antes npm run seed`);
  return p.id;
}

// Personal de prueba con contraseña conocida (solo para demos y pruebas; nunca en producción).
export function personalDemo(srv: Servicios, dominio = 'demo.hospital.test'): Acceso[] {
  const lista = [
    { rol: 'ADMIN' as const, nombre: 'Admin Demo', email: `admin@${dominio}` },
    { rol: 'GESTOR' as const, nombre: 'Gestora Demo', email: `gestor@${dominio}` },
    { rol: 'MEDICO' as const, nombre: `${MEDICO_DEMO} (demo)`, email: `medico@${dominio}`, profesional: MEDICO_DEMO },
    { rol: 'MEDICO' as const, nombre: `${OTRO_MEDICO_DEMO} (demo)`, email: `medico2@${dominio}`, profesional: OTRO_MEDICO_DEMO },
  ];
  const hash = hashClave(CLAVE_DEMO);
  for (const p of lista) {
    const existe = srv.db.prepare('SELECT id FROM staff_user WHERE email = ?').get(p.email) as { id: number } | undefined;
    if (existe) continue;
    const profesionalId = 'profesional' in p && p.profesional ? idProfesional(srv, p.profesional) : undefined;
    // Si ese profesional ya tiene una cuenta (de otra prueba), no se crea otra.
    if (profesionalId && srv.db.prepare('SELECT 1 FROM staff_user WHERE profesional_id = ?').get(profesionalId)) continue;
    const id = crearPersonal(srv, { nombre: p.nombre, email: p.email, rol: p.rol, profesionalId });
    srv.db.prepare('UPDATE staff_user SET password_hash = ? WHERE id = ?').run(hash, id);
  }
  return lista.map((p) => ({ rol: p.rol, nombre: p.nombre, email: p.email, clave: CLAVE_DEMO }));
}

const PACIENTES = [
  {
    email: 'lucia.demo@ejemplo.test', nombre: 'Lucía', apellidos: 'Ficticia Demo', fechaNacimiento: '1968-03-14', telefono: '600100001',
    alergias: 'Penicilina (dato ficticio)', motivo: 'Me duele la rodilla derecha desde que me torcí jugando al pádel hace dos semanas. Puedo andar pero cojeo y está algo hinchada. Nunca me había pasado.',
    especialidad: 'Traumatología y Cirugía Ortopédica', hipotesis: ['Valorar lesión meniscal o ligamentosa'], valoracion: 5,
  },
  {
    email: 'antonio.demo@ejemplo.test', nombre: 'Antonio', apellidos: 'Prueba Demo', fechaNacimiento: '1955-11-02', telefono: '600100002',
    motivo: 'Me duele el hombro izquierdo al levantar el brazo desde hace un mes, sin golpe. No está hinchado. Me operaron de ese hombro hace años.',
    especialidad: 'Traumatología y Cirugía Ortopédica', hipotesis: ['Valorar tendinopatía del manguito rotador'], valoracion: 4,
    familiar: { nombre: 'Pablo', apellidos: 'Prueba Demo', fechaNacimiento: '2018-06-20', relacion: 'PADRE_MADRE' as const },
  },
  {
    email: 'carmen.demo@ejemplo.test', nombre: 'Carmen', apellidos: 'Ejemplo Demo', fechaNacimiento: '1980-07-09', telefono: '600100003',
    motivo: 'Me duele la rodilla izquierda al bajar escaleras desde hace meses, poco a poco. A veces se hincha. Ya tuve una lesión de menisco.',
    especialidad: 'Traumatología y Cirugía Ortopédica', hipotesis: ['Valorar condropatía o artrosis de rodilla'], valoracion: null,
  },
  {
    email: 'jorge.demo@ejemplo.test', nombre: 'Jorge', apellidos: 'Simulado Demo', fechaNacimiento: '1975-01-25', telefono: '600100004',
    motivo: 'Tengo un lunar en la espalda desde hace años que ha crecido y se ha oscurecido. A veces me pica.',
    especialidad: 'Dermatología y Venereología', hipotesis: ['Valorar lesión pigmentada con dermatoscopia'], valoracion: 5, pendiente: true,
  },
];

export async function cargarDemo(srv: Servicios): Promise<{ personal: Acceso[]; pacientes: Acceso[]; creado: boolean }> {
  const { db } = srv;
  const personal = personalDemo(srv);
  const pacientes = PACIENTES.map((p) => ({ rol: 'PACIENTE', nombre: `${p.nombre} ${p.apellidos}`, email: p.email }));
  if (db.prepare('SELECT 1 FROM cuenta WHERE email = ?').get(PACIENTES[0].email)) return { personal, pacientes, creado: false };

  const ahora = srv.ahora();
  const iso = ahora.toISOString();
  const medico = idProfesional(srv, MEDICO_DEMO);
  // Huecos de esta semana (y la que viene si hiciera falta) en la agenda simulada del médico de demo.
  const huecos = huecosLibres(db, medico, ahora, new Date(ahora.getTime() + 14 * 86_400_000), ahora);
  const hoy = utcAMadrid(ahora).fecha;
  const huecoHoy = huecos.find((h) => utcAMadrid(new Date(h.inicio)).fecha === hoy);
  const elegidos = [huecoHoy ?? huecos[0], ...huecos.filter((h) => h !== (huecoHoy ?? huecos[0])).filter((_, i) => i % 5 === 0)];

  srv.enTransaccion(() => {
    PACIENTES.forEach((p, i) => {
      const cuentaId = Number(db.prepare('INSERT INTO cuenta (email, idioma, creada_en) VALUES (?, ?, ?)').run(p.email, 'es', iso).lastInsertRowid);
      const titular = guardarTitular(srv, cuentaId, {
        nombre: p.nombre, apellidos: p.apellidos, fechaNacimiento: p.fechaNacimiento, telefono: p.telefono, idioma: 'es',
        alergias: p.alergias, tipoPago: 'PRIVADO',
      });
      db.prepare('UPDATE paciente SET ficticio = 1 WHERE cuenta_id = ?').run(cuentaId);
      for (const tipo of ['PRIVACIDAD', 'DATOS_SALUD'] as const) registrarConsentimiento(srv, cuentaId, tipo, true);
      if (p.familiar) {
        guardarFamiliar(srv, cuentaId, { ...p.familiar, idioma: 'es' });
        db.prepare('UPDATE paciente SET ficticio = 1 WHERE cuenta_id = ?').run(cuentaId);
      }

      // Conversación con el asistente (simulada), con su resumen y las hipótesis para el médico.
      const conv = Number(db.prepare(
        `INSERT INTO conversacion (cuenta_id, paciente_id, clave_hash, idioma, especialidad_sugerida, resumen_triaje, hipotesis, motivo_derivacion,
           creada_en, actualizada_en, simulado) VALUES (?, ?, 'demo', 'es', ?, ?, ?, ?, ?, ?, 1)`,
      ).run(cuentaId, titular.id, p.especialidad, `Motivo: ${p.motivo}`, JSON.stringify(p.hipotesis), `Propuesta del asistente: ${p.especialidad}`, iso, iso).lastInsertRowid);
      const msg = db.prepare('INSERT INTO mensaje (conversacion_id, rol, texto, creado_en) VALUES (?, ?, ?, ?)');
      msg.run(conv, 'paciente', p.motivo, iso);
      msg.run(conv, 'asistente', `Gracias por contármelo con detalle. Lo adecuado es una consulta de ${p.especialidad}. Te muestro los especialistas.`, iso);
      if (p.valoracion) db.prepare('INSERT INTO valoracion_paciente (conversacion_id, puntuacion, creada_en) VALUES (?, ?, ?)').run(conv, p.valoracion, iso);

      const especialidadId = (db.prepare('SELECT id FROM especialidad WHERE nombre = ?').get(p.especialidad) as { id: number }).id;
      const profesionalId = p.especialidad === 'Dermatología y Venereología' ? null : medico;
      const solicitud = Number(db.prepare(
        `INSERT INTO solicitud_cita (paciente_id, cuenta_id, profesional_id, especialidad_id, resumen_triaje, prioridad, telefono_contacto, idioma,
           tipo_pago, consentimiento_en, conversacion_id, estado, creada_en, actualizada_en, simulado)
         VALUES (?, ?, ?, ?, ?, 3, ?, 'es', 'PRIVADO', ?, ?, ?, ?, ?, 1)`,
      ).run(titular.id, cuentaId, profesionalId, especialidadId, `Motivo: ${p.motivo}`, srv.cif.cifrar(p.telefono), iso, conv,
        p.pendiente ? 'PENDIENTE' : 'CONFIRMADA', iso, iso).lastInsertRowid);

      // Citas de esta semana con el médico de demo (la primera, hoy si hay hueco).
      if (!p.pendiente && elegidos[i]) {
        const cita = crearCita(srv, {
          profesionalId: medico, inicio: elegidos[i].inicio, pacienteId: titular.id, cuentaId, solicitudId: solicitud,
          resumenTriaje: `Motivo: ${p.motivo}`, tipoPago: 'PRIVADO', consentimientoEn: iso, simulado: true,
        });
        db.prepare('UPDATE cita SET conversacion_id = ? WHERE id = ?').run(conv, cita.id);
        prepararHipotesis(srv, cita.id);
      }
    });
  });
  return { personal, pacientes, creado: true };
}

// Para los textos de la consola: "lunes 11 a las 09:00".
export function cuando(iso: string): string {
  const { fecha, hora } = utcAMadrid(new Date(iso));
  return `${fecha} ${hora}`;
}

