-- Base: especialidades, profesionales, pacientes, huecos y citas (ficticios), y personal con acceso.
CREATE TABLE especialidad (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL UNIQUE,
  activa INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE profesional (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL UNIQUE,
  especialidad_id INTEGER REFERENCES especialidad(id),
  activo INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE paciente (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  telefono TEXT,
  email TEXT,
  ficticio INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE hueco (
  id INTEGER PRIMARY KEY,
  profesional_id INTEGER NOT NULL REFERENCES profesional(id),
  inicio TEXT NOT NULL,
  modalidad TEXT NOT NULL DEFAULT 'PRESENCIAL' CHECK (modalidad IN ('PRESENCIAL', 'VIDEOLLAMADA')),
  libre INTEGER NOT NULL DEFAULT 1,
  ficticio INTEGER NOT NULL DEFAULT 1,
  UNIQUE (profesional_id, inicio)
);

CREATE TABLE cita (
  id INTEGER PRIMARY KEY,
  paciente_id INTEGER NOT NULL REFERENCES paciente(id),
  hueco_id INTEGER NOT NULL UNIQUE REFERENCES hueco(id),
  resumen_triaje TEXT,
  creada_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE staff_user (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  rol TEXT NOT NULL CHECK (rol IN ('ADMIN'))
);
