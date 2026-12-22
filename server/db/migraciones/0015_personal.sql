-- BLOQUE 2: cuentas del personal (email + contraseña argon2 + código por email) con roles MEDICO, GESTOR y ADMIN.
-- Sustituye a los tokens fijos de demo. Los usuarios antiguos se conservan desactivados (sin email ni contraseña).

CREATE TABLE staff_user_nuevo (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  rol TEXT NOT NULL CHECK (rol IN ('ADMIN', 'GESTOR', 'MEDICO')),
  profesional_id INTEGER REFERENCES profesional(id),
  activo INTEGER NOT NULL DEFAULT 1,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (rol <> 'MEDICO' OR profesional_id IS NOT NULL)
);
INSERT INTO staff_user_nuevo (id, nombre, email, rol, activo)
  SELECT id, nombre, 'antiguo-' || id || '@desactivado.invalid', rol, 0 FROM staff_user;
DROP TABLE staff_user;
ALTER TABLE staff_user_nuevo RENAME TO staff_user;
CREATE UNIQUE INDEX idx_staff_profesional ON staff_user(profesional_id) WHERE profesional_id IS NOT NULL;

-- Invitaciones para que cada persona cree su contraseña (enlace por email, 72 h).
CREATE TABLE invitacion_staff (
  id INTEGER PRIMARY KEY,
  staff_id INTEGER NOT NULL REFERENCES staff_user(id),
  token_hash TEXT NOT NULL UNIQUE,
  expira_en TEXT NOT NULL,
  usada_en TEXT,
  creada_en TEXT NOT NULL
);
