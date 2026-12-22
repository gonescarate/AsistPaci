import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { abrirBD, listarMigraciones, migrar, migracionesAplicadas } from '../../server/db/conexion';
import { hashToken } from '../../server/db/seed';
import { bdVacia, columnas, tablas } from '../ayuda';

describe('Migraciones', () => {
  it('se aplican todas en orden y una sola vez', () => {
    const db = abrirBD(':memory:');
    const primera = migrar(db);
    assert.equal(primera.length, listarMigraciones().length);
    assert.deepEqual(migrar(db), []);
    assert.deepEqual(migracionesAplicadas(db), listarMigraciones());
  });

  it('0001 base: tablas principales', () => {
    const db = bdVacia('0001_base.sql');
    for (const t of ['especialidad', 'profesional', 'paciente', 'hueco', 'cita', 'staff_user']) {
      assert.ok(tablas(db).includes(t), t);
    }
  });

  it('§1 (0002): tabla hospital y campos pendientes de confirmar del profesional', () => {
    const db = bdVacia('0002_datos_reales_hospital.sql');
    assert.ok(tablas(db).includes('hospital'));
    const c = columnas(db, 'profesional');
    for (const col of ['idiomas', 'videollamada', 'duracion_consulta_min', 'agenda_online', 'pendiente_confirmar']) {
      assert.ok(c.includes(col), col);
    }
    db.prepare("INSERT INTO profesional (nombre) VALUES ('X')").run();
    const p = db.prepare('SELECT pendiente_confirmar, idiomas FROM profesional').get() as Record<string, unknown>;
    assert.equal(p.pendiente_confirmar, 1);
    assert.equal(p.idiomas, '["es"]');
  });

  it('§2 (0003): entidad Center relacionada con la especialidad', () => {
    const db = bdVacia('0003_centers.sql');
    assert.ok(tablas(db).includes('center'));
    assert.ok(columnas(db, 'especialidad').includes('center_id'));
  });

  it('§3 (0004): acceso desde la app solo admite los tres valores', () => {
    const db = bdVacia('0004_reglas_derivacion.sql');
    assert.ok(tablas(db).includes('subespecialidad'));
    assert.ok(columnas(db, 'profesional').includes('subespecialidad_id'));
    db.prepare("INSERT INTO especialidad (nombre, acceso_desde_app) VALUES ('A', 'CON_INFORME_PREVIO')").run();
    assert.throws(() => db.prepare("INSERT INTO especialidad (nombre, acceso_desde_app) VALUES ('B', 'LIBRE')").run());
  });

  it('§4 (0005): paciente con fecha de nacimiento y responsable', () => {
    const db = bdVacia('0005_menores_responsables.sql');
    const c = columnas(db, 'paciente');
    for (const col of ['fecha_nacimiento', 'responsable_id', 'relacion_responsable']) assert.ok(c.includes(col), col);
    assert.throws(() =>
      db.prepare("INSERT INTO paciente (nombre, relacion_responsable) VALUES ('N', 'VECINO')").run(),
    );
  });

  it('§5 (0006): consultas sin síntomas con documentos', () => {
    const db = bdVacia('0006_consultas_sin_sintomas.sql');
    assert.ok(tablas(db).includes('consulta_especial'));
    assert.ok(tablas(db).includes('documento'));
    db.prepare("INSERT INTO paciente (nombre) VALUES ('P')").run();
    assert.throws(() =>
      db.prepare("INSERT INTO consulta_especial (tipo, paciente_id, equipo_destino) VALUES ('URGENTE', 1, 'x')").run(),
    );
  });

  it('§6 (0007): solicitudes de cita y rol GESTOR, conservando el personal existente', () => {
    const db = bdVacia('0006_consultas_sin_sintomas.sql');
    db.prepare("INSERT INTO staff_user (nombre, token_hash, rol) VALUES ('Admin', ?, 'ADMIN')").run(hashToken('a'));
    migrar(db, undefined, '0007_solicitudes_cita.sql');
    assert.ok(tablas(db).includes('solicitud_cita'));
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM staff_user').get() as { n: number }).n, 1);
    db.prepare("INSERT INTO staff_user (nombre, token_hash, rol) VALUES ('G', ?, 'GESTOR')").run(hashToken('g'));
    assert.throws(() => db.prepare("INSERT INTO staff_user (nombre, token_hash, rol) VALUES ('Z', 'z', 'MEDICO')").run());
    db.prepare("INSERT INTO paciente (nombre) VALUES ('P')").run();
    assert.throws(() =>
      db.prepare("INSERT INTO solicitud_cita (paciente_id, telefono_contacto, estado) VALUES (1, '6', 'RESERVADA')").run(),
    );
  });

  it('§7 (0008): referencias a SINA y MyCare', () => {
    const db = bdVacia('0008_integraciones.sql');
    assert.ok(columnas(db, 'cita').includes('sina_ref'));
    assert.ok(columnas(db, 'solicitud_cita').includes('mycare_ref'));
  });

  it('§8 (0009): tipo de pago sin precios', () => {
    const db = bdVacia('0009_seguros.sql');
    for (const t of ['solicitud_cita', 'cita']) {
      const c = columnas(db, t);
      assert.ok(c.includes('tipo_pago') && c.includes('aseguradora'), t);
      assert.ok(!c.some((col) => /precio|importe/.test(col)), t);
    }
  });

  it('§9 (0010): tabla HealthContent', () => {
    const db = bdVacia('0010_health_content.sql');
    const c = columnas(db, 'health_content');
    for (const col of ['titulo', 'tipo', 'url', 'especialidad_id', 'resumen']) assert.ok(c.includes(col), col);
  });

  it('§10 (0011): idioma del paciente y de la solicitud', () => {
    const db = bdVacia('0011_idioma.sql');
    assert.ok(columnas(db, 'paciente').includes('idioma'));
    assert.ok(columnas(db, 'solicitud_cita').includes('idioma'));
  });

  it('§11 (0012): pendientes con el hospital', () => {
    const db = bdVacia('0012_pendientes_hospital.sql');
    assert.ok(tablas(db).includes('pendiente_hospital'));
    assert.ok(columnas(db, 'especialidad').includes('pendiente_confirmar'));
  });

  it('0013: consentimiento RGPD y código de seguimiento único', () => {
    const db = bdVacia('0013_privacidad_y_seguimiento.sql');
    for (const t of ['solicitud_cita', 'cita', 'consulta_especial']) {
      const c = columnas(db, t);
      assert.ok(c.includes('consentimiento_en') && c.includes('codigo_seguimiento'), t);
    }
    db.prepare("INSERT INTO paciente (nombre) VALUES ('P')").run();
    const ins = db.prepare("INSERT INTO solicitud_cita (paciente_id, telefono_contacto, codigo_seguimiento) VALUES (1, '6', 'abc')");
    ins.run();
    assert.throws(() => ins.run());
  });

  it('una migración que falla no deja cambios a medias', () => {
    const db = bdVacia();
    assert.throws(() => migrar(db, join(__dirname, 'migraciones-rotas')), /9001_rota/);
    assert.ok(!tablas(db).includes('tabla_que_no_debe_quedar'));
    assert.ok(!migracionesAplicadas(db).includes('9001_rota.sql'));
  });
});
