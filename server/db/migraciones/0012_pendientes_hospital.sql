-- MEMORIAL §11: temas pendientes de confirmar con el hospital, visibles en el panel ADMIN.
CREATE TABLE pendiente_hospital (
  id INTEGER PRIMARY KEY,
  clave TEXT NOT NULL UNIQUE,
  tema TEXT NOT NULL,
  detalle TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE', 'RESUELTO')),
  resuelto_en TEXT
);

-- Si Reproducción Asistida y Genética Clínica entran en la app está pendiente: se marca la especialidad.
ALTER TABLE especialidad ADD COLUMN pendiente_confirmar INTEGER NOT NULL DEFAULT 0;
