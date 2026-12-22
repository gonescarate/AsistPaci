-- MEMORIAL §1: datos reales del hospital y campos de los profesionales que la web no da.
CREATE TABLE hospital (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  nombre TEXT NOT NULL,
  nombre_app TEXT NOT NULL,
  lema TEXT NOT NULL,
  direccion TEXT NOT NULL,
  telefono TEXT NOT NULL,
  telefono_nota TEXT,
  urgencias TEXT NOT NULL,
  emergencias TEXT NOT NULL DEFAULT '112'
);

-- Valores por defecto mientras el hospital no los confirme (pendiente_confirmar = 1).
ALTER TABLE profesional ADD COLUMN idiomas TEXT NOT NULL DEFAULT '["es"]';
ALTER TABLE profesional ADD COLUMN videollamada INTEGER NOT NULL DEFAULT 0;
ALTER TABLE profesional ADD COLUMN duracion_consulta_min INTEGER NOT NULL DEFAULT 30;
ALTER TABLE profesional ADD COLUMN agenda_online INTEGER NOT NULL DEFAULT 0;
ALTER TABLE profesional ADD COLUMN pendiente_confirmar INTEGER NOT NULL DEFAULT 1;
ALTER TABLE profesional ADD COLUMN nota_pendiente TEXT;
ALTER TABLE profesional ADD COLUMN subespecialidad_web TEXT;
