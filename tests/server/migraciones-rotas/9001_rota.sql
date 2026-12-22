-- Migración rota a propósito para el test de transacciones.
CREATE TABLE tabla_que_no_debe_quedar (id INTEGER);
INSERT INTO tabla_inexistente VALUES (1);
