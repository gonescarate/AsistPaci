// Datos de demostración para enseñar la app al hospital (BLOQUE 10). Todo es ficticio y queda marcado como SIMULADO.
// Uso: npm run demo   (después: npm run servidor y npm run web)
import { crearServicios } from '../api/servicios';
import { AsistenteLocal } from '../asistente/local';
import { leerConfig } from '../config';
import { abrirBD, migrar } from '../db/conexion';
import { sembrarDatosReales, sembrarFicticios } from '../db/seed';
import { crearEnviador } from '../email/enviador';
import { crearIntegraciones } from '../integrations';
import { CLAVE_DEMO, cargarDemo } from '../servicios/demo';

async function main() {
  const config = leerConfig();
  if (config.entorno === 'produccion') {
    console.error('La demo no se puede cargar en producción: crea cuentas y contraseñas de prueba.');
    process.exit(1);
  }
  const db = abrirBD(process.env.RUTA_BD ?? 'server/datos/mpc.db');
  migrar(db);
  if ((db.prepare('SELECT COUNT(*) AS n FROM profesional').get() as { n: number }).n === 0) sembrarDatosReales(db);
  sembrarFicticios(db);
  const srv = crearServicios({
    db, modoReserva: 'SOLICITUD', asistente: new AsistenteLocal(), integraciones: crearIntegraciones(db),
    carpetaSubidas: 'server/datos/subidas', email: crearEnviador(), config,
  });
  const { personal, pacientes, creado } = await cargarDemo(srv);
  const web = process.env.URL_APP ?? 'http://localhost:8081';
  const api = `http://localhost:${process.env.PUERTO ?? 8787}`;

  console.log(creado ? '\n✔ Datos de demostración cargados (todo ficticio, marcado como SIMULADO).' : '\n✔ Los datos de demostración ya estaban cargados.');
  console.log('\nArranca la app:  npm run servidor   y en otra ventana   npm run web');
  console.log(`\nACCESOS DEL PERSONAL (contraseña para todos: ${CLAVE_DEMO})`);
  for (const p of personal) {
    const zona = p.rol === 'MEDICO' ? `${web}/medico` : `${web}/staff`;
    console.log(`  ${p.rol.padEnd(7)} ${p.email.padEnd(32)} → ${zona}   (${p.nombre})`);
  }
  console.log(`\nPACIENTES (entran con su email en ${web}/entrar)`);
  for (const p of pacientes) console.log(`  ${p.email.padEnd(32)} ${p.nombre}`);
  console.log(`\nLos códigos de 6 cifras (personal y pacientes) se ven en la consola del servidor o en ${api}/dev/emails?para=EMAIL`);
  console.log('El médico de demo tiene citas esta semana (y hoy, si queda hueco); la gestora tiene una solicitud pendiente.\n');
  db.close();
}

main().catch((e) => {
  console.error('No se pudo cargar la demo:', (e as Error).message);
  process.exit(1);
});
