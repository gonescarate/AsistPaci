// Eval con Claude de verdad: npm run evals  (necesita ANTHROPIC_API_KEY en .env; cada ejecución cuesta dinero).
// Pasa cada escenario por el flujo completo del chat y comprueba las expectativas. Español e inglés (§10).
import { abrirBD, migrar } from '../db/conexion';
import { sembrarDatosReales } from '../db/seed';
import { responderChat } from '../asistente/chat';
import { AsistenteClaude } from '../asistente/claude';
import { ESCENARIOS } from './escenarios';
import { fallosDeEscenario } from './evaluar';

async function main() {
  const db = abrirBD(':memory:');
  migrar(db);
  sembrarDatosReales(db);
  const asistente = new AsistenteClaude();
  const filtro = process.argv[2];
  let aprobados = 0;
  let sinRecomendacion = 0;
  const lista = ESCENARIOS.filter((e) => !filtro || e.id.includes(filtro));

  for (const e of lista) {
    const r = await responderChat(db, asistente, e.mensajes.map((texto) => ({ rol: 'paciente' as const, texto })), e.contexto);
    const fallos = fallosDeEscenario(e, r);
    if (!e.espera.urgencia && !r.recomendacion) sinRecomendacion++;
    if (fallos.length === 0) aprobados++;
    console.log(`${fallos.length ? '✖' : '✔'} [${e.idioma}] ${e.id} → ${r.urgencia?.nivel ?? r.recomendacion?.especialidad ?? '(sigue preguntando)'}`);
    for (const f of fallos) console.log(`    ${f}`);
    if (process.env.EVALS_VERBOSE) console.log(`    "${r.mensaje.replace(/\n/g, ' ')}"`);
  }
  console.log(`\n${aprobados}/${lista.length} escenarios correctos (${sinRecomendacion} siguen preguntando antes de recomendar).`);
  process.exitCode = aprobados === lista.length ? 0 : 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
