// Contar qué me pasa: chat con el asistente (MEMORIAL.md §3, §4, §9, §10).
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, type MensajeChat, type RespuestaChat } from '../../api/cliente';
import { BotonDictar } from '../../componentes/BotonDictar';
import { BotonPersona, irAHablarConPersona } from '../../componentes/BotonPersona';
import { LineaParaQuien, PreguntaParaQuien } from '../../componentes/ParaQuien';
import { ValorarAsistente } from '../../componentes/ValorarAsistente';
import { Aviso, Boton, escalar, Icono, MensajeError, Texto } from '../../componentes/ui';
import { useAuth } from '../../estado/auth';
import { useEscala, usePreferencias } from '../../estado/preferencias';
import { useSesion } from '../../estado/sesion';
import { TEL_EMERGENCIAS, TEL_HOSPITAL } from '../../logica/hospital';
import { ANCHO, color, espacio, fuente, radio } from '../../tema';

function iniciales(nombre: string): string {
  return nombre.replace(/^(Dr\.|Dra\.|Prof\.)\s*/, '').split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('');
}

export default function Chat() {
  const { t } = usePreferencias();
  const { contextoChat, paraQuien, perfil, conversacion, setConversacion } = useSesion();
  const { cuenta, alEntrar } = useAuth();
  const [mensajes, setMensajes] = useState<MensajeChat[]>([]);
  const [ultima, setUltima] = useState<RespuestaChat | null>(null);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const k = useEscala();

  const saludo = paraQuien === 'OTRA_PERSONA' && perfil ? t.chat.saludoOtra(perfil.nombre) : t.chat.saludo;
  const listo = paraQuien !== null;

  async function enviar(contenido = texto) {
    const tx = contenido.trim();
    if (!tx || enviando) return;
    const nuevos: MensajeChat[] = [...mensajes, { rol: 'paciente', texto: tx }];
    setMensajes(nuevos);
    setTexto('');
    setEnviando(true);
    setError(null);
    try {
      const r = await api.chat({
        mensajes: nuevos, contexto: contextoChat, conversacionId: conversacion?.id, clave: conversacion?.clave, pacienteId: perfil?.id,
      });
      const clave = r.clave ?? conversacion?.clave;
      setConversacion({ id: r.conversacionId, clave });
      // Hecha sin cuenta: al entrar, la conversación pasa a "Mis conversaciones" y a la solicitud de cita.
      if (!cuenta && r.clave) alEntrar(() => api.vincularConversacion(r.conversacionId, r.clave!).then(() => undefined));
      setMensajes([...nuevos, { rol: 'asistente', texto: r.mensaje }]);
      setUltima(r);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  const rec = ultima?.recomendacion;
  const irACita = (params: Record<string, string>) =>
    router.push({ pathname: '/cita/nueva', params: { ...params, resumenTriaje: rec?.resumenTriaje ?? '', prioridad: String(rec?.prioridad ?? 3) } });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.arena }} edges={['left', 'right']}>
      {/* Bloque 6: "Hablar con una persona", siempre visible arriba del chat. */}
      <View style={estilos.barraPersona}>
        <View style={estilos.columna}><BotonPersona desdeChat={mensajes.length > 0} /></View>
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
        <ScrollView ref={scroll} contentContainerStyle={estilos.lista} onContentSizeChange={() => scroll.current?.scrollToEnd()}
          keyboardShouldPersistTaps="handled">
          <View style={estilos.columna}>
            {!listo ? <PreguntaParaQuien /> : (
              <>
                <LineaParaQuien />
                <View style={estilos.cabecera}>
                  <View style={estilos.avatarAsistente}><Icono nombre="heart-outline" colorIcono={color.blanco} tam={20} /></View>
                  <View style={{ flex: 1 }}>
                    <Texto variante="fuerte">{t.chat.asistente}</Texto>
                    <Texto variante="pequeno">{t.chat.aviso}</Texto>
                  </View>
                </View>

                {[{ rol: 'asistente' as const, texto: saludo }, ...mensajes].map((m, i) => (
                  <View key={i} style={[estilos.burbuja, m.rol === 'paciente' ? estilos.paciente : estilos.asistente]}>
                    <Text style={[escalar(estilos.burbujaTexto, k), m.rol === 'paciente' && { color: color.blanco }]}>{m.texto}</Text>
                  </View>
                ))}
                {enviando ? (
                  <View style={[estilos.burbuja, estilos.asistente]}><Text style={[escalar(estilos.burbujaTexto, k), { color: color.apagado }]} accessibilityLiveRegion="polite">{t.chat.escribiendo}</Text></View>
                ) : null}

                {mensajes.length === 0 ? (
                  <View style={estilos.sugerencias}>
                    <Texto variante="etiqueta">{t.chat.empezar}</Texto>
                    {t.chat.sugerencias.map((s) => (
                      <Pressable key={s} style={estilos.sugerencia} onPress={() => enviar(s)} accessibilityRole="button">
                        <Text style={escalar(estilos.sugerenciaTexto, k)}>{s}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}

                {ultima?.urgencia ? (
                  <View style={{ marginTop: espacio.s }}>
                    {ultima.urgencia.nivel === 'EMERGENCIA_112' ? (
                      <Boton titulo={t.chat.llamar112} icono="call" variante="peligro" onPress={() => Linking.openURL(TEL_EMERGENCIAS)} />
                    ) : null}
                    <Boton titulo={t.chat.irUrgencias} variante="secundario" flecha onPress={() => router.push('/urgencias')} />
                  </View>
                ) : null}

                {ultima?.fueraDePiloto ? (
                  <View style={{ marginTop: espacio.s }}>
                    <Boton titulo={t.persona.boton} icono="headset" onPress={() => irAHablarConPersona(true)} />
                    <Boton titulo={t.persona.llamarAhora} icono="call" variante="secundario" onPress={() => Linking.openURL(TEL_HOSPITAL)} />
                  </View>
                ) : null}

                {ultima?.contenido ? (
                  <Pressable onPress={() => Linking.openURL(ultima.contenido!.url)} accessibilityRole="link">
                    <Aviso>Nexus Health · {ultima.contenido.titulo} ↗</Aviso>
                  </Pressable>
                ) : null}

                {rec ? (
                  <View style={estilos.recomendacion}>
                    <Texto variante="etiqueta">{t.chat.recomendamos}</Texto>
                    <Text style={estilos.recTitulo}>{rec.especialidad}</Text>
                    {rec.subespecialidad ? <Texto variante="suave">{rec.subespecialidad}</Texto> : null}
                    <View style={{ marginTop: espacio.m }}>
                      {rec.profesionales.map((p) => (
                        <Pressable key={p.id} style={estilos.medico} onPress={() => irACita({ profesionalId: String(p.id) })} accessibilityRole="button">
                          <View style={estilos.avatarMedico}><Text style={estilos.avatarMedicoTexto}>{iniciales(p.nombre)}</Text></View>
                          <View style={{ flex: 1 }}>
                            <Texto variante="fuerte">{p.nombre}</Texto>
                            {p.subespecialidad ? <Texto variante="pequeno">{p.subespecialidad}</Texto> : null}
                          </View>
                          <Texto variante="enlace">{t.chat.pedirCita}  →</Texto>
                        </Pressable>
                      ))}
                    </View>
                    <Boton titulo={rec.profesionales.length ? t.chat.asignar : t.chat.pedirDe(rec.especialidad)} variante="secundario"
                      onPress={() => irACita({ especialidadId: String(rec.especialidadId) })} />
                  </View>
                ) : null}
                {(rec || ultima?.fueraDePiloto) && conversacion ? <ValorarAsistente conversacionId={conversacion.id} clave={conversacion.clave} /> : null}
                <MensajeError error={error} />
              </>
            )}
          </View>
        </ScrollView>

        {listo ? (
          <View style={estilos.barraFondo}>
            <View style={[estilos.columna, estilos.barra]}>
              <TextInput style={escalar(estilos.entrada, k)} value={texto} onChangeText={setTexto} placeholder={t.chat.placeholder} multiline
                placeholderTextColor={color.apagado} accessibilityLabel={t.chat.placeholder}
                onKeyPress={(e) => {
                  // En el ordenador, Intro envía y Mayús+Intro hace salto de línea.
                  const ev = e.nativeEvent as { key: string; shiftKey?: boolean };
                  if (Platform.OS === 'web' && ev.key === 'Enter' && !ev.shiftKey) {
                    (e as unknown as { preventDefault: () => void }).preventDefault();
                    enviar();
                  }
                }} />
              <BotonDictar alTexto={(dicho) => setTexto((antes) => (antes ? `${antes} ${dicho}` : dicho))} />
              <Pressable onPress={() => enviar()} disabled={enviando || !texto.trim()}
                style={[estilos.enviar, (enviando || !texto.trim()) && { opacity: 0.35 }]} accessibilityRole="button" accessibilityLabel={t.chat.enviar}>
                <Icono nombre="arrow-up" colorIcono={color.blanco} tam={24} />
              </Pressable>
            </View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  lista: { padding: espacio.m, paddingBottom: espacio.l },
  barraPersona: { paddingHorizontal: espacio.m, paddingVertical: espacio.s, backgroundColor: color.blanco, borderBottomWidth: 1, borderColor: color.borde },
  columna: { width: '100%', maxWidth: ANCHO.normal, alignSelf: 'center' },
  cabecera: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: espacio.m, marginBottom: espacio.m,
    borderBottomWidth: 1, borderColor: color.borde },
  avatarAsistente: { width: 44, height: 44, borderRadius: 22, backgroundColor: color.granate, alignItems: 'center', justifyContent: 'center' },
  burbuja: { maxWidth: '88%', borderRadius: 18, paddingVertical: 12, paddingHorizontal: 16, marginBottom: espacio.s },
  burbujaTexto: { fontFamily: fuente.sans, fontSize: 18, lineHeight: 26, color: color.tinta },
  paciente: { alignSelf: 'flex-end', backgroundColor: color.granate, borderBottomRightRadius: 4 },
  asistente: { alignSelf: 'flex-start', backgroundColor: color.blanco, borderBottomLeftRadius: 4, borderWidth: 1, borderColor: color.borde },
  sugerencias: { marginTop: espacio.m, gap: espacio.s },
  sugerencia: { alignSelf: 'flex-start', borderWidth: 1.5, borderColor: color.rosa, borderRadius: 999, paddingVertical: 12, paddingHorizontal: 18, backgroundColor: color.blanco },
  sugerenciaTexto: { fontFamily: fuente.sans, color: color.granate, fontSize: 17 },
  recomendacion: { backgroundColor: color.blanco, borderRadius: radio, padding: espacio.l, marginTop: espacio.s,
    borderWidth: 1, borderColor: color.rosa, borderTopWidth: 4, borderTopColor: color.granate },
  recTitulo: { fontFamily: fuente.serif, fontSize: 24, lineHeight: 30, color: color.tinta, marginTop: 4 },
  medico: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderTopWidth: 1, borderColor: color.borde },
  avatarMedico: { width: 44, height: 44, borderRadius: 22, backgroundColor: color.granateSuave, alignItems: 'center', justifyContent: 'center' },
  avatarMedicoTexto: { fontFamily: fuente.serif, fontSize: 17, color: color.granate },
  barraFondo: { borderTopWidth: 1, borderColor: color.borde, backgroundColor: color.blanco },
  barra: { flexDirection: 'row', padding: espacio.s + 2, gap: espacio.s, alignItems: 'flex-end' },
  entrada: { flex: 1, maxHeight: 140, minHeight: 50, backgroundColor: color.arena, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 13,
    fontSize: 18, fontFamily: fuente.sans, color: color.tinta },
  enviar: { backgroundColor: color.granate, borderRadius: 25, width: 50, height: 50, alignItems: 'center', justifyContent: 'center' },
});
