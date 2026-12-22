-- MEMORIAL §2: el hospital agrupa las especialidades en Centers.
CREATE TABLE center (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL UNIQUE,
  orden INTEGER NOT NULL DEFAULT 0
);

ALTER TABLE especialidad ADD COLUMN center_id INTEGER REFERENCES center(id);
CREATE INDEX idx_especialidad_center ON especialidad(center_id);
