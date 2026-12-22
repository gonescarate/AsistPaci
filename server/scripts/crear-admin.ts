// Crea el primer administrador y le envía (y muestra) el enlace para crear su contraseña.
// Uso: npm run crear-admin -- --email persona@hospital.es --nombre "Nombre Apellido"
import { crearServicios } from '../api/servicios';
import { AsistenteLocal } from '../asistente/local';
import { leerConfig } from '../config';
import { abrirBD, migrar } from '../db/conexion';
import { crearEnviador } from '../email/enviador';
import { crearIntegraciones } from '../integrations';
import { crearPersonal, invitar } from '../servicios/personal';

function argumento(nombre: string): string | undefined {
  const i = process.argv.indexOf(`--${nombre}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const email = argumento('email');
  const nombre = argumento('nombre');
  if (!email || !nombre) {
    console.error('Uso: npm run crear-admin -- --email persona@hospital.es --nombre "Nombre Apellido"');
    process.exit(1);
  }
  const db = abrirBD(process.env.RUTA_BD ?? 'server/datos/mpc.db');
  migrar(db);
  const srv = crearServicios({
    db, modoReserva: 'SOLICITUD', asistente: new AsistenteLocal(), integraciones: crearIntegraciones(db),
    carpetaSubidas: 'server/datos/subidas', email: crearEnviador(), config: leerConfig(),
  });
  const id = crearPersonal(srv, { nombre, email, rol: 'ADMIN' });
  const enlace = await invitar(srv, id);
  console.log(`\nAdministrador creado (${email}). Para crear su contraseña, abre este enlace (caduca en 72 h):\n\n  ${enlace}\n`);
  db.close();
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
