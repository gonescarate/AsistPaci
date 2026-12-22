-- MEMORIAL §10: idioma del paciente, para que el gestor llame en el idioma adecuado.
ALTER TABLE paciente ADD COLUMN idioma TEXT NOT NULL DEFAULT 'es';
ALTER TABLE solicitud_cita ADD COLUMN idioma TEXT NOT NULL DEFAULT 'es';
