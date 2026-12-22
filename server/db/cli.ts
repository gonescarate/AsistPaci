// Uso: npm run migrar  |  npm run seed
import { abrirBD, migrar } from './conexion';
import { sembrarDatosReales, sembrarFicticios } from './seed';

const db = abrirBD(process.env.RUTA_BD ?? 'server/datos/mpc.db');
const orden = process.argv[2];

const nuevas = migrar(db);
console.log(nuevas.length ? `Migraciones aplicadas: ${nuevas.join(', ')}` : 'La base de datos ya estaba al día.');

if (orden === 'seed') {
  sembrarDatosReales(db);
  sembrarFicticios(db, { tokenGestor: process.env.TOKEN_GESTOR_DEMO, tokenAdmin: process.env.TOKEN_ADMIN_DEMO });
  console.log('Datos del hospital y datos ficticios cargados.');
}
db.close();
