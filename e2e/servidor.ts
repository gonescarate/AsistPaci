// Servidor de la API para las pruebas de extremo a extremo (BLOQUE 10): base de datos nueva en una carpeta temporal,
// asistente básico (sin IA de pago), emails en memoria (se leen en /dev/emails) y personal de prueba.
// El reloj empieza el lunes 11/01/2027 a las 07:00 de Madrid para que haya huecos "hoy" y la cita salga en "Hoy" del médico.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearApp } from '../server/api/servidor';
import { AsistenteLocal } from '../server/asistente/local';
import { leerConfig } from '../server/config';
import { abrirBD, migrar } from '../server/db/conexion';
import { sembrarDatosReales, sembrarFicticios } from '../server/db/seed';
import { EnviadorConsola } from '../server/email/enviador';
import { crearIntegraciones } from '../server/integrations';
import { personalDemo } from '../server/servicios/demo';

export const PUERTO_API = 8790;
export const PUERTO_WEB = 8091;
const INICIO = new Date('2027-01-11T06:00:00Z').getTime();
const arranque = Date.now();
const reloj = () => new Date(INICIO + (Date.now() - arranque));

const carpeta = mkdtempSync(join(tmpdir(), 'mpc-e2e-'));
const db = abrirBD(join(carpeta, 'e2e.db'));
migrar(db);
sembrarDatosReales(db);
sembrarFicticios(db);

const { servidor, srv } = crearApp({
  db,
  modoReserva: 'SOLICITUD',
  asistente: new AsistenteLocal(),
  integraciones: crearIntegraciones(db),
  carpetaSubidas: join(carpeta, 'subidas'),
  email: new EnviadorConsola(true),
  config: leerConfig({ ENTORNO: 'desarrollo', ORIGENES_PERMITIDOS: `http://localhost:${PUERTO_WEB}`, URL_APP: `http://localhost:${PUERTO_WEB}` }),
  reloj,
});
personalDemo(srv, 'e2e.hospital.test');
servidor.listen(PUERTO_API, () => console.log(`API de pruebas E2E en http://localhost:${PUERTO_API}`));
