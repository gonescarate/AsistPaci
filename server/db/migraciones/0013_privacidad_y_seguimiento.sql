-- Consentimiento RGPD antes de enviar datos de salud, y código para que el paciente siga el estado de lo que pidió.
ALTER TABLE solicitud_cita ADD COLUMN consentimiento_en TEXT;
ALTER TABLE solicitud_cita ADD COLUMN codigo_seguimiento TEXT;
CREATE UNIQUE INDEX idx_solicitud_codigo ON solicitud_cita(codigo_seguimiento);

ALTER TABLE cita ADD COLUMN consentimiento_en TEXT;
ALTER TABLE cita ADD COLUMN codigo_seguimiento TEXT;
CREATE UNIQUE INDEX idx_cita_codigo ON cita(codigo_seguimiento);

ALTER TABLE consulta_especial ADD COLUMN consentimiento_en TEXT;
ALTER TABLE consulta_especial ADD COLUMN codigo_seguimiento TEXT;
CREATE UNIQUE INDEX idx_consulta_codigo ON consulta_especial(codigo_seguimiento);
