// "Que me llamen": un Gestor Personal de Salud devuelve la llamada (MEMORIAL.md §6).
// Funciona sin cuenta (pide nombre y teléfono) y con cuenta (usa los datos del perfil).
// Bloque 6: es el destino de "Hablar con una persona": muestra el teléfono y, si viene del chat, ofrece añadir lo ya contado.
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking } from 'react-native';
import { api } from '../api/cliente';
import { DatosContacto, useContacto } from '../componentes/DatosContacto';
import { Revision } from '../componentes/Revision';
import { Aviso, Boton, Campo, Casilla, MensajeError, Pantalla, Paso, Texto } from '../componentes/ui';
import { useAuth, useTitular } from '../estado/auth';
import { usePreferencias } from '../estado/preferencias';
import { useSesion } from '../estado/sesion';
import { TEL_HOSPITAL } from '../logica/hospital';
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
  const { origen, desdeChat } = useLocalSearchParams<{ origen?: string; desdeChat?: string }>();
  const puedeIncluir = Boolean(desdeChat && conversacion);
  const [incluirResumen, setIncluirResumen] = useState(true);
  // Solo con su permiso se envía lo que contó en el chat.
  const delChat = puedeIncluir && incluirResumen
    ? { conversacionId: conversacion!.id, ...(conversacion!.clave ? { clave: conversacion!.clave } : {}) } : {};
  const marca = origen === 'persona' ? { origen: 'HABLAR_PERSONA' as const } : {};

  async function enviar() {
    setError(null);
    setEnviando(true);
    try {
      const r = await api.crearSolicitud(conCuenta
        ? { pacienteId: perfil?.id ?? titular!.id, leLlamamos: true, resumenTriaje: motivo.trim() || undefined, ...delChat, ...marca,
            preferenciaHorario: 'INDIFERENTE', modalidad: 'INDIFERENTE', aceptaPrivacidad: true }
        : { ...contacto.envio, leLlamamos: true, resumenTriaje: motivo.trim() || undefined, ...delChat, ...marca,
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
            ...(puedeIncluir && incluirResumen ? [{ etiqueta: 'Chat', valor: t.persona.incluirResumen }] : []),
          ]}
          onEnviar={enviar} onCorregir={() => setRevisando(false)} enviando={enviando} error={error}
        />
      </Pantalla>
    );
  }

  return (
    <Pantalla>
      {origen === 'persona' ? <Stack.Screen options={{ title: t.persona.boton }} /> : null}
      <Boton titulo={t.persona.llamarAhora} icono="call" onPress={() => Linking.openURL(TEL_HOSPITAL)} />
      <Texto variante="cuerpo" estilo={{ marginVertical: espacio.s }}>{t.persona.o}</Texto>
      {conCuenta ? (
        <Aviso>{t.contacto.responsable(nombre, titular!.nombre, telefono)}</Aviso>
      ) : (
        <Paso numero={1} titulo={t.cita.contacto}>
          <DatosContacto estado={contacto} />
        </Paso>
      )}
      <Paso numero={conCuenta ? 1 : 2} titulo={t.llamamos.sobre}>
        <Campo etiqueta={t.llamamos.motivo} value={motivo} onChangeText={setMotivo} multiline placeholder={t.llamamos.motivoEj} />
        {puedeIncluir ? <Casilla marcada={incluirResumen} onCambio={setIncluirResumen} texto={t.persona.incluirResumen} /> : null}
      </Paso>
      <MensajeError error={error} />
      <Boton titulo={t.comun.revisar} flecha onPress={() => (conCuenta || contacto.valido ? setRevisando(true) : setError(t.comun.datosInvalidos))} />
    </Pantalla>
  );
}
