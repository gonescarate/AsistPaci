// Pedir cita según MODO_RESERVA (MEMORIAL.md §6): SOLICITUD (lo real hoy) o AGENDA, con pago (§8).
// Hace falta sesión (BLOQUE 1). Pasos: ¿para quién? → cuándo y pago → revisar y aceptar → enviar.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { api, type Config, type Especialidad, type Hueco, type Profesional } from '../../api/cliente';
import { FormularioPago, textoPago } from '../../componentes/FormularioPago';
import { LineaParaQuien, PreguntaParaQuien } from '../../componentes/ParaQuien';
import { RequiereSesion } from '../../componentes/RequiereSesion';
import { Revision } from '../../componentes/Revision';
import { Aviso, Boton, Campo, Cargando, Icono, MensajeError, Pantalla, Paso, Selector, Tarjeta, Texto } from '../../componentes/ui';
import { useAuth, useTitular } from '../../estado/auth';
import { usePreferencias } from '../../estado/preferencias';
import { useSesion } from '../../estado/sesion';
import type { Modalidad, PreferenciaHorario } from '../../logica/reserva';
import type { TipoPago } from '../../logica/seguros';
import { color, espacio } from '../../tema';

function formatearHueco(inicio: string): string {
  const d = new Date(inicio.endsWith('Z') || inicio.includes('+') ? inicio : `${inicio}`);
  if (isNaN(d.getTime())) return inicio;
  return d.toLocaleString('es-ES', { timeZone: 'Europe/Madrid', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export default function NuevaCita() {
  const { t } = usePreferencias();
  const { cuenta, cargando } = useAuth();
  const titular = useTitular();
  const { perfil, conversacion } = useSesion();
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
  const [tipoPago, setTipoPago] = useState<TipoPago | null>(null);
  const [aseguradora, setAseguradora] = useState<string | null>(null);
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

  if (cargando || !config) return <Pantalla>{error ? <MensajeError error={error} /> : <Cargando />}</Pantalla>;
  if (!cuenta) return <Pantalla><RequiereSesion /></Pantalla>;
  if (!titular || !perfil) return <Pantalla><PreguntaParaQuien /></Pantalla>;

  const pago = (tipoPago ?? perfil.tipoPago ?? 'PRIVADO') as TipoPago;
  const nombreAseguradora = aseguradora ?? perfil.aseguradora ?? '';
  const agenda = config.modoReserva === 'AGENDA' && Boolean(profesionalId);
  // La videollamada solo se ofrece cuando el hospital ha confirmado que ese médico la hace.
  const ofreceVideo = Boolean(prof?.videollamada && !prof.pendienteConfirmar);
  const titulo = prof?.nombre ?? esp?.nombre ?? '';
  const hueco = huecos?.find((h) => String(h.id) === huecoId);
  const textoHorario = agenda
    ? (hueco ? formatearHueco(hueco.inicio) : '')
    : [{ MANANA: t.cita.manana, TARDE: t.cita.tarde, INDIFERENTE: t.cita.igual }[horario], dias.trim()].filter(Boolean).join(' · ');

  async function enviar() {
    setError(null);
    setEnviando(true);
    try {
      const comun = { pacienteId: perfil!.id, tipoPago: pago, aseguradora: nombreAseguradora.trim() || undefined, aceptaPrivacidad: true };
      if (agenda) {
        const r = await api.reservarCita({ ...comun, huecoId: Number(huecoId), resumenTriaje: params.resumenTriaje || undefined });
        router.replace({ pathname: '/cita/confirmada', params: { modo: 'AGENDA', detalle: `${r.profesional} · ${formatearHueco(r.inicio)}` } });
      } else {
        await api.crearSolicitud({
          ...comun, profesionalId, especialidadId: profesionalId ? undefined : especialidadId,
          preferenciaDias: dias.trim() || undefined, preferenciaHorario: horario, modalidad,
          resumenTriaje: params.resumenTriaje || undefined, prioridad: params.prioridad ? Number(params.prioridad) : undefined,
          conversacionId: conversacion?.id,
        });
        router.replace({ pathname: '/cita/confirmada', params: { modo: 'SOLICITUD', detalle: titulo } });
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  if (revisando) {
    return (
      <Pantalla>
        <Revision
          filas={[
            { etiqueta: t.revision.paciente, valor: `${perfil.nombre} ${perfil.apellidos ?? ''}`.trim() },
            { etiqueta: prof ? t.revision.medico : t.revision.especialidad, valor: prof ? `${prof.nombre} · ${prof.especialidad}` : titulo },
            { etiqueta: t.revision.horario, valor: textoHorario },
            { etiqueta: t.revision.pago, valor: textoPago(pago, nombreAseguradora, t) },
            { etiqueta: t.revision.telefono, valor: titular.telefono ?? '' },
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
        <FormularioPago tipo={pago} aseguradora={nombreAseguradora} onTipo={setTipoPago} onAseguradora={setAseguradora} />
      </Paso>

      <Aviso>{t.contacto.responsable(perfil.nombre, titular.nombre, titular.telefono ?? '')}</Aviso>
      <MensajeError error={error} />
      <Boton titulo={t.comun.revisar} flecha onPress={() => {
        if (agenda && !huecoId) return setError(t.cita.errHueco);
        setError(null);
        setRevisando(true);
      }} />
    </Pantalla>
  );
}
