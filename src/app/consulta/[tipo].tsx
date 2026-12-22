// Consultas sin síntomas (MEMORIAL.md §5): chequeo, viajero internacional, segunda opinión y paciente internacional.
// Hace falta sesión (los informes quedan en "Mis documentos").
import { router, Stack, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { api, type Documento, type TipoConsulta } from '../../api/cliente';
import { LineaParaQuien, PreguntaParaQuien } from '../../componentes/ParaQuien';
import { RequiereSesion } from '../../componentes/RequiereSesion';
import { Revision } from '../../componentes/Revision';
import { Aviso, Boton, Campo, Cargando, Icono, MensajeError, Pantalla, Paso, Selector, Texto } from '../../componentes/ui';
import { useAuth, useTitular } from '../../estado/auth';
import { usePreferencias } from '../../estado/preferencias';
import { useSesion } from '../../estado/sesion';
import { color, espacio, fuente } from '../../tema';
import { elegirDocumentos } from '../../utilidades/documentos';

const DOCUMENTOS: Record<TipoConsulta, 'no' | 'opcional' | 'obligatorio'> = {
  CHEQUEO: 'no', VIAJERO: 'no', SEGUNDA_OPINION: 'obligatorio', INTERNACIONAL: 'opcional',
};

export default function Consulta() {
  const { t } = usePreferencias();
  const { cuenta, cargando } = useAuth();
  const titular = useTitular();
  const { perfil } = useSesion();
  const { tipo: tipoParam } = useLocalSearchParams<{ tipo: TipoConsulta }>();
  const tipo: TipoConsulta = tipoParam in DOCUMENTOS ? tipoParam : 'CHEQUEO';
  const textos = t.consulta[tipo];
  const documentos = DOCUMENTOS[tipo];
  const [motivo, setMotivo] = useState('');
  const [pais, setPais] = useState('');
  const [destino, setDestino] = useState('');
  const [fechaViaje, setFechaViaje] = useState('');
  const [idioma, setIdioma] = useState<'es' | 'en' | null>(null);
  const [docs, setDocs] = useState<Documento[]>([]);
  const [revisando, setRevisando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviada, setEnviada] = useState<string | null>(null);
  const cabecera = <Stack.Screen options={{ title: textos.titulo }} />;

  if (cargando) return <Pantalla>{cabecera}<Cargando /></Pantalla>;
  if (!cuenta) return <Pantalla>{cabecera}<RequiereSesion /></Pantalla>;
  if (!titular || !perfil) return <Pantalla>{cabecera}<PreguntaParaQuien /></Pantalla>;

  async function anadirDocumento() {
    try {
      setDocs([...docs, ...(await elegirDocumentos())]);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function enviar() {
    setError(null);
    setEnviando(true);
    try {
      const r = await api.crearConsulta({
        tipo, pacienteId: perfil!.id, motivo: motivo.trim() || undefined, pais: pais.trim() || undefined,
        destinoViaje: destino.trim() || undefined, fechaViaje: fechaViaje.trim() || undefined,
        idiomaInformes: idioma ?? undefined, documentos: docs, aceptaPrivacidad: true,
      });
      setEnviada(r.equipoDestino);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  const irA = (ruta: string) => { router.dismissAll(); router.navigate(ruta as Href); };

  if (enviada) {
    return (
      <Pantalla>
        {cabecera}
        <Aviso tipo="ok">{t.consulta.recibida(enviada)}</Aviso>
        <Boton titulo={t.cuenta.pedidos} icono="list" onPress={() => irA('/cuenta/pedidos')} />
        <Boton titulo={t.comun.volverInicio} variante="secundario" onPress={() => irA('/(tabs)')} />
      </Pantalla>
    );
  }

  if (revisando) {
    return (
      <Pantalla>
        {cabecera}
        <Revision
          filas={[
            { etiqueta: t.revision.paciente, valor: `${perfil.nombre} ${perfil.apellidos ?? ''}`.trim() },
            { etiqueta: t.revision.motivo, valor: [textos.titulo, motivo.trim()].filter(Boolean).join(' · ') },
            { etiqueta: t.revision.destino, valor: [destino.trim(), fechaViaje.trim()].filter(Boolean).join(' · ') },
            { etiqueta: t.revision.pais, valor: pais.trim() },
            { etiqueta: t.revision.documentos, valor: docs.map((d) => d.nombre).join(', ') },
            { etiqueta: t.revision.telefono, valor: titular.telefono ?? '' },
          ]}
          onEnviar={enviar} onCorregir={() => setRevisando(false)} enviando={enviando} error={error}
        />
      </Pantalla>
    );
  }

  function aRevision() {
    setError(null);
    if (tipo === 'SEGUNDA_OPINION' && docs.length === 0) return setError(`${t.consulta.anadir}.`);
    if (tipo === 'INTERNACIONAL' && !pais.trim()) return setError(t.consulta.pais);
    if (docs.length > 0 && !idioma && documentos !== 'no') return setError(t.consulta.idiomaInformes);
    setRevisando(true);
  }

  let n = 1;
  return (
    <Pantalla>
      {cabecera}
      <LineaParaQuien />
      <Texto variante="cuerpo" estilo={{ marginBottom: espacio.s }}>{textos.intro}</Texto>
      <Paso numero={n++} titulo={t.consulta.cuentanos}>
        {tipo === 'VIAJERO' ? (
          <>
            <Campo etiqueta={t.consulta.destino} value={destino} onChangeText={setDestino} placeholder={t.consulta.destinoEj} />
            <Campo etiqueta={t.consulta.fechas} value={fechaViaje} onChangeText={setFechaViaje} placeholder={t.consulta.fechasEj} />
          </>
        ) : null}
        {tipo === 'INTERNACIONAL' ? <Campo etiqueta={t.consulta.pais} value={pais} onChangeText={setPais} /> : null}
        <Campo etiqueta={tipo === 'SEGUNDA_OPINION' ? t.consulta.diagnostico : t.consulta.motivo} value={motivo} onChangeText={setMotivo} multiline />
      </Paso>

      {documentos !== 'no' ? (
        <Paso numero={n++} titulo={`${t.consulta.informes}${documentos === 'opcional' ? ` ${t.consulta.opcional}` : ''}`}>
          <Selector etiqueta={t.consulta.idiomaInformes} valor={idioma} onCambio={setIdioma}
            opciones={[{ valor: 'es', etiqueta: t.idioma.es }, { valor: 'en', etiqueta: t.idioma.en }]} />
          {docs.map((d, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <Icono nombre="document-attach" tam={24} />
              <Texto variante="cuerpo" estilo={{ flex: 1 }} lineas={1}>{d.nombre}</Texto>
              <Text style={{ color: color.peligro, fontFamily: fuente.sansMedia, fontSize: 16, padding: 6 }}
                onPress={() => setDocs(docs.filter((_, j) => j !== i))} accessibilityRole="button">{t.consulta.quitar}</Text>
            </View>
          ))}
          <Boton titulo={t.consulta.anadir} icono="attach" variante="secundario" onPress={anadirDocumento} />
        </Paso>
      ) : null}

      <Aviso>{t.contacto.responsable(perfil.nombre, titular.nombre, titular.telefono ?? '')}</Aviso>
      <MensajeError error={error} />
      <Boton titulo={t.comun.revisar} flecha onPress={aRevision} />
    </Pantalla>
  );
}
