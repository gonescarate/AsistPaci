-- MEMORIAL §6: solicitudes de cita que atienden los Gestores Personales de Salud (rol GESTOR).

-- SQLite no permite cambiar un CHECK: se reconstruye staff_user para admitir el rol GESTOR.
CREATE TABLE staff_user_nuevo (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  rol TEXT NOT NULL CHECK (rol IN ('ADMIN', 'GESTOR'))
);
INSERT INTO staff_user_nuevo (id, nombre, token_hash, rol) SELECT id, nombre, token_hash, rol FROM staff_user;
DROP TABLE staff_user;
ALTER TABLE staff_user_nuevo RENAME TO staff_user;

CREATE TABLE solicitud_cita (
  id INTEGER PRIMARY KEY,
  paciente_id INTEGER NOT NULL REFERENCES paciente(id),
  profesional_id INTEGER REFERENCES profesional(id),
  especialidad_id INTEGER REFERENCES especialidad(id),
  preferencia_dias TEXT,
  preferencia_horario TEXT NOT NULL DEFAULT 'INDIFERENTE' CHECK (preferencia_horario IN ('MANANA', 'TARDE', 'INDIFERENTE')),
  modalidad TEXT NOT NULL DEFAULT 'INDIFERENTE' CHECK (modalidad IN ('PRESENCIAL', 'VIDEOLLAMADA', 'INDIFERENTE')),
  resumen_triaje TEXT,
  prioridad INTEGER NOT NULL DEFAULT 3 CHECK (prioridad BETWEEN 1 AND 4),
  le_llamamos INTEGER NOT NULL DEFAULT 0,
  telefono_contacto TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE', 'CONTACTADO', 'CONFIRMADA', 'DESCARTADA')),
  gestor_id INTEGER REFERENCES staff_user(id),
  nota_gestor TEXT,
  creada_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizada_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_solicitud_bandeja ON solicitud_cita(estado, prioridad, creada_en);
