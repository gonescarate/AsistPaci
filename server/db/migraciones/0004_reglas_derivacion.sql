-- MEMORIAL §3: tipo de acceso desde la app y subespecialidades reales.
ALTER TABLE especialidad ADD COLUMN acceso_desde_app TEXT NOT NULL DEFAULT 'DIRECTO'
  CHECK (acceso_desde_app IN ('DIRECTO', 'CON_INFORME_PREVIO', 'NO_RECOMENDABLE'));

CREATE TABLE subespecialidad (
  id INTEGER PRIMARY KEY,
  especialidad_id INTEGER NOT NULL REFERENCES especialidad(id),
  nombre TEXT NOT NULL,
  UNIQUE (especialidad_id, nombre)
);

ALTER TABLE profesional ADD COLUMN subespecialidad_id INTEGER REFERENCES subespecialidad(id);
