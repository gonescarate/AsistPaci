-- BLOQUE 1: cuentas de paciente con email, sesiones, perfil cifrado, familiares, consentimientos y conversaciones guardadas.

CREATE TABLE cuenta (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  idioma TEXT NOT NULL DEFAULT 'es' CHECK (idioma IN ('es', 'en')),
  creada_en TEXT NOT NULL DEFAULT (datetime('now')),
  eliminada_en TEXT
);

-- Códigos de 6 dígitos para entrar (pacientes) y para el doble factor del personal. Solo se guarda el hash.
CREATE TABLE codigo_acceso (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL,
  proposito TEXT NOT NULL CHECK (proposito IN ('PACIENTE', 'STAFF')),
  codigo_hash TEXT NOT NULL,
  expira_en TEXT NOT NULL,
  intentos INTEGER NOT NULL DEFAULT 0,
  usado_en TEXT,
  creado_en TEXT NOT NULL
);
CREATE INDEX idx_codigo_email ON codigo_acceso(email, proposito, creado_en);

-- Sesiones de pacientes y del personal. Solo se guardan los hashes de los tokens.
CREATE TABLE sesion (
  id INTEGER PRIMARY KEY,
  tipo TEXT NOT NULL CHECK (tipo IN ('PACIENTE', 'STAFF')),
  cuenta_id INTEGER REFERENCES cuenta(id),
  staff_id INTEGER,
  acceso_hash TEXT NOT NULL UNIQUE,
  acceso_expira TEXT NOT NULL,
  renovacion_hash TEXT UNIQUE,
  renovacion_expira TEXT,
  ultima_actividad TEXT NOT NULL,
  creada_en TEXT NOT NULL,
  cerrada_en TEXT
);
CREATE INDEX idx_sesion_cuenta ON sesion(cuenta_id);

-- Perfil del titular y de sus familiares a cargo (como "Mi círculo" de MyCare). DNI y teléfono van cifrados.
ALTER TABLE paciente ADD COLUMN cuenta_id INTEGER REFERENCES cuenta(id);
ALTER TABLE paciente ADD COLUMN es_titular INTEGER NOT NULL DEFAULT 0;
ALTER TABLE paciente ADD COLUMN apellidos TEXT;
ALTER TABLE paciente ADD COLUMN sexo TEXT CHECK (sexo IS NULL OR sexo IN ('MUJER', 'HOMBRE', 'OTRO', 'NO_INDICA'));
ALTER TABLE paciente ADD COLUMN documento_tipo TEXT CHECK (documento_tipo IS NULL OR documento_tipo IN ('DNI', 'NIE', 'PASAPORTE'));
ALTER TABLE paciente ADD COLUMN documento_cifrado TEXT;
ALTER TABLE paciente ADD COLUMN documento_hash TEXT;
ALTER TABLE paciente ADD COLUMN numero_historia TEXT;
ALTER TABLE paciente ADD COLUMN alergias TEXT;
ALTER TABLE paciente ADD COLUMN medicacion TEXT;
ALTER TABLE paciente ADD COLUMN tipo_pago TEXT CHECK (tipo_pago IS NULL OR tipo_pago IN ('PRIVADO', 'POLIZA_REEMBOLSO'));
ALTER TABLE paciente ADD COLUMN aseguradora TEXT;
ALTER TABLE paciente ADD COLUMN anonimizado_en TEXT;
CREATE INDEX idx_paciente_cuenta ON paciente(cuenta_id);
CREATE INDEX idx_paciente_documento ON paciente(documento_hash);

-- Consentimientos con versión y fecha; se pueden retirar.
CREATE TABLE consentimiento (
  id INTEGER PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES cuenta(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('PRIVACIDAD', 'DATOS_SALUD', 'MEJORA_IA')),
  version TEXT NOT NULL,
  aceptado_en TEXT NOT NULL,
  retirado_en TEXT
);
CREATE INDEX idx_consentimiento_cuenta ON consentimiento(cuenta_id, tipo);

-- Conversaciones con el asistente. Sin cuenta se identifican con una clave secreta que tiene el dispositivo.
CREATE TABLE conversacion (
  id INTEGER PRIMARY KEY,
  cuenta_id INTEGER REFERENCES cuenta(id),
  paciente_id INTEGER REFERENCES paciente(id),
  clave_hash TEXT NOT NULL,
  idioma TEXT NOT NULL DEFAULT 'es',
  especialidad_sugerida TEXT,
  urgencia TEXT,
  resumen_triaje TEXT,
  creada_en TEXT NOT NULL,
  actualizada_en TEXT NOT NULL,
  simulado INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_conversacion_cuenta ON conversacion(cuenta_id);

CREATE TABLE mensaje (
  id INTEGER PRIMARY KEY,
  conversacion_id INTEGER NOT NULL REFERENCES conversacion(id),
  rol TEXT NOT NULL CHECK (rol IN ('paciente', 'asistente')),
  texto TEXT NOT NULL,
  creado_en TEXT NOT NULL
);
CREATE INDEX idx_mensaje_conversacion ON mensaje(conversacion_id);

-- Avisos dentro de la app (sin datos de salud en el texto).
CREATE TABLE notificacion (
  id INTEGER PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES cuenta(id),
  tipo TEXT NOT NULL,
  titulo TEXT NOT NULL,
  enlace TEXT,
  creada_en TEXT NOT NULL,
  leida_en TEXT
);
CREATE INDEX idx_notificacion_cuenta ON notificacion(cuenta_id);

-- Todo lo que pida el paciente queda ligado a su cuenta.
ALTER TABLE solicitud_cita ADD COLUMN cuenta_id INTEGER REFERENCES cuenta(id);
ALTER TABLE solicitud_cita ADD COLUMN conversacion_id INTEGER REFERENCES conversacion(id);
ALTER TABLE cita ADD COLUMN cuenta_id INTEGER REFERENCES cuenta(id);
ALTER TABLE consulta_especial ADD COLUMN cuenta_id INTEGER REFERENCES cuenta(id);
ALTER TABLE documento ADD COLUMN cuenta_id INTEGER REFERENCES cuenta(id);
ALTER TABLE documento ADD COLUMN paciente_id INTEGER REFERENCES paciente(id);
CREATE INDEX idx_solicitud_cuenta ON solicitud_cita(cuenta_id);
CREATE INDEX idx_documento_cuenta ON documento(cuenta_id);
