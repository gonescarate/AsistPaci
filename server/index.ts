// Arranque del servidor: abre la base de datos, aplica migraciones, carga datos si está vacía y escucha.
import { leerModoReserva } from '../src/logica/reserva';
import { crearApp } from './api/servidor';
import { AsistenteClaude } from './asistente/claude';
import { AsistenteConRespaldo } from './asistente/local';
import { leerConfig } from './config';
import { abrirBD, migrar } from './db/conexion';
import { sembrarDatosReales, sembrarFicticios } from './db/seed';
import { crearEnviador } from './email/enviador';
import { crearIntegraciones } from './integrations';
import { enviarRecordatorios } from './servicios/agenda';

const config = leerConfig();
const db = abrirBD(process.env.RUTA_BD ?? 'server/datos/mpc.db');
const nuevas = migrar(db);
if (nuevas.length) console.log(`Migraciones aplicadas: ${nuevas.join(', ')}`);

const vacia = (db.prepare('SELECT COUNT(*) AS n FROM profesional').get() as { n: number }).n === 0;
if (vacia) {
  sembrarDatosReales(db);
  // En producción no se cargan pacientes ficticios ni agendas simuladas: los horarios los ponen gestores y médicos.
  if (config.entorno !== 'produccion') sembrarFicticios(db);
  console.log(`Base de datos nueva: datos del hospital${config.entorno !== 'produccion' ? ' y datos ficticios' : ''} cargados.`);
}

const hayClave = Boolean(process.env.ANTHROPIC_API_KEY?.trim());
if (!hayClave) console.warn('AVISO: falta ANTHROPIC_API_KEY en .env. El chat funciona con el asistente básico (sin IA).');

const modoReserva = leerModoReserva(process.env.MODO_RESERVA);
const puerto = Number(process.env.PUERTO ?? 8787);

const { servidor, srv } = crearApp({
  db,
  modoReserva,
  asistente: new AsistenteConRespaldo(hayClave ? new AsistenteClaude() : null),
  integraciones: crearIntegraciones(db),
  carpetaSubidas: process.env.CARPETA_SUBIDAS ?? 'server/datos/subidas',
  email: crearEnviador(),
  config,
});

servidor.listen(puerto, () => {
  console.log(`Servidor de MPC Hospital en http://localhost:${puerto} (modo de reserva: ${modoReserva}, entorno: ${config.entorno})`);
});

// Tarea programada: recordatorio por email 24 h antes de cada cita (cada 10 minutos).
const tarea = setInterval(() => {
  enviarRecordatorios(srv, new Date()).then((n) => n && console.log(`Recordatorios enviados: ${n}`), (e) => console.error('Recordatorios:', (e as Error).message));
}, 10 * 60 * 1000);
// No impide que el proceso termine (en Node; en los tipos del navegador no existe).
(tarea as unknown as { unref?: () => void }).unref?.();
