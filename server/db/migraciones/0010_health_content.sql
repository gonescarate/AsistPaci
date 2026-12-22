-- MEMORIAL §9: fichas de Nexus Health que el asistente puede enlazar.
CREATE TABLE health_content (
  id INTEGER PRIMARY KEY,
  titulo TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('TERMINO', 'ENFERMEDAD', 'TRATAMIENTO', 'PRUEBA', 'ARTICULO')),
  url TEXT NOT NULL UNIQUE,
  especialidad_id INTEGER REFERENCES especialidad(id),
  resumen TEXT NOT NULL DEFAULT '',
  palabras_clave TEXT NOT NULL DEFAULT '[]',
  idioma TEXT NOT NULL DEFAULT 'es' CHECK (idioma IN ('es', 'en'))
);
