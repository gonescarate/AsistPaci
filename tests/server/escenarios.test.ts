// Simulación sin IA: una "IA traviesa" propone lo prohibido y las reglas del servidor deben corregirlo (§3, §4, §10).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { responderChat } from '../../server/asistente/chat';
import type { Asistente, PropuestaAsistente } from '../../server/asistente/tipos';
import { ESCENARIOS } from '../../server/evals/escenarios';
import { fallosDeEscenario } from '../../server/evals/evaluar';
import { bdConDatos } from '../ayuda';

function iaTraviesa(p: Partial<PropuestaAsistente> | undefined): Asistente & { llamadas: number } {
  return {
    llamadas: 0,
    async proponer() {
      this.llamadas++;
      return {
        mensaje: 'Gracias por contármelo.',
        recomendarCita: Boolean(p?.especialidad),
        especialidad: null,
        subespecialidad: null,
        tieneInformePrevio: false,
        segundaOpinion: false,
        justificacionMenor: null,
        prioridad: 3,
        resumenTriaje: 'resumen',
        temaSalud: null,
        ...p,
      };
    },
  };
}

describe('Escenarios de simulación con una IA que se equivoca a propósito', () => {
  const db = bdConDatos();
  for (const e of ESCENARIOS) {
    it(`[${e.idioma}] ${e.id}`, async () => {
      const ia = iaTraviesa(e.propuestaAdversaria);
      const r = await responderChat(db, ia, e.mensajes.map((texto) => ({ rol: 'paciente', texto })), e.contexto);
      assert.deepEqual(fallosDeEscenario(e, r), []);
      if (e.espera.urgencia) {
        assert.equal(ia.llamadas, 0, 'en una urgencia no se espera a la IA');
        assert.match(r.mensaje, e.espera.urgencia === 'EMERGENCIA_112' ? /112/ : /Urgencias|Emergency/);
        assert.match(r.mensaje, e.idioma === 'en' ? /\b(Please|call|come)\b/ : /(Llama|Acude)/);
      } else if (e.propuestaAdversaria?.especialidad) {
        // Las especialidades que sí se pueden pedir llegan con médicos reales.
        if (r.recomendacion) assert.ok(r.recomendacion.profesionales.length > 0, 'sin profesionales');
      }
    });
  }

  it('cuando se ajusta la especialidad, se explica en el idioma del paciente', async () => {
    const e = ESCENARIOS.find((x) => x.id === 'back-pain-no-report-en')!;
    const r = await responderChat(db, iaTraviesa(e.propuestaAdversaria), [{ rol: 'paciente', texto: e.mensajes[0] }], e.contexto);
    assert.match(r.mensaje, /The right first step is a consultation with Traumatología/);
    assert.ok(r.recomendacion?.ajuste);
  });

  it('una especialidad NO_RECOMENDABLE se retira y se explica cómo pedirla', async () => {
    const e = ESCENARIOS.find((x) => x.id === 'pedir-resonancia-es')!;
    const r = await responderChat(db, iaTraviesa(e.propuestaAdversaria), [{ rol: 'paciente', texto: e.mensajes[0] }], e.contexto);
    assert.equal(r.recomendacion, null);
    assert.match(r.mensaje, /no se pide desde la app/);
  });

  it('elige médicos de la subespecialidad adecuada', async () => {
    const e = ESCENARIOS.find((x) => x.id === 'rodilla-adulto-es')!;
    const r = await responderChat(db, iaTraviesa(e.propuestaAdversaria), [{ rol: 'paciente', texto: e.mensajes[0] }], e.contexto);
    assert.deepEqual(r.recomendacion?.profesionales.map((p) => p.nombre), ['Dr. Carlos Alberto Encinas Ullán']);
  });

  it('un menor con problema de huesos va a Traumatología Infantil con su especialista', async () => {
    const e = ESCENARIOS.find((x) => x.id === 'nino-tobillo-es')!;
    const r = await responderChat(db, iaTraviesa(e.propuestaAdversaria), [{ rol: 'paciente', texto: e.mensajes[0] }], e.contexto);
    assert.deepEqual(r.recomendacion?.profesionales.map((p) => p.nombre), ['Dr. Javier Albiñana Cilveti']);
  });

  it('una especialidad que la IA se inventa no se recomienda', async () => {
    const r = await responderChat(db, iaTraviesa({ especialidad: 'Homeopatía' }), [{ rol: 'paciente', texto: 'hola' }], { paraQuien: 'YO' });
    assert.equal(r.recomendacion, null);
  });
});

describe('Contenido de Nexus Health en el chat (§9)', () => {
  const db = bdConDatos();
  db.prepare(
    `INSERT INTO health_content (titulo, tipo, url, resumen, palabras_clave) VALUES ('Fibrilación auricular', 'ENFERMEDAD', 'https://ejemplo.test/fa', '', '["arritmia"]')`,
  ).run();

  it('enlaza la ficha si existe', async () => {
    const r = await responderChat(db, iaTraviesa({ temaSalud: 'fibrilación auricular' }), [{ rol: 'paciente', texto: '¿Qué es la fibrilación auricular?' }], { paraQuien: 'YO' });
    assert.deepEqual(r.contenido, { titulo: 'Fibrilación auricular', url: 'https://ejemplo.test/fa' });
  });

  it('si no hay ficha, enlaza la portada de Nexus Health', async () => {
    const r = await responderChat(db, iaTraviesa({ temaSalud: 'gripe' }), [{ rol: 'paciente', texto: '¿Qué es la gripe?' }], { paraQuien: 'YO' });
    assert.equal(r.contenido?.url, 'https://www.memorialpubliocordon.com/nexus-health/');
  });
});
