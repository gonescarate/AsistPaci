// Ficha del paciente para su médico (BLOQUE 4): datos, resumen del triaje, conversación, documentos,
// hipótesis a valorar (nunca vistas por el paciente salvo que el médico las apruebe y envíe), derivación, notas privadas e historial.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { api, BASE, type FichaPaciente, type HipotesisFicha } from '../../../api/cliente';
import { Aviso, Boton, Campo, Cargando, FilaNavegable, MensajeError, Pantalla, Subtitulo, Tarjeta, Texto } from '../../../componentes/ui';
import { useMedico } from '../../../estado/medico';
import { edadLegible } from '../../../logica/medico';
import { ETIQUETA_PRIORIDAD, type Prioridad } from '../../../logica/reserva';
import { fechaLegible } from '../../../logica/zonaHoraria';
import { color, espacio, fuente, radio } from '../../../tema';

const ESTADO_HIPOTESIS = { PROPUESTA: 'Pendiente de valorar', APROBADA: 'Aprobada', RECHAZADA: 'Rechazada' };

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string | null | undefined }) {
  return (
    <View style={estilos.dato}>
      <Text style={estilos.datoEtiqueta}>{etiqueta}</Text>
      <Text style={estilos.datoValor}>{valor || '—'}</Text>
    </View>
  );
}

function Hipotesis({ h, alAccion }: { h: HipotesisFicha; alAccion: (fn: () => Promise<unknown>, ok: string) => void }) {
  const { token } = useMedico();
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(h.textoFinal ?? h.texto);
  return (
    <Tarjeta>
      <Text style={[estilos.etiquetaEstado, h.estado === 'APROBADA' && { color: color.ok }, h.estado === 'RECHAZADA' && { color: color.apagado }]}>
        {ESTADO_HIPOTESIS[h.estado]}{h.origen === 'IA' ? ' · propuesta por el asistente' : ' · escrita por ti'}{h.enviadaEn ? ' · enviada al paciente' : ''}
      </Text>
      {editando ? (
        <Campo etiqueta="Texto para el paciente" value={texto} onChangeText={setTexto} multiline />
      ) : (
        <Texto variante="cuerpo" estilo={[{ marginTop: 6 }, h.estado === 'RECHAZADA' && { textDecorationLine: 'line-through' }]}>{h.textoFinal ?? h.texto}</Texto>
      )}
      {!h.enviadaEn ? (
        <View style={estilos.acciones}>
          {editando ? (
            <Boton titulo="Guardar y aprobar" onPress={() => { setEditando(false); alAccion(() => api.medicoRevisarHipotesis(token, h.id, 'APROBAR', texto), 'Aprobada.'); }} />
          ) : h.estado !== 'APROBADA' ? (
            <Boton titulo="Aprobar" icono="checkmark" onPress={() => alAccion(() => api.medicoRevisarHipotesis(token, h.id, 'APROBAR'), 'Aprobada.')} />
          ) : null}
          {!editando ? <Boton titulo="Editar" variante="secundario" icono="create-outline" onPress={() => setEditando(true)} /> : null}
          {h.estado !== 'RECHAZADA' && !editando ? (
            <Boton titulo="Rechazar" variante="secundario" icono="close" onPress={() => alAccion(() => api.medicoRevisarHipotesis(token, h.id, 'RECHAZAR'), 'Rechazada.')} />
          ) : null}
          {h.estado === 'APROBADA' && !editando ? (
            <Boton titulo="Enviar al paciente" icono="send-outline" onPress={() => alAccion(() => api.medicoEnviarHipotesis(token, h.id), 'Enviada: el paciente la verá en «Información de mi médico» y recibirá un email.')} />
          ) : null}
        </View>
      ) : null}
    </Tarjeta>
  );
}

function Derivacion({ citaId, actual, alAccion }: { citaId: number; actual: number | null; alAccion: (fn: () => Promise<unknown>, ok: string) => void }) {
  const { token } = useMedico();
  const [otra, setOtra] = useState(false);
  const [especialidad, setEspecialidad] = useState('');
  const [comentario, setComentario] = useState('');
  return (
    <View style={{ marginTop: espacio.s }}>
      <Texto variante="fuerte">¿La derivación ha sido correcta?{actual !== null ? (actual ? ' — Sí' : ' — No') : ''}</Texto>
      <View style={estilos.acciones}>
        <Boton titulo="Sí" variante={actual === 1 ? 'primario' : 'secundario'} onPress={() => alAccion(() => api.medicoDerivacion(token, citaId, { correcta: true }), 'Gracias: anotado.')} />
        <Boton titulo="No" variante={actual === 0 ? 'primario' : 'secundario'} onPress={() => setOtra(true)} />
      </View>
      {otra ? (
        <>
          <Campo etiqueta="¿Qué especialidad habría sido la correcta?" value={especialidad} onChangeText={setEspecialidad} />
          <Campo etiqueta="Comentario (opcional)" value={comentario} onChangeText={setComentario} multiline />
          <Boton titulo="Guardar" deshabilitado={!especialidad.trim()} onPress={() => {
            setOtra(false);
            alAccion(() => api.medicoDerivacion(token, citaId, { correcta: false, especialidadCorrecta: especialidad.trim(), comentario: comentario.trim() || undefined }), 'Gracias: anotado para mejorar el asistente.');
          }} />
        </>
      ) : null}
    </View>
  );
}

export default function FichaDelPaciente() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token, alFallar } = useMedico();
  const [ficha, setFicha] = useState<FichaPaciente | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [nota, setNota] = useState('');
  const [nuevaHipotesis, setNuevaHipotesis] = useState('');
  const [verConversacion, setVerConversacion] = useState(false);

  const cargar = useCallback(() => {
    api.medicoFicha(token, Number(id)).then(setFicha, (e) => setError(alFallar(e)));
  }, [token, id, alFallar]);
  useEffect(cargar, [cargar]);

  const alAccion = useCallback((fn: () => Promise<unknown>, ok: string) => {
    setError(null);
    setAviso(null);
    fn().then(() => { setAviso(ok); cargar(); }, (e) => setError(alFallar(e)));
  }, [cargar, alFallar]);

  if (!ficha) return <Pantalla ancho="ancho">{error ? <MensajeError error={error} /> : <Cargando />}</Pantalla>;
  const p = ficha.paciente;
  const nombre = `${p.nombre} ${p.apellidos ?? ''}`.trim();
  const triaje = ficha.conversaciones[0];
  const solicitud = ficha.solicitudes[0];

  return (
    <Pantalla ancho="ancho">
      <Stack.Screen options={{ title: nombre }} />
      <Texto variante="titulo">{nombre}</Texto>
      <Texto variante="suave">{[edadLegible(p.edadMeses), p.sexo, p.idioma === 'en' ? 'Habla inglés' : null].filter(Boolean).join(' · ')}</Texto>
      <MensajeError error={error} />
      {aviso ? <Aviso tipo="ok">{aviso}</Aviso> : null}

      <Subtitulo>Datos</Subtitulo>
      <Tarjeta>
        <View style={estilos.datos}>
          <Dato etiqueta="Alergias" valor={p.alergias} />
          <Dato etiqueta="Medicación" valor={p.medicacion} />
          <Dato etiqueta="Pago" valor={p.tipoPago === 'ASEGURADORA' ? `Aseguradora${p.aseguradora ? `: ${p.aseguradora}` : ''}` : p.tipoPago === 'PRIVADO' ? 'Privado' : p.tipoPago} />
          {p.responsable ? <Dato etiqueta="Responsable" valor={`${p.responsable}${p.relacion ? ` (${p.relacion.toLowerCase()})` : ''}`} /> : null}
        </View>
      </Tarjeta>

      <Subtitulo>Resumen del asistente</Subtitulo>
      <Tarjeta>
        {solicitud?.prioridad ? <Text style={estilos.etiquetaEstado}>Prioridad: {ETIQUETA_PRIORIDAD[solicitud.prioridad as Prioridad]}</Text> : null}
        <Texto variante="cuerpo">{triaje?.resumen || solicitud?.resumen || 'Sin resumen: el paciente pidió cita sin hablar con el asistente.'}</Texto>
        {triaje?.especialidadSugerida ? (
          <Texto variante="suave" estilo={{ marginTop: espacio.s }}>
            Especialidad sugerida: {triaje.especialidadSugerida}{triaje.motivoDerivacion ? ` — ${triaje.motivoDerivacion}` : ''}
          </Texto>
        ) : null}
        {triaje ? <Texto variante="suave" estilo={{ marginTop: espacio.s }}>{triaje.senalesAlarma}</Texto> : null}
        {triaje ? <Boton titulo={verConversacion ? 'Ocultar conversación' : 'Ver la conversación completa'} variante="secundario" onPress={() => setVerConversacion(!verConversacion)} /> : null}
        {verConversacion ? triaje.mensajes.map((m, i) => (
          <View key={i} style={[estilos.burbuja, m.rol === 'paciente' ? estilos.delPaciente : estilos.delAsistente]}>
            <Text style={estilos.quien}>{m.rol === 'paciente' ? 'Paciente' : 'Asistente'}</Text>
            <Text style={estilos.mensaje}>{m.texto}</Text>
          </View>
        )) : null}
      </Tarjeta>

      {ficha.cuestionarios.length ? <Subtitulo>Cuestionario previo</Subtitulo> : null}
      {ficha.cuestionarios.map((q) => (
        <Tarjeta key={q.citaId}>
          <Texto variante="pequeno">Respondido el {fechaLegible(q.completadoEn)}</Texto>
          {q.respuestas.map((r) => (
            <View key={r.pregunta} style={{ marginTop: espacio.s }}>
              <Text style={estilos.etiquetaEstado}>{r.pregunta}</Text>
              <Text style={estilos.datoValor}>{r.respuesta}</Text>
            </View>
          ))}
        </Tarjeta>
      ))}

      <Subtitulo>Hipótesis a valorar</Subtitulo>
      <Aviso tipo="info">Son posibilidades preparadas para ti, no diagnósticos. El paciente no las ve salvo que las apruebes y pulses «Enviar al paciente».</Aviso>
      {ficha.hipotesis.length === 0 ? <Texto variante="suave">No hay hipótesis.</Texto> : ficha.hipotesis.map((h) => <Hipotesis key={h.id} h={h} alAccion={alAccion} />)}
      <Campo etiqueta="Añadir una hipótesis o información para el paciente" value={nuevaHipotesis} onChangeText={setNuevaHipotesis} multiline />
      <Boton titulo="Añadir" variante="secundario" deshabilitado={nuevaHipotesis.trim().length < 3} onPress={() => {
        const texto = nuevaHipotesis.trim();
        setNuevaHipotesis('');
        alAccion(() => api.medicoNuevaHipotesis(token, p.id, texto), 'Añadida y aprobada. Pulsa «Enviar al paciente» cuando quieras que la vea.');
      }} />

      <Subtitulo>Documentos</Subtitulo>
      {ficha.documentos.length === 0 ? <Texto variante="suave">El paciente no ha subido documentos.</Texto> : ficha.documentos.map((d) => (
        <FilaNavegable key={d.id} icono="document-attach-outline" titulo={d.nombre}
          detalle={`${fechaLegible(d.subidoEn)} · ${Math.max(1, Math.round(d.tamano / 1024))} KB · Abrir`}
          onPress={() => api.medicoEnlaceDocumento(token, d.id).then(({ url }) => Linking.openURL(`${BASE}${url}`), (e) => setError(alFallar(e)))} />
      ))}

      <Subtitulo>Citas contigo</Subtitulo>
      {ficha.citas.length === 0 ? <Texto variante="suave">Todavía no hay citas (solo solicitud).</Texto> : ficha.citas.map((c) => (
        <Tarjeta key={c.id}>
          <Texto variante="fuerte">{fechaLegible(c.inicio)}</Texto>
          <Texto variante="suave">{c.modalidad === 'VIDEOLLAMADA' ? 'Videollamada' : 'Presencial'} · {c.estado.toLowerCase()}</Texto>
          {c.estado !== 'CANCELADA' ? <Derivacion citaId={c.id} actual={c.derivacionCorrecta} alAccion={alAccion} /> : null}
        </Tarjeta>
      ))}

      <Subtitulo>Notas privadas</Subtitulo>
      <Texto variante="suave">Solo las ves tú. No las ve el paciente ni los gestores.</Texto>
      <Campo etiqueta="Nueva nota" value={nota} onChangeText={setNota} multiline />
      <Boton titulo="Guardar nota" variante="secundario" deshabilitado={!nota.trim()} onPress={() => {
        const texto = nota.trim();
        setNota('');
        alAccion(() => api.medicoNota(token, p.id, texto), 'Nota guardada.');
      }} />
      {ficha.notas.map((n) => (
        <Tarjeta key={n.id}>
          <Texto variante="pequeno">{fechaLegible(n.creadaEn)}</Texto>
          <Texto variante="cuerpo">{n.texto}</Texto>
        </Tarjeta>
      ))}
      <Pressable accessibilityRole="button" onPress={cargar} style={{ padding: espacio.m }}>
        <Text style={{ color: color.granate, fontFamily: fuente.sansMedia, textAlign: 'center' }}>Actualizar la ficha</Text>
      </Pressable>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  datos: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.m },
  dato: { minWidth: 200, flex: 1 },
  datoEtiqueta: { fontFamily: fuente.sansMedia, fontSize: 13, color: color.texto, textTransform: 'uppercase', letterSpacing: 0.5 },
  datoValor: { fontFamily: fuente.sans, fontSize: 17, color: color.tinta, marginTop: 2 },
  etiquetaEstado: { fontFamily: fuente.sansMedia, fontSize: 14, color: color.granate },
  acciones: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginTop: espacio.s },
  burbuja: { borderRadius: radio, padding: espacio.m, marginTop: espacio.s, maxWidth: '90%' },
  delPaciente: { backgroundColor: color.granateSuave, alignSelf: 'flex-end' },
  delAsistente: { backgroundColor: color.crema, alignSelf: 'flex-start' },
  quien: { fontFamily: fuente.sansMedia, fontSize: 13, color: color.texto, marginBottom: 2 },
  mensaje: { fontFamily: fuente.sans, fontSize: 16, color: color.tinta, lineHeight: 22 },
});
