// "Que me llamen": un Gestor Personal de Salud devuelve la llamada (MEMORIAL.md §6).
import { router } from 'expo-router';
import { useState } from 'react';
import { api } from '../api/cliente';
import { DatosContacto, useContacto } from '../componentes/DatosContacto';
import { LineaParaQuien, PreguntaParaQuien } from '../componentes/ParaQuien';
import { Revision } from '../componentes/Revision';
import { Boton, Campo, MensajeError, Pantalla, Paso, Texto } from '../componentes/ui';
import { usePreferencias } from '../estado/preferencias';
import { useSesion } from '../estado/sesion';
import { espacio } from '../tema';

export default function LeLlamamos() {
  const { t, anadirPedido } = usePreferencias();
  const { paraQuien, paciente } = useSesion();
  const contacto = useContacto();
  const [motivo, setMotivo] = useState('');
  const [revisando, setRevisando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function enviar() {
    setError(null);
    setEnviando(true);
    try {
      const r = await api.crearSolicitud({
        ...contacto.envio, leLlamamos: true, resumenTriaje: motivo.trim() || undefined,
        preferenciaHorario: 'INDIFERENTE', modalidad: 'INDIFERENTE', tipoPago: 'PRIVADO', aceptaPrivacidad: true,
      });
      anadirPedido({ codigo: r.codigoSeguimiento, tipo: 'LLAMADA', titulo: t.llamamos.boton, creadoEn: new Date().toISOString() });
      contacto.trasEnviar();
      router.replace({ pathname: '/cita/confirmada', params: { modo: 'SOLICITUD', detalle: t.hecho.llamaremos } });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  if (paraQuien === null) return <Pantalla><PreguntaParaQuien /></Pantalla>;

  if (revisando) {
    return (
      <Pantalla>
        <Revision
          filas={[
            { etiqueta: t.revision.paciente, valor: paraQuien === 'OTRA_PERSONA' && paciente ? paciente.nombre : contacto.contacto.nombre.trim() },
            { etiqueta: t.revision.telefono, valor: contacto.telefonoLlamada },
            { etiqueta: t.revision.motivo, valor: motivo.trim() },
          ]}
          onEnviar={enviar} onCorregir={() => setRevisando(false)} enviando={enviando} error={error}
        />
      </Pantalla>
    );
  }

  return (
    <Pantalla>
      <LineaParaQuien />
      <Texto variante="cuerpo" estilo={{ marginBottom: espacio.s }}>{t.llamamos.intro}</Texto>
      <Paso numero={1} titulo={t.cita.contacto}>
        <DatosContacto estado={contacto} />
      </Paso>
      <Paso numero={2} titulo={t.llamamos.sobre}>
        <Campo etiqueta={t.llamamos.motivo} value={motivo} onChangeText={setMotivo} multiline placeholder={t.llamamos.motivoEj} />
      </Paso>
      <MensajeError error={error} />
      <Boton titulo={t.comun.revisar} flecha onPress={() => (contacto.valido ? setRevisando(true) : setError(t.comun.datosInvalidos))} />
    </Pantalla>
  );
}
