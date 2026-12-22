import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import datos from '../../memorial-datos.json';
import {
  alternativaClinica,
  detectarInformePrevio,
  detectarSegundaOpinion,
  validarRecomendacion,
  type AccesoDesdeApp,
  type EspecialidadDerivable,
} from '../../src/logica/derivacion';

const CATALOGO: EspecialidadDerivable[] = datos.especialidades.map((e) => ({
  nombre: e.nombre,
  acceso: e.accesoDesdeApp as AccesoDesdeApp,
}));
const esp = (n: string) => CATALOGO.find((e) => e.nombre === n)!;

describe('Detección de informe previo y segunda opinión', () => {
  it('reconoce diagnósticos e indicaciones de cirugía', () => {
    assert.ok(detectarInformePrevio('Me han diagnosticado un cáncer de colon'));
    assert.ok(detectarInformePrevio('Me han dicho que me tienen que operar del corazón'));
    assert.ok(detectarInformePrevio('I was diagnosed with lung cancer last month'));
    assert.ok(detectarInformePrevio('My cardiologist told me I need surgery'));
    assert.ok(!detectarInformePrevio('Me duele la espalda desde hace un mes'));
  });

  it('reconoce la segunda opinión', () => {
    assert.ok(detectarSegundaOpinion('Quiero una segunda opinión'));
    assert.ok(detectarSegundaOpinion('I would like a second opinion'));
  });
});

describe('Reglas de derivación (§3)', () => {
  it('DIRECTO se recomienda tal cual', () => {
    const r = validarRecomendacion(esp('Cardiología'), null, { texto: 'palpitaciones' }, CATALOGO);
    assert.deepEqual(r, { permitida: true, especialidad: 'Cardiología', subespecialidad: null, ajustada: false });
  });

  it('nunca Neurocirugía para un dolor de espalda sin informe → Traumatología', () => {
    const r = validarRecomendacion(esp('Neurocirugía'), null, { texto: 'Me duele mucho la espalda, la zona lumbar' }, CATALOGO);
    assert.ok(r.permitida);
    assert.equal(r.especialidad, 'Traumatología y Cirugía Ortopédica');
    assert.equal(r.ajustada, true);
  });

  it('dolor torácico no urgente → Cardiología, no Cirugía Cardíaca', () => {
    const r = validarRecomendacion(esp('Cirugía Cardíaca'), null, { texto: 'Noto molestias en el pecho al hacer ejercicio' }, CATALOGO);
    assert.ok(r.permitida);
    assert.equal(r.especialidad, 'Cardiología');
  });

  it('con diagnóstico previo sí se recomienda la quirúrgica', () => {
    const r = validarRecomendacion(esp('Cirugía Oncológica'), null, { texto: 'Me han diagnosticado un cáncer de colon' }, CATALOGO);
    assert.ok(r.permitida);
    assert.equal(r.especialidad, 'Cirugía Oncológica');
    assert.equal(r.ajustada, false);
  });

  it('con segunda opinión también', () => {
    const r = validarRecomendacion(esp('Neurocirugía'), null, { texto: 'Quiero una segunda opinión sobre mi hernia' }, CATALOGO);
    assert.ok(r.permitida && r.especialidad === 'Neurocirugía');
  });

  it('la IA puede marcar que hay informe aunque no esté en el texto', () => {
    const r = validarRecomendacion(esp('Cirugía Torácica'), null, { texto: 'nódulo', tieneInformePrevio: true }, CATALOGO);
    assert.ok(r.permitida && r.especialidad === 'Cirugía Torácica');
  });

  it('sin informe, Cirugía Torácica → Neumología y Cirugía General → Aparato Digestivo', () => {
    assert.equal(alternativaClinica('Cirugía Torácica', 'tos'), 'Neumología');
    assert.equal(alternativaClinica('Cirugía General y del Aparato Digestivo', 'dolor abdominal'), 'Aparato Digestivo');
    assert.equal(alternativaClinica('Neurocirugía', 'dolores de cabeza'), 'Neurología');
  });

  it('NO_RECOMENDABLE nunca se ofrece como cita', () => {
    for (const n of ['Urgencias', 'Diagnóstico por Imagen', 'Anestesiología y Reanimación', 'Medicina Intensiva',
      'Laboratorio de Análisis Clínicos', 'Radiología Intervencionista']) {
      const r = validarRecomendacion(esp(n), null, { texto: 'quiero una resonancia', tieneInformePrevio: true }, CATALOGO);
      assert.equal(r.permitida, false, n);
    }
  });
});

describe('Derivación en menores (§4)', () => {
  it('un menor va a Pediatría por defecto', () => {
    const r = validarRecomendacion(esp('Medicina Interna'), null, { texto: 'tiene tos y mocos', esMenor: true }, CATALOGO);
    assert.ok(r.permitida);
    assert.equal(r.especialidad, 'Pediatría');
  });

  it('un problema de huesos en un menor va a Traumatología Infantil', () => {
    const r = validarRecomendacion(esp('Neurocirugía'), null, { texto: 'se ha caído y le duele la muñeca', esMenor: true }, CATALOGO);
    assert.ok(r.permitida);
    assert.equal(r.especialidad, 'Traumatología y Cirugía Ortopédica');
    assert.equal(r.subespecialidad, 'Traumatología y Cirugía Ortopédica Infantil');
  });

  it('Traumatología en un menor siempre es la infantil', () => {
    const r = validarRecomendacion(esp('Traumatología y Cirugía Ortopédica'), 'Rodilla', { texto: 'rodilla', esMenor: true }, CATALOGO);
    assert.ok(r.permitida && r.subespecialidad === 'Traumatología y Cirugía Ortopédica Infantil');
  });

  it('otra especialidad solo si el caso lo pide', () => {
    const r = validarRecomendacion(
      esp('Oftalmología'),
      null,
      { texto: 've borroso de un ojo', esMenor: true, justificacionMenor: 'Problema de visión que requiere oftalmólogo' },
      CATALOGO,
    );
    assert.ok(r.permitida && r.especialidad === 'Oftalmología');
  });

  it('a un adulto nunca se le asigna Traumatología Infantil', () => {
    const r = validarRecomendacion(
      esp('Traumatología y Cirugía Ortopédica'),
      'Traumatología y Cirugía Ortopédica Infantil',
      { texto: 'rodilla' },
      CATALOGO,
    );
    assert.ok(r.permitida && r.subespecialidad === null);
  });
});
