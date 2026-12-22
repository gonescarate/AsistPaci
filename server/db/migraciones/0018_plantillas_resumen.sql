-- BLOQUE 5: plantillas de resumen pre-consulta por especialidad y cuestionario previo tras confirmar la cita.
-- Las preguntas son datos editables por ADMIN y quedan "pendientes de validación médica" hasta que el hospital las revise.
-- Las plantillas iniciales están en server/db/plantillas-resumen.json y las carga el seed.

CREATE TABLE plantilla_resumen (
  id INTEGER PRIMARY KEY,
  especialidad_id INTEGER NOT NULL UNIQUE REFERENCES especialidad(id),
  preguntas TEXT NOT NULL,
  validada INTEGER NOT NULL DEFAULT 0 CHECK (validada IN (0, 1)),
  validada_por TEXT,
  actualizada_en TEXT NOT NULL,
  actualizada_por INTEGER REFERENCES staff_user(id)
);

CREATE TABLE cuestionario_previo (
  id INTEGER PRIMARY KEY,
  cita_id INTEGER NOT NULL UNIQUE REFERENCES cita(id),
  plantilla_id INTEGER NOT NULL REFERENCES plantilla_resumen(id),
  respuestas TEXT NOT NULL,
  completado_en TEXT NOT NULL
);
