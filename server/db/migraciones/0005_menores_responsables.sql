-- MEMORIAL §4: pacientes menores y familiares. El responsable es otro paciente (como "Mi círculo" en MyCare).
ALTER TABLE paciente ADD COLUMN fecha_nacimiento TEXT;
ALTER TABLE paciente ADD COLUMN responsable_id INTEGER REFERENCES paciente(id);
ALTER TABLE paciente ADD COLUMN relacion_responsable TEXT
  CHECK (relacion_responsable IS NULL OR relacion_responsable IN ('PADRE_MADRE', 'TUTOR', 'FAMILIAR_A_CARGO'));
