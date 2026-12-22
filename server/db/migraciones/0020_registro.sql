-- BLOQUE 7: registro de accesos del personal (y de todo acceso denegado) y registro de actividad del asistente.

-- Quién abrió qué ficha, conversación o documento, y cada intento sin permiso (403).
CREATE TABLE registro_acceso (
  id INTEGER PRIMARY KEY,
  creado_en TEXT NOT NULL,
  staff_id INTEGER REFERENCES staff_user(id),
  cuenta_id INTEGER REFERENCES cuenta(id),
  rol TEXT,                 -- ADMIN, GESTOR, MEDICO o PACIENTE
  accion TEXT NOT NULL,     -- VER_FICHA, VER_DOCUMENTO, VER_CONVERSACION, DENEGADO…
  entidad TEXT,
  entidad_id INTEGER,
  paciente_id INTEGER REFERENCES paciente(id),
  permitido INTEGER NOT NULL CHECK (permitido IN (0, 1)),
  motivo TEXT,
  ruta TEXT,
  ip TEXT
);
CREATE INDEX idx_registro_fecha ON registro_acceso(creado_en);
CREATE INDEX idx_registro_staff ON registro_acceso(staff_id);
CREATE INDEX idx_registro_paciente ON registro_acceso(paciente_id);

-- Actividad del asistente SIN datos personales ni texto de los mensajes: solo tiempos, origen, urgencia y errores.
CREATE TABLE registro_asistente (
  id INTEGER PRIMARY KEY,
  creado_en TEXT NOT NULL,
  origen TEXT,              -- ia, basico, reglas, bloqueo
  duracion_ms INTEGER,
  urgencia TEXT,
  recomendo INTEGER NOT NULL DEFAULT 0,
  especialidad TEXT,
  manipulacion INTEGER NOT NULL DEFAULT 0,
  filtrado TEXT,            -- qué protección del servidor actuó (DIAGNOSTICO, INSTRUCCIONES…)
  error TEXT,               -- tipo de error (LIMITE, IA_FALLO…), nunca el texto
  con_cuenta INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_registro_asistente_fecha ON registro_asistente(creado_en);
