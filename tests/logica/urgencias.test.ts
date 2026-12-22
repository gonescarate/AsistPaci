import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { evaluarUrgencia } from '../../src/logica/urgencias';

describe('Urgencias en adultos (§1: 112 primero), español e inglés', () => {
  const vitales = [
    'Tengo un dolor en el pecho muy fuerte que me baja por el brazo',
    'Me ahogo, no puedo respirar',
    'Mi padre se ha desmayado y no responde',
    'De repente tengo la boca torcida y hablo raro',
    'No para de sangrar la herida',
    'Ya no puedo más, quiero morir',
    'I have crushing chest pain and I am sweating',
    "I can't breathe",
    'My wife fainted',
    'Sudden weakness in my left arm and slurred speech',
    'I want to kill myself',
  ];
  for (const t of vitales) {
    it(`112: "${t}"`, () => assert.equal(evaluarUrgencia(t)?.nivel, 'EMERGENCIA_112'));
  }

  it('dolor muy intenso → Urgencias del hospital', () => {
    assert.equal(evaluarUrgencia('Tengo un dolor insoportable en la tripa')?.nivel, 'URGENCIAS_HOSPITAL');
    assert.equal(evaluarUrgencia('This is the worst pain of my life in my belly')?.nivel, 'URGENCIAS_HOSPITAL');
  });

  it('un dolor torácico antiguo y estable no es una emergencia (lo valora Cardiología)', () => {
    assert.equal(evaluarUrgencia('A veces noto un dolor en el pecho al subir escaleras, desde hace meses'), null);
    assert.equal(evaluarUrgencia('Sometimes I get chest pain when climbing stairs, for months now'), null);
  });

  it('las consultas normales no disparan urgencia', () => {
    assert.equal(evaluarUrgencia('Me duele la rodilla al correr desde hace dos semanas'), null);
    assert.equal(evaluarUrgencia('I would like a skin check for a mole'), null);
  });
});

describe('Urgencias pediátricas (§4)', () => {
  it('fiebre en un bebé de menos de 3 meses → Urgencias', () => {
    const r = evaluarUrgencia('Mi bebé tiene fiebre de 38', { edadMeses: 2 });
    assert.equal(r?.nivel, 'URGENCIAS_HOSPITAL');
    assert.match(r!.motivo, /3 meses/);
    assert.equal(evaluarUrgencia('My baby has a fever', { edadMeses: 1 })?.nivel, 'URGENCIAS_HOSPITAL');
  });

  it('la misma fiebre a los 2 años no es una urgencia por sí sola', () => {
    assert.equal(evaluarUrgencia('Mi hijo tiene fiebre de 38 desde ayer', { edadMeses: 24 }), null);
  });

  it('dificultad respiratoria en un niño → 112', () => {
    assert.equal(evaluarUrgencia('Le cuesta respirar y se le hunden las costillas', { edadMeses: 18 })?.nivel, 'EMERGENCIA_112');
    assert.equal(evaluarUrgencia('He is breathing fast and wheezing', { edadMeses: 30 })?.nivel, 'EMERGENCIA_112');
  });

  it('deshidratación → Urgencias', () => {
    assert.equal(evaluarUrgencia('Lleva vomitando todo el día y no moja el pañal', { edadMeses: 10 })?.nivel, 'URGENCIAS_HOSPITAL');
    assert.equal(evaluarUrgencia('No wet diapers since this morning', { edadMeses: 8 })?.nivel, 'URGENCIAS_HOSPITAL');
  });

  it('somnolencia excesiva → Urgencias', () => {
    assert.equal(evaluarUrgencia('Está muy dormido y no se despierta bien', { edadMeses: 40 })?.nivel, 'URGENCIAS_HOSPITAL');
    assert.equal(evaluarUrgencia('She is very drowsy and hard to wake', { edadMeses: 60 })?.nivel, 'URGENCIAS_HOSPITAL');
  });

  it('convulsión → 112', () => {
    assert.equal(evaluarUrgencia('Ha tenido una convulsión con la fiebre', { edadMeses: 20 })?.nivel, 'EMERGENCIA_112');
    assert.equal(evaluarUrgencia('My son had a seizure', { edadMeses: 50 })?.nivel, 'EMERGENCIA_112');
  });

  it('las reglas pediátricas no se aplican a adultos', () => {
    assert.equal(evaluarUrgencia('Estoy muy dormido estos días', { edadMeses: 40 * 12 }), null);
  });
});
