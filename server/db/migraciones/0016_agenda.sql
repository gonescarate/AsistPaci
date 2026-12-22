-- BLOQUE 3: horario de trabajo y ausencias de cada médico; citas con hora de inicio y fin (UTC) en lugar de huecos fijos.

CREATE TABLE horario (
  id INTEGER PRIMARY KEY,
  profesional_id INTEGER NOT NULL REFERENCES profesional(id),
  dia_semana INTEGER NOT NULL CHECK (dia_semana BETWEEN 1 AND 7),
  hora_inicio TEXT NOT NULL,
  hora_fin TEXT NOT NULL,
  modalidad TEXT NOT NULL DEFAULT 'PRESENCIAL' CHECK (modalidad IN ('PRESENCIAL', 'VIDEOLLAMADA')),
  duracion_min INTEGER NOT NULL DEFAULT 30 CHECK (duracion_min BETWEEN 5 AND 240),
  simulado INTEGER NOT NULL DEFAULT 0,
  CHECK (hora_inicio < hora_fin)
);
CREATE INDEX idx_horario_profesional ON horario(profesional_id, dia_semana);

CREATE TABLE ausencia (
  id INTEGER PRIMARY KEY,
  profesional_id INTEGER NOT NULL REFERENCES profesional(id),
  desde TEXT NOT NULL,
  hasta TEXT NOT NULL,
  motivo TEXT,
  creada_en TEXT NOT NULL,
  CHECK (desde < hasta)
);
CREATE INDEX idx_ausencia_profesional ON ausencia(profesional_id, desde);

-- Citas: se reconstruye la tabla. Las citas antiguas (ligadas a huecos ficticios) se conservan con su hora.
CREATE TABLE cita_nueva (
  id INTEGER PRIMARY KEY,
  paciente_id INTEGER NOT NULL REFERENCES paciente(id),
  cuenta_id INTEGER REFERENCES cuenta(id),
  profesional_id INTEGER NOT NULL REFERENCES profesional(id),
  solicitud_id INTEGER REFERENCES solicitud_cita(id),
  inicio TEXT NOT NULL,
  fin TEXT NOT NULL,
  modalidad TEXT NOT NULL DEFAULT 'PRESENCIAL' CHECK (modalidad IN ('PRESENCIAL', 'VIDEOLLAMADA')),
  estado TEXT NOT NULL DEFAULT 'PROGRAMADA' CHECK (estado IN ('PROGRAMADA', 'CANCELADA', 'REALIZADA')),
  enlace_video TEXT,
  resumen_triaje TEXT,
  sina_ref TEXT,
  mycare_ref TEXT,
  tipo_pago TEXT NOT NULL DEFAULT 'PRIVADO' CHECK (tipo_pago IN ('PRIVADO', 'POLIZA_REEMBOLSO')),
  aseguradora TEXT,
  consentimiento_en TEXT,
  codigo_seguimiento TEXT UNIQUE,
  recordatorio_enviado_en TEXT,
  cancelada_por TEXT,
  cancelada_en TEXT,
  creada_en TEXT NOT NULL DEFAULT (datetime('now')),
  simulado INTEGER NOT NULL DEFAULT 0,
  CHECK (inicio < fin)
);
INSERT INTO cita_nueva (id, paciente_id, cuenta_id, profesional_id, inicio, fin, modalidad, resumen_triaje, sina_ref, mycare_ref,
  tipo_pago, aseguradora, consentimiento_en, codigo_seguimiento, creada_en, simulado)
  SELECT c.id, c.paciente_id, c.cuenta_id, h.profesional_id, h.inicio || '.000Z',
         strftime('%Y-%m-%dT%H:%M:%S.000Z', h.inicio, '+30 minutes'), h.modalidad, c.resumen_triaje, c.sina_ref, c.mycare_ref,
         c.tipo_pago, c.aseguradora, c.consentimiento_en, c.codigo_seguimiento, c.creada_en, h.ficticio
  FROM cita c JOIN hueco h ON h.id = c.hueco_id;
DROP TABLE cita;
ALTER TABLE cita_nueva RENAME TO cita;
-- Nunca dos citas activas del mismo médico a la misma hora (también ante dos reservas simultáneas).
CREATE UNIQUE INDEX idx_cita_sin_doble ON cita(profesional_id, inicio) WHERE estado = 'PROGRAMADA';
CREATE INDEX idx_cita_profesional ON cita(profesional_id, inicio);
CREATE INDEX idx_cita_cuenta ON cita(cuenta_id);

-- Los huecos ficticios fijos desaparecen: ahora se calculan a partir del horario.
DROP TABLE hueco;
