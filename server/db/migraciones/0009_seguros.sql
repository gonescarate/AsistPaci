-- MEMORIAL §8: privado o póliza de reembolso. No se guardan precios.
ALTER TABLE solicitud_cita ADD COLUMN tipo_pago TEXT NOT NULL DEFAULT 'PRIVADO'
  CHECK (tipo_pago IN ('PRIVADO', 'POLIZA_REEMBOLSO'));
ALTER TABLE solicitud_cita ADD COLUMN aseguradora TEXT;
ALTER TABLE cita ADD COLUMN tipo_pago TEXT NOT NULL DEFAULT 'PRIVADO'
  CHECK (tipo_pago IN ('PRIVADO', 'POLIZA_REEMBOLSO'));
ALTER TABLE cita ADD COLUMN aseguradora TEXT;
