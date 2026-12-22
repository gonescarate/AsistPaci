-- BLOQUE 9: panel de resultados. Las solicitudes también pueden ser de prueba (demo) y los pacientes valoran al asistente.
ALTER TABLE solicitud_cita ADD COLUMN simulado INTEGER NOT NULL DEFAULT 0 CHECK (simulado IN (0, 1));

-- "¿Te ha ayudado el asistente?" de 1 a 5, una por conversación. Sin texto libre (no guarda datos personales).
CREATE TABLE valoracion_paciente (
  id INTEGER PRIMARY KEY,
  conversacion_id INTEGER NOT NULL UNIQUE REFERENCES conversacion(id),
  puntuacion INTEGER NOT NULL CHECK (puntuacion BETWEEN 1 AND 5),
  creada_en TEXT NOT NULL
);
