-- MEMORIAL §7: referencias a los sistemas del hospital (SINA para agenda, MyCare para la gestión del paciente).
ALTER TABLE cita ADD COLUMN sina_ref TEXT;
ALTER TABLE cita ADD COLUMN mycare_ref TEXT;
ALTER TABLE solicitud_cita ADD COLUMN mycare_ref TEXT;
