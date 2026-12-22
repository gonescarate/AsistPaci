import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  edadEnMeses,
  esMenor,
  especialidadPorDefectoMenor,
  parsearFechaNacimiento,
  responsableObligatorio,
} from '../../src/logica/menores';
import { elegirSubespecialidad, UNIDAD_MEMORIA } from '../../src/logica/subespecialidades';

const HOY = new Date('2026-12-22T12:00:00Z');

describe('Menores y responsables (§4)', () => {
  it('lee fechas en formato español e ISO y rechaza las imposibles o futuras', () => {
    assert.equal(parsearFechaNacimiento('05/03/2020', HOY)?.toISOString().slice(0, 10), '2020-03-05');
    assert.equal(parsearFechaNacimiento('2020-03-05', HOY)?.toISOString().slice(0, 10), '2020-03-05');
    assert.equal(parsearFechaNacimiento('31/02/2020', HOY), null);
    assert.equal(parsearFechaNacimiento('01/01/2030', HOY), null);
    assert.equal(parsearFechaNacimiento('ayer', HOY), null);
  });

  it('calcula la edad en meses', () => {
    assert.equal(edadEnMeses(parsearFechaNacimiento('22/10/2026', HOY)!, HOY), 2);
    assert.equal(edadEnMeses(parsearFechaNacimiento('23/10/2026', HOY)!, HOY), 1);
    assert.equal(edadEnMeses(parsearFechaNacimiento('22/12/2008', HOY)!, HOY), 216);
  });

  it('menor de 18 años necesita responsable', () => {
    assert.ok(esMenor(215));
    assert.ok(!esMenor(216));
    assert.ok(responsableObligatorio(100));
    assert.ok(!responsableObligatorio(300));
    assert.ok(!responsableObligatorio(undefined));
  });

  it('especialidad por defecto: Pediatría o Traumatología Infantil', () => {
    assert.deepEqual(especialidadPorDefectoMenor('tiene fiebre y tos'), { especialidad: 'Pediatría', subespecialidad: null });
    assert.equal(especialidadPorDefectoMenor('se torció el tobillo jugando').subespecialidad, 'Traumatología y Cirugía Ortopédica Infantil');
    assert.equal(especialidadPorDefectoMenor('he hurt his knee at football').subespecialidad, 'Traumatología y Cirugía Ortopédica Infantil');
  });
});

describe('Subespecialidades reales (§3)', () => {
  const T = 'Traumatología y Cirugía Ortopédica';
  it('Traumatología por zona', () => {
    assert.equal(elegirSubespecialidad(T, 'me duele la rodilla al bajar escaleras'), 'Rodilla');
    assert.equal(elegirSubespecialidad(T, 'dolor de cadera'), 'Cadera');
    assert.equal(elegirSubespecialidad(T, 'no puedo levantar el hombro'), 'Hombro y Codo');
    assert.equal(elegirSubespecialidad(T, 'hormigueo en la mano por la noche, túnel carpiano'), 'Mano y Muñeca');
    assert.equal(elegirSubespecialidad(T, 'tengo un juanete en el pie'), 'Pie y Tobillo');
    assert.equal(elegirSubespecialidad(T, 'my knee hurts'), 'Rodilla');
    assert.equal(elegirSubespecialidad(T, 'rodilla', true), 'Traumatología y Cirugía Ortopédica Infantil');
  });

  it('ORL: oído frente a nariz y voz', () => {
    assert.equal(elegirSubespecialidad('Otorrinolaringología', 'tengo vértigo y un pitido en el oído'), 'Otología, Otoneurología y Otoneurocirugía');
    assert.equal(elegirSubespecialidad('Otorrinolaringología', 'estoy afónico desde hace un mes'), 'Rinología, Laringología y Voz');
    assert.equal(elegirSubespecialidad('Otorrinolaringología', 'my voice is hoarse'), 'Rinología, Laringología y Voz');
  });

  it('Psiquiatría: TDAH frente a depresión', () => {
    assert.equal(elegirSubespecialidad('Psiquiatría', 'creo que tengo TDAH'), 'Trastornos de Conducta y TDAH');
    assert.equal(elegirSubespecialidad('Psiquiatría', 'tengo depresión'), 'Trastornos Depresivos y Bipolares');
  });

  it('Neurología: memoria; Dermatología: Dermacue solo si se pide', () => {
    assert.equal(elegirSubespecialidad('Neurología', 'mi madre se olvida de las cosas'), UNIDAD_MEMORIA);
    assert.equal(elegirSubespecialidad('Dermatología y Venereología', 'tengo un lunar'), null);
    assert.equal(elegirSubespecialidad('Dermatología y Venereología', 'quiero ir a Dermacue'), 'Dermatología Dermacue');
  });
});
