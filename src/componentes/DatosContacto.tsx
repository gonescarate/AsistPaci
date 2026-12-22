// Datos de contacto SIN cuenta (solo para "Que me llamen"). Se pueden recordar en el dispositivo.
// Con cuenta, el nombre y el teléfono salen del perfil.
import { useState } from 'react';
import type { DatosPaciente } from '../api/cliente';
import { usePreferencias, type ContactoGuardado } from '../estado/preferencias';
import { Campo, Casilla } from './ui';

export type Contacto = ContactoGuardado;

const TELEFONO = /^\+?[0-9 ]{9,15}$/;

export function useContacto() {
  const { contacto: guardado, guardarContacto, idioma } = usePreferencias();
  const [contacto, setContacto] = useState<Contacto>(guardado ?? { nombre: '', telefono: '', email: '' });
  const [recordar, setRecordar] = useState(true);

  const envio: { paciente: DatosPaciente } = {
    paciente: { nombre: contacto.nombre.trim(), telefono: contacto.telefono.trim(), email: contacto.email.trim() || undefined, idioma },
  };
  const valido = envio.paciente.nombre.length >= 2 && TELEFONO.test(envio.paciente.telefono ?? '');

  // Tras enviar con éxito: guarda o borra los datos según la casilla.
  function trasEnviar() {
    guardarContacto(recordar ? { ...contacto, nombre: contacto.nombre.trim(), telefono: contacto.telefono.trim() } : null);
  }

  return { contacto, setContacto, recordar, setRecordar, envio, valido, telefonoLlamada: contacto.telefono.trim(), trasEnviar };
}

export function DatosContacto({ estado }: { estado: ReturnType<typeof useContacto> }) {
  const { t } = usePreferencias();
  const { contacto, setContacto, recordar, setRecordar } = estado;
  return (
    <>
      <Campo etiqueta={t.contacto.nombre} value={contacto.nombre} onChangeText={(nombre) => setContacto({ ...contacto, nombre })} autoComplete="name" />
      <Campo etiqueta={t.contacto.telefono} value={contacto.telefono} onChangeText={(telefono) => setContacto({ ...contacto, telefono })}
        keyboardType="phone-pad" autoComplete="tel" placeholder="600 000 000" />
      <Campo etiqueta={t.contacto.email} value={contacto.email} onChangeText={(email) => setContacto({ ...contacto, email })}
        keyboardType="email-address" autoCapitalize="none" />
      <Casilla marcada={recordar} onCambio={setRecordar} texto={t.contacto.recordar} />
    </>
  );
}
