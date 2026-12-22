// BLOQUE 6 — Accesibilidad básica: contraste de los colores del tema (WCAG AA), etiquetas en botones y campos,
// y tamaño de letra ajustable.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { ESCALA_LETRA, escalar } from '../../src/logica/accesibilidad';
import { AA_GRANDE, AA_NORMAL, contraste } from '../../src/logica/contraste';
import { color } from '../../src/tema';
import { etiquetas } from './etiquetas';

const SRC = join(__dirname, '..', '..', 'src');
type Color = keyof typeof color;

// Texto sobre fondo, tal y como se usan en la app.
const PARES: [Color, Color, number][] = [
  ['tinta', 'blanco', AA_NORMAL], ['tinta', 'arena', AA_NORMAL],
  ['texto', 'blanco', AA_NORMAL], ['texto', 'arena', AA_NORMAL], ['texto', 'crema', AA_NORMAL],
  ['apagado', 'blanco', AA_NORMAL], ['apagado', 'arena', AA_NORMAL], ['apagado', 'crema', AA_NORMAL],
  ['granate', 'blanco', AA_NORMAL], ['granate', 'arena', AA_NORMAL], ['granate', 'granateSuave', AA_NORMAL],
  ['blanco', 'granate', AA_NORMAL], ['blanco', 'granateOscuro', AA_NORMAL], ['blanco', 'peligro', AA_NORMAL],
  ['granateVivo', 'blanco', AA_NORMAL], ['granateVivo', 'arena', AA_NORMAL],
  ['granateOscuro', 'granateSuave', AA_NORMAL], ['aviso', 'avisoSuave', AA_NORMAL],
  ['peligro', 'peligroSuave', AA_NORMAL], ['ok', 'okSuave', AA_NORMAL], ['ok', 'blanco', AA_NORMAL],
  ['peligro', 'blanco', AA_NORMAL],
  // Bordes de campos y casillas (componentes de interfaz: 3:1).
  ['apagado', 'blanco', AA_GRANDE],
];

describe('Accesibilidad', () => {
  it('contraste WCAG AA de los colores del tema', () => {
    for (const [texto, fondo, minimo] of PARES) {
      const r = contraste(color[texto], color[fondo]);
      assert.ok(r >= minimo, `${texto} sobre ${fondo}: ${r.toFixed(2)} < ${minimo}`);
    }
  });

  it('el cálculo de contraste coincide con valores conocidos', () => {
    assert.equal(contraste('#000000', '#FFFFFF').toFixed(1), '21.0');
    assert.equal(contraste('#FFFFFF', '#FFFFFF'), 1);
  });

  it('todos los botones (Pressable) tienen rol de accesibilidad y algo que leer', () => {
    const fallos = etiquetas(SRC, 'Pressable').filter((e) => {
      const rol = /accessibilityRole/.test(e.atributos);
      const lectura = /accessibilityLabel/.test(e.atributos) || /<Text\b|<Texto\b|<Aviso\b|\{titulo\}|\{contenido\}|\{children\}/.test(e.hijos);
      return !rol || !lectura;
    });
    assert.deepEqual(fallos.map((f) => `${f.archivo}:${f.linea}`), []);
  });

  it('todos los campos de texto tienen etiqueta de accesibilidad', () => {
    const fallos = etiquetas(SRC, 'TextInput').filter((e) => !/accessibilityLabel|\.\.\.props/.test(e.atributos));
    assert.deepEqual(fallos.map((f) => `${f.archivo}:${f.linea}`), []);
  });

  it('el tamaño de letra crece de normal a grande y a muy grande', () => {
    assert.ok(ESCALA_LETRA.normal < ESCALA_LETRA.grande && ESCALA_LETRA.grande < ESCALA_LETRA.muy_grande);
    const base = { fontSize: 18, lineHeight: 26, color: '#000' };
    assert.equal(escalar(base, ESCALA_LETRA.normal), base);
    assert.deepEqual(escalar(base, ESCALA_LETRA.muy_grande), { fontSize: 23, lineHeight: 34, color: '#000' });
    assert.ok(escalar(base, ESCALA_LETRA.grande).fontSize >= 20);
  });
});
