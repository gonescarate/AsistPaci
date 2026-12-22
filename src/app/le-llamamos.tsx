// "Que me llamen": un Gestor Personal de Salud devuelve la llamada (MEMORIAL.md §6).
// Funciona sin cuenta (pide nombre y teléfono) y con cuenta (usa los datos del perfil).
import { router } from 'expo-router';
import { useState } from 'react';
import { api } from '../api/cliente';
import { DatosContacto, useContacto } from '../componentes/DatosContacto';
import { Revision } from '../componentes/Revision';
import { Aviso, Boton, Campo, MensajeError, Pantalla, Paso, Texto } from '../componentes/ui';
import { useAuth, useTitular } from '../estado/auth';
import { usePreferencias } from '../estado/preferencias';
import { useSesion } from '../estado/sesion';
import { espacio } from '../tema';

export default function LeLlamamos() {
  const { t, anadirPedido } = usePreferencias();
  const { cuenta } = useAuth();
  const titular = useTitular();
  const { perfil, conversacion } = useSesion();
  const contacto = useContacto();
  const [motivo, setMotivo] = useState('');
  const [revisando, setRevisando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const conCuenta = Boolean(cuenta && titular);

  async function enviar() {
    setError(null);
    setEnviando(true);
    try {
      const r = await api.crearSolicitud(conCuenta
        ? { pacienteId: perfil?.id ?? titular!.id, leLlamamos: true, resumenTriaje: motivo.trim() || undefined, conversacionId: conversacion?.id,
            preferenciaHorario: 'INDIFERENTE', modalidad: 'INDIFERENTE', aceptaPrivacidad: true }
        : { ...contacto.envio, leLlamamos: true, resumenTriaje: motivo.trim() || undefined,
            preferenciaHorario: 'INDIFERENTE', modalidad: 'INDIFERENTE', aceptaPrivacidad: true });
      if (!conCuenta) {
        anadirPedido({ codigo: r.codigoSeguimiento, tipo: 'LLAMADA', titulo: t.llamamos.boton, creadoEn: new Date().toISOString() });
        contacto.trasEnviar();
      }
      router.replace({ pathname: '/cita/confirmada', params: { modo: 'SOLICITUD', detalle: t.hecho.llamaremos } });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  const nombre = conCuenta ? (perfil ?? titular!).nombre : contacto.contacto.nombre.trim();
  const telefono = conCuenta ? titular!.telefono ?? '' : contacto.telefonoLlamada;

  if (revisando) {
    return (
      <Pantalla>
        <Revision
          filas={[
            { etiqueta: t.revision.paciente, valor: nombre },
            { etiqueta: t.revision.telefono, valor: telefono },
            { etiqueta: t.revision.motivo, valor: motivo.trim() },
          ]}
          onEnviar={enviar} onCorregir={() => setRevisando(false)} enviando={enviando} error={error}
        />
      </Pantalla>
    );
  }

  return (
    <Pantalla>
      <Texto variante="cuerpo" estilo={{ marginBottom: espacio.s }}>{t.llamamos.intro}</Texto>
      {conCuenta ? (
        <Aviso>{t.contacto.responsable(nombre, titular!.nombre, telefono)}</Aviso>
      ) : (
        <Paso numero={1} titulo={t.cita.contacto}>
          <DatosContacto estado={contacto} />
        </Paso>
      )}
      <Paso numero={conCuenta ? 1 : 2} titulo={t.llamamos.sobre}>
        <Campo etiqueta={t.llamamos.motivo} value={motivo} onChangeText={setMotivo} multiline placeholder={t.llamamos.motivoEj} />
      </Paso>
      <MensajeError error={error} />
      <Boton titulo={t.comun.revisar} flecha onPress={() => (conCuenta || contacto.valido ? setRevisando(true) : setError(t.comun.datosInvalidos))} />
    </Pantalla>
  );
}
