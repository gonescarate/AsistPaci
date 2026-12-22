-- MEMORIAL §5: chequeo, viajero internacional, segunda opinión y paciente internacional, con documentos adjuntos.
CREATE TABLE consulta_especial (
  id INTEGER PRIMARY KEY,
  tipo TEXT NOT NULL CHECK (tipo IN ('CHEQUEO', 'VIAJERO', 'SEGUNDA_OPINION', 'INTERNACIONAL')),
  paciente_id INTEGER NOT NULL REFERENCES paciente(id),
  motivo TEXT,
  pais TEXT,
  destino_viaje TEXT,
  fecha_viaje TEXT,
  idioma_informes TEXT CHECK (idioma_informes IS NULL OR idioma_informes IN ('es', 'en')),
  equipo_destino TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'RECIBIDA' CHECK (estado IN ('RECIBIDA', 'EN_REVISION', 'RESPONDIDA')),
  creada_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE documento (
  id INTEGER PRIMARY KEY,
  consulta_id INTEGER NOT NULL REFERENCES consulta_especial(id),
  nombre TEXT NOT NULL,
  mime TEXT NOT NULL,
  tamano_bytes INTEGER NOT NULL,
  ruta TEXT NOT NULL,
  subido_en TEXT NOT NULL DEFAULT (datetime('now'))
);
