// Pedir cita según MODO_RESERVA (MEMORIAL.md §6): SOLICITUD (lo real hoy) o AGENDA (huecos ficticios), con pago (§8).
// Pasos: ¿para quién? → cuándo, pago y contacto → revisar y aceptar privacidad → enviar.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { api, type Config, type Especialidad, type Hueco, type Profesional } from '../../api/cliente';
import { DatosContacto, useContacto } from '../../componentes/DatosContacto';
import { FormularioPago, textoPago } from '../../componentes/FormularioPago';
import { LineaParaQuien, PreguntaParaQuien } from '../../componentes/ParaQuien';
import { Revision } from '../../componentes/Revision';
import { Boton, Campo, Cargando, Icono, MensajeError, Pantalla, Paso, Selector, Tarjeta, Texto } from '../../componentes/ui';
import { usePreferencias } from '../../estado/preferencias';
import { useSesion } from '../../estado/sesion';
import type { Modalidad, PreferenciaHorario } from '../../logica/reserva';
import type { TipoPago } from '../../logica/seguros';
import { color, espacio } from '../../tema';

function formatearHueco(inicio: string): string {
  const [fecha, hora] = inicio.split('T');
  const [a, m, d] = fecha.split('-');
  return `${d}/${m}/${a} · ${hora.slice(0, 5)}`;
}

export default function NuevaCita() {
  const { t, anadirPedido } = usePreferencias();
  const { paraQuien, paciente } = useSesion();
  const params = useLocalSearchParams<{ profesionalId?: string; especialidadId?: string; resumenTriaje?: string; prioridad?: string }>();
  const profesionalId = params.profesionalId ? Number(params.profesionalId) : undefined;
  const especialidadId = params.especialidadId ? Number(params.especialidadId) : undefined;
  const [config, setConfig] = useState<Config | null>(null);
  const [prof, setProf] = useState<Profesional | null>(null);
  const [esp, setEsp] = useState<Especialidad | null>(null);
  const [huecos, setHuecos] = useState<Hueco[] | null>(null);
  const [huecoId, setHuecoId] = useState<string | null>(null);
  const [dias, setDias] = useState('');
  const [horario, setHorario] = useState<PreferenciaHorario>('INDIFERENTE');
  const [modalidad, setModalidad] = useState<Modalidad>('PRESENCIAL');
  const [tipoPago, setTipoPago] = useState<TipoPago>('PRIVADO');
  const [aseguradora, setAseguradora] = useState('');
  const contacto = useContacto();
  const [revisando, setRevisando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.config().then(async (c) => {
      setConfig(c);
      if (profesionalId) {
        setProf(await api.profesional(profesionalId));
        if (c.modoReserva === 'AGENDA') setHuecos(await api.huecos(profesionalId));
      } else if (especialidadId) {
        setEsp(await api.especialidad(especialidadId));
      }
    }).catch((e: Error) => setError(e.message));
  }, [profesionalId, especialidadId]);

  const agenda = config?.modoReserva === 'AGENDA' && Boolean(profesionalId);
  // La videollamada solo se ofrece cuando el hospital ha confirmado que ese médico la hace.
  const ofreceVideo = Boolean(prof?.videollamada && !prof.pendienteConfirmar);
  const titulo = prof?.nombre ?? esp?.nombre ?? '';
  const textoHorario = agenda
    ? (huecos?.find((h) => String(h.id) === huecoId) ? formatearHueco(huecos!.find((h) => String(h.id) === huecoId)!.inicio) : '')
    : [{ MANANA: t.cita.manana, TARDE: t.cita.tarde, INDIFERENTE: t.cita.igual }[horario], dias.trim()].filter(Boolean).join(' · ');

  function aRevision() {
    setError(null);
    if (agenda && !huecoId) return setError(t.cita.errHueco);
    if (!contacto.valido) return setError(t.comun.datosInvalidos);
    setRevisando(true);
  }

  async function enviar() {
    setError(null);
    setEnviando(true);
    try {
      const pago = { tipoPago, aseguradora: aseguradora.trim() || undefined, aceptaPrivacidad: true as const };
      if (agenda) {
        const r = await api.reservarCita({ ...contacto.envio, huecoId: Number(huecoId), resumenTriaje: params.resumenTriaje || undefined, ...pago });
        anadirPedido({ codigo: r.codigoSeguimiento, tipo: 'CITA', titulo: `${r.profesional} · ${formatearHueco(r.inicio)}`, creadoEn: new Date().toISOString() });
        contacto.trasEnviar();
        router.replace({ pathname: '/cita/confirmada', params: { modo: 'AGENDA', detalle: `${r.profesional} · ${formatearHueco(r.inicio)}` } });
      } else {
        const r = await api.crearSolicitud({
          ...contacto.envio, profesionalId, especialidadId: profesionalId ? undefined : especialidadId,
          preferenciaDias: dias.trim() || undefined, preferenciaHorario: horario, modalidad,
          resumenTriaje: params.resumenTriaje || undefined, prioridad: params.prioridad ? Number(params.prioridad) : undefined, ...pago,
        });
        anadirPedido({ codigo: r.codigoSeguimiento, tipo: 'SOLICITUD', titulo, creadoEn: new Date().toISOString() });
        contacto.trasEnviar();
        router.replace({ pathname: '/cita/confirmada', params: { modo: 'SOLICITUD', detalle: titulo } });
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  if (!config) return <Pantalla>{error ? <MensajeError error={error} /> : <Cargando />}</Pantalla>;
  if (paraQuien === null) return <Pantalla><PreguntaParaQuien /></Pantalla>;

  if (revisando) {
    return (
      <Pantalla>
        <Revision
          filas={[
            { etiqueta: t.revision.paciente, valor: paraQuien === 'OTRA_PERSONA' && paciente ? paciente.nombre : contacto.contacto.nombre.trim() },
            { etiqueta: prof ? t.revision.medico : t.revision.especialidad, valor: prof ? `${prof.nombre} · ${prof.especialidad}` : titulo },
            { etiqueta: t.revision.horario, valor: textoHorario },
            { etiqueta: t.revision.pago, valor: textoPago(tipoPago, aseguradora, t) },
            { etiqueta: t.revision.telefono, valor: contacto.telefonoLlamada },
          ]}
          onEnviar={enviar} onCorregir={() => setRevisando(false)} enviando={enviando} error={error}
        />
      </Pantalla>
    );
  }

  return (
    <Pantalla>
      <LineaParaQuien />
      <Tarjeta estilo={{ padding: espacio.l }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: color.granateSuave, alignItems: 'center', justifyContent: 'center' }}>
            <Icono nombre={prof ? 'person-outline' : 'medical-outline'} tam={28} />
          </View>
          <View style={{ flex: 1 }}>
            <Texto variante="tituloTarjeta">{titulo || '…'}</Texto>
            <Texto variante="suave">
              {prof ? `${prof.especialidad}${prof.subespecialidad ? ` · ${prof.subespecialidad}` : ''}` : t.cita.asignamos}
            </Texto>
          </View>
        </View>
      </Tarjeta>
      {!agenda ? <Texto variante="suave" estilo={{ marginBottom: espacio.s }}>{t.cita.explicacion}</Texto> : null}

      <Paso numero={1} titulo={agenda ? t.cita.eligeHora : t.cita.cuando}>
        {agenda ? (
          huecos === null ? <Cargando /> : huecos.length === 0 ? <Texto variante="cuerpo">{t.cita.sinHuecos}</Texto> : (
            <Selector valor={huecoId} onCambio={setHuecoId}
              opciones={huecos.slice(0, 12).map((h) => ({ valor: String(h.id), etiqueta: formatearHueco(h.inicio) }))} />
          )
        ) : (
          <>
            <Selector etiqueta={t.cita.horario} valor={horario} onCambio={setHorario} opciones={[
              { valor: 'MANANA', etiqueta: t.cita.manana }, { valor: 'TARDE', etiqueta: t.cita.tarde }, { valor: 'INDIFERENTE', etiqueta: t.cita.igual },
            ]} />
            {ofreceVideo ? (
              <Selector etiqueta={t.cita.tipo} valor={modalidad} onCambio={setModalidad} opciones={[
                { valor: 'PRESENCIAL', etiqueta: t.cita.presencial }, { valor: 'VIDEOLLAMADA', etiqueta: t.cita.video },
              ]} />
            ) : null}
            <Campo etiqueta={t.cita.dias} value={dias} onChangeText={setDias} placeholder={t.cita.diasEj} />
          </>
        )}
      </Paso>

      <Paso numero={2} titulo={t.cita.pago}>
        <FormularioPago tipo={tipoPago} aseguradora={aseguradora} onTipo={setTipoPago} onAseguradora={setAseguradora} />
      </Paso>

      <Paso numero={3} titulo={t.cita.contacto}>
        <DatosContacto estado={contacto} />
      </Paso>

      <MensajeError error={error} />
      <Boton titulo={t.comun.revisar} flecha onPress={aRevision} />
    </Pantalla>
  );
}
