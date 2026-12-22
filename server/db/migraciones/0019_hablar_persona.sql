-- BLOQUE 6: de dónde viene cada solicitud de llamada. 'HABLAR_PERSONA' = botón "Hablar con una persona"
-- (para medir su uso en el bloque 9). NULL = formulario normal.
ALTER TABLE solicitud_cita ADD COLUMN origen TEXT;
