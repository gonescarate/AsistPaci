-- BLOQUE 4: app del médico. Hipótesis a valorar (no confirmadas), información aprobada para el paciente,
-- valoración de la derivación (aprendizaje, PLAN fase 3) y notas privadas.

-- Lo que el asistente deja preparado para el médico (nunca se muestra al paciente).
ALTER TABLE conversacion ADD COLUMN hipotesis TEXT;
ALTER TABLE conversacion ADD COLUMN motivo_derivacion TEXT;

CREATE TABLE hipotesis (
  id INTEGER PRIMARY KEY,
  paciente_id INTEGER NOT NULL REFERENCES paciente(id),
  profesional_id INTEGER NOT NULL REFERENCES profesional(id),
  cita_id INTEGER REFERENCES cita(id),
  origen TEXT NOT NULL CHECK (origen IN ('IA', 'MEDICO')),
  texto TEXT NOT NULL,
  texto_final TEXT,
  estado TEXT NOT NULL DEFAULT 'PROPUESTA' CHECK (estado IN ('PROPUESTA', 'APROBADA', 'RECHAZADA')),
  enviada_en TEXT,
  creada_en TEXT NOT NULL,
  revisada_en TEXT
);
CREATE INDEX idx_hipotesis_paciente ON hipotesis(paciente_id, profesional_id);

-- Solo llega al paciente lo que el médico aprueba y envía.
CREATE TABLE informacion_paciente (
  id INTEGER PRIMARY KEY,
  paciente_id INTEGER NOT NULL REFERENCES paciente(id),
  cuenta_id INTEGER REFERENCES cuenta(id),
  profesional_id INTEGER NOT NULL REFERENCES profesional(id),
  hipotesis_id INTEGER REFERENCES hipotesis(id),
  texto TEXT NOT NULL,
  creada_en TEXT NOT NULL,
  leida_en TEXT
);
CREATE INDEX idx_informacion_cuenta ON informacion_paciente(cuenta_id);

-- "¿La derivación ha sido correcta?" (una valoración por cita).
CREATE TABLE valoracion_derivacion (
  id INTEGER PRIMARY KEY,
  cita_id INTEGER NOT NULL UNIQUE REFERENCES cita(id),
  profesional_id INTEGER NOT NULL REFERENCES profesional(id),
  correcta INTEGER NOT NULL CHECK (correcta IN (0, 1)),
  especialidad_sugerida TEXT,
  especialidad_correcta TEXT,
  comentario TEXT,
  creada_en TEXT NOT NULL
);

-- Notas privadas del médico (no las ve el paciente ni el gestor).
CREATE TABLE nota_medico (
  id INTEGER PRIMARY KEY,
  paciente_id INTEGER NOT NULL REFERENCES paciente(id),
  profesional_id INTEGER NOT NULL REFERENCES profesional(id),
  texto TEXT NOT NULL,
  creada_en TEXT NOT NULL
);
CREATE INDEX idx_nota_paciente ON nota_medico(paciente_id, profesional_id);

-- La cita recuerda de qué conversación viene (modo AGENDA), para preparar la ficha del médico.
ALTER TABLE cita ADD COLUMN conversacion_id INTEGER REFERENCES conversacion(id);
