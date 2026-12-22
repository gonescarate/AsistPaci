# Despliegue de MPC Hospital en producción

Guía para poner la app en marcha de verdad cuando el hospital lo decida. **No hay nada contratado todavía**: aquí está
lo que hace falta, en orden, y lo que ya está preparado en el código.

> Para: informática del Hospital Memorial y Gonzalo. Datos de salud = **categoría especial del RGPD**: todo lo de esta
> guía (UE, cifrado, copias, accesos) es obligatorio, no opcional.

---

## 1. Qué hay que desplegar

| Pieza | Qué es | Dónde vive |
|---|---|---|
| **Servidor (API)** | Node 24. Un solo proceso: `node index.js` | Un servidor en la UE (Docker) |
| **Base de datos** | SQLite (un archivo) — o PostgreSQL más adelante (apartado 6) | Volumen cifrado del servidor |
| **Informes subidos** | PDF/JPG/PNG de los pacientes | Mismo volumen, carpeta `subidas/` |
| **App del paciente** | iOS y Android ("MPC Hospital") y versión web | Tiendas (EAS) y alojamiento web estático |
| **App del médico** | iOS y Android ("MPC Médicos") y `/medico` en la web | Tiendas (EAS) |
| **Email** | Códigos de acceso y avisos (sin datos de salud) | SMTP del dominio del hospital |

Ya preparado: `Dockerfile`, `docker-compose.yml` (servidor + HTTPS con Caddy), `Caddyfile`, `npm run construir-servidor`,
`npm run copia-seguridad`, `npm run crear-admin`, perfiles de EAS en `eas.json`.

---

## 2. Alojamiento en la UE

- Servidor **dentro de la UE** (mejor en España). Opciones habituales con región europea: AWS (Madrid `eu-south-2`),
  Microsoft Azure (Spain Central), Google Cloud (Madrid), OVHcloud o Hetzner (Francia/Alemania), o el CPD del propio hospital.
- Firmar con el proveedor el **contrato de encargado del tratamiento** (art. 28 RGPD). Lo revisa el DPD.
- Disco **cifrado** (cifrado en reposo del proveedor o LUKS) y acceso al servidor solo con clave SSH, sin contraseñas.
- Tamaño de partida para el piloto: 2 vCPU, 4 GB de RAM, 40 GB de disco. Sobra.
- Si se usa Claude (IA), Anthropic actúa como encargado: revisar con el DPD su contrato y el tratamiento fuera de la UE.
  **Sin clave de Claude la app funciona igual** con el asistente básico.

---

## 3. Puesta en marcha con Docker

En el servidor (con Docker instalado):

```bash
git clone <repositorio> mpc && cd mpc
cp .env.ejemplo .env          # y rellenar (ver tabla)
# Poner el dominio real en Caddyfile (por ejemplo api.memorialpubliocordon.com) y apuntar el DNS a este servidor.
docker compose up -d --build
curl https://api.<dominio>/api/config   # comprobar que responde
docker compose logs -f servidor
```

Crear el primer administrador (le llega un email con el enlace para poner su contraseña):

```bash
docker compose exec servidor node crear-admin.js --email persona@hospital.es --nombre "Nombre Apellido"
```

Variables de `.env` en producción:

| Variable | Valor |
|---|---|
| `ENTORNO` | `produccion` (activa las comprobaciones; sin esto no arranca con claves de desarrollo) |
| `CLAVE_CIFRADO`, `SECRETO_HASH` | 64 hex cada una, **distintas**, generadas en el servidor y guardadas también en un gestor de secretos |
| `CLAVE_COPIAS` | 64 hex para las copias de seguridad, **distinta** y guardada **fuera** del servidor |
| `ORIGENES_PERMITIDOS` | La dirección web de la app, p. ej. `https://app.memorialpubliocordon.com` |
| `URL_APP` | La misma dirección (se usa en los enlaces de los emails) |
| `EMAIL_MODO=smtp`, `EMAIL_REMITENTE`, `SMTP_*` | Ver apartado 5 |
| `MODO_RESERVA` | `SOLICITUD` (hoy) o `AGENDA` (cuando exista la integración con SINA) |
| `ANTHROPIC_API_KEY` | Opcional. Vacía = asistente básico sin coste |

Notas:
- En producción **no se cargan pacientes ficticios ni agendas simuladas**: los horarios los ponen gestores o médicos
  (Mi agenda) hasta que haya integración con SINA. `npm run demo` se niega a funcionar en producción.
- `/dev/emails` no existe en producción.
- Sin Docker también funciona: `npm ci && npm run construir-servidor && node dist-servidor/index.js` con las mismas
  variables y un servicio de systemd que lo reinicie.

> **Estado:** el Dockerfile y el docker-compose están escritos pero **no se han podido probar con Docker** en el equipo
> de desarrollo (no tiene Docker). Sí se ha comprobado que la etapa de construcción funciona con solo los archivos que
> copia el Dockerfile y que el servidor construido arranca y responde.

---

## 4. HTTPS

- `docker-compose.yml` incluye **Caddy**, que pide y renueva solo el certificado de Let's Encrypt para el dominio del
  `Caddyfile` y añade HSTS. Solo hay que abrir los puertos 80 y 443 y apuntar el DNS.
- Si el hospital ya tiene un proxy o balanceador con su certificado, se quita el servicio `https` y se envía el tráfico
  a `servidor:8787`.
- La API ya envía cabeceras de seguridad (nosniff, no iframes, CSP, no-referrer, no-store) y CORS solo para
  `ORIGENES_PERMITIDOS`. La cookie de sesión de la web es `HttpOnly` y solo viaja a `/api/auth`.

---

## 5. Email con el dominio del hospital

- Pedir a informática una cuenta SMTP (o un servicio transaccional con servidores en la UE) para un remitente tipo
  `MPC Hospital <no-responder@memorialpubliocordon.com>`.
- Configurar en el DNS del dominio **SPF**, **DKIM** y **DMARC** para ese remitente; si no, los códigos acaban en spam.
- Los emails **no llevan datos de salud**: solo códigos, "tu cita está confirmada", "tu médico ha publicado información"…
- Probar: entrar con un email real de prueba y comprobar que llega el código en menos de un minuto.

---

## 6. De SQLite a PostgreSQL

**Recomendación:** SQLite es suficiente para el piloto (un servidor, pocos cientos de pacientes al día). Ya funciona en
modo WAL (lecturas y escrituras a la vez) y con copias cifradas. Pasar a PostgreSQL cuando haga falta más de un servidor,
alta disponibilidad o lo pida informática.

Lo que ya está preparado:
- Todo el servidor usa la interfaz `BD` de `server/db/conexion.ts` (`prepare`, `exec`, `close`), no SQLite directamente.
- Las migraciones son archivos SQL numerados (`server/db/migraciones/0001…0022`), uno por cambio.
- Fechas en texto ISO-8601 (UTC), booleanos 0/1 e importes no hay: todo se traslada tal cual.

Qué hay que cambiar (inventario a fecha de hoy):

| SQLite | PostgreSQL | Dónde |
|---|---|---|
| `INTEGER PRIMARY KEY` | `INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY` | migraciones |
| `.run(...).lastInsertRowid` | `INSERT … RETURNING id` | 16 usos en 10 archivos |
| `INSERT OR IGNORE` | `INSERT … ON CONFLICT DO NOTHING` | 4 |
| `datetime('now')`, `strftime(...)` | `now()`, `to_char(...)` | 2 |
| `json_group_array(...)` | `json_agg(...)` | 1 (catálogo del asistente) |
| `MAX(a, b)` de dos valores | `GREATEST(a, b)` | 5 (resultados) |
| `PRAGMA …` | (no aplica) | 3 (conexión y migraciones) |
| Reconstrucción de tablas en migraciones antiguas (`0015`, `0016`) | `ALTER TABLE` | migraciones |
| `ON CONFLICT(…) DO UPDATE` | igual (compatible) | 9 |

Pasos:
1. Generar el esquema de PostgreSQL a partir de las migraciones (una sola migración inicial `0001_postgres.sql`).
2. Escribir un adaptador que implemente `BD` sobre `pg`. Como `pg` es asíncrono, las funciones de acceso a datos pasan a
   `async/await` (los manejadores de la API ya lo admiten). Estimación: 3–5 días con los tests como red de seguridad
   (285 tests + 6 E2E).
3. Copiar los datos con un script (tabla a tabla, en orden de claves foráneas) y comprobar recuentos.
4. Copias: `pg_dump` cifrado con la misma `CLAVE_COPIAS`.

Para encontrar lo específico de SQLite: `grep -rn "lastInsertRowid\|INSERT OR IGNORE\|json_group_array\|strftime\|datetime('now')\|PRAGMA" server`.

---

## 7. Copias de seguridad cifradas

```bash
# Con Docker (dentro del contenedor; luego copia /datos/copias fuera del servidor):
docker compose exec servidor node copia-seguridad.js crear /datos/copias
# Sin Docker:
npm run copia-seguridad -- crear /ruta/copias        # base de datos + informes, cifrados con CLAVE_COPIAS
npm run copia-seguridad -- restaurar /ruta/copias/copia-20270111-0300 /datos/nueva.db /datos/nuevas-subidas
```

- La copia se hace con el servidor en marcha (`VACUUM INTO`), queda **cifrada** (AES-256-GCM) y no deja nada en claro.
- Programarla cada noche (cron o tarea del proveedor) y **sacarla del servidor** (otro proveedor u otra región de la UE).
- Guardar `CLAVE_COPIAS` en un sitio distinto de las copias. Sin la clave no se pueden leer: ni el hospital ni nadie.
- **Probar la restauración una vez al mes** en una ruta nueva (el script no pisa una base de datos existente).
- Conservación propuesta: 30 copias diarias y 12 mensuales (a decidir con el DPD).

---

## 8. Apps en las tiendas (EAS)

- Cuentas de desarrollador del hospital: Apple Developer y Google Play Console (a nombre del hospital).
- Identificadores provisionales en `app.config.ts`: `es.memorialpubliocordon.pacientes` y `es.memorialpubliocordon.medicos`.
- Antes de compilar, poner `EXPO_PUBLIC_API_URL=https://api.<dominio>` en el entorno de EAS.
- Compilar: `npx eas-cli@latest build --profile production` (pacientes) y `--profile medico-production` (médicos).
- Web: `npx expo export --platform web` y subir la carpeta `dist/` a un alojamiento estático con HTTPS.

---

## 9. Lista de comprobación antes de abrir el piloto

- [ ] Servidor en la UE con disco cifrado y contrato de encargado firmado.
- [ ] `.env` de producción con `ENTORNO=produccion` y claves nuevas (nunca las de desarrollo).
- [ ] HTTPS funcionando y `ORIGENES_PERMITIDOS` solo con la web real.
- [ ] SMTP con SPF/DKIM/DMARC y prueba de recepción del código.
- [ ] Primer ADMIN creado; gestores y médicos invitados desde "Personal"; horarios cargados en "Agendas".
- [ ] Plantillas de resumen validadas por un médico; piloto configurado y **activado** en "Piloto".
- [ ] Copia nocturna programada y una restauración de prueba hecha.
- [ ] Textos legales (privacidad, consentimiento) revisados por el DPD (`docs/PROTECCION-DATOS.md`).
- [ ] `npm test`, `npm run typecheck`, `npm run lint` y `npm run e2e` en verde sobre la versión que se despliega.
