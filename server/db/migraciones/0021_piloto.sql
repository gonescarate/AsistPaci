-- BLOQUE 8: piloto acotado. ADMIN marca qué Centers, especialidades y profesionales participan.
-- center.en_piloto: 0/1. especialidad y profesional: NULL = "como su Center / su especialidad", 1 = sí, 0 = no.
ALTER TABLE center ADD COLUMN en_piloto INTEGER NOT NULL DEFAULT 0 CHECK (en_piloto IN (0, 1));
ALTER TABLE especialidad ADD COLUMN en_piloto INTEGER CHECK (en_piloto IN (0, 1));
ALTER TABLE profesional ADD COLUMN en_piloto INTEGER CHECK (en_piloto IN (0, 1));

-- Ajustes generales de la app (por ahora, si el piloto está activo).
CREATE TABLE ajuste (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL,
  actualizado_en TEXT NOT NULL
);
