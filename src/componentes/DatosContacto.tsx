// Datos de contacto para una solicitud. Se pueden recordar en el dispositivo para no escribirlos cada vez.
// Si la consulta es para otra persona, ya se dieron al empezar.
import { useState } from 'react';
import type { DatosPaciente, DatosResponsable } from '../api/cliente';
import { usePreferencias, type ContactoGuardado } from '../estado/preferencias';
import { useSesion } from '../estado/sesion';
import { Campo, Casilla, Texto } from './ui';

export type Contacto = ContactoGuardado;

const TELEFONO = /^\+?[0-9 ]{9,15}$/;

// Estado del formulario de contacto, ya relleno con lo recordado.
export function useContacto() {
  const { contacto: guardado, guardarContacto, idioma } = usePreferencias();
  const { paraQuien, paciente, responsable } = useSesion();
  const [contacto, setContacto] = useState<Contacto>(guardado ?? { nombre: '', telefono: '', email: '' });
  const [recordar, setRecordar] = useState(true);
  const otra = paraQuien === 'OTRA_PERSONA' && paciente && responsable;

  const envio: { paciente: DatosPaciente; responsable?: DatosResponsable } = otra
    ? { paciente: { ...paciente, idioma }, responsable }
    : { paciente: { nombre: contacto.nombre.trim(), telefono: contacto.telefono.trim(), email: contacto.email.trim() || undefined, idioma } };

  const valido = Boolean(otra) || (envio.paciente.nombre.length >= 2 && TELEFONO.test(envio.paciente.telefono ?? ''));
  const telefonoLlamada = otra ? responsable.telefono : contacto.telefono.trim();

  // Tras enviar con éxito: guarda o borra los datos según la casilla.
  function trasEnviar() {
    if (otra) return;
    guardarContacto(recordar ? { ...contacto, nombre: contacto.nombre.trim(), telefono: contacto.telefono.trim() } : null);
  }

  return { contacto, setContacto, recordar, setRecordar, envio, valido, telefonoLlamada, trasEnviar, otra: Boolean(otra) };
}

export function DatosContacto({ estado }: { estado: ReturnType<typeof useContacto> }) {
  const { t } = usePreferencias();
  const { paciente, responsable } = useSesion();
  const { contacto, setContacto, recordar, setRecordar } = estado;
  if (estado.otra && paciente && responsable) {
    return <Texto variante="cuerpo">{t.contacto.responsable(paciente.nombre, responsable.nombre, responsable.telefono)}</Texto>;
  }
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
