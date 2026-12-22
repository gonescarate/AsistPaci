// Resultados para dirección (BLOQUE 9). Siempre separados: datos REALES y SIMULADOS (demo y pruebas).
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { api, BASE, type BloqueResultados, type Resultados } from '../../../api/cliente';
import { SinSesionStaff } from '../../../componentes/ZonaStaff';
import { Aviso, Boton, Campo, Cargando, MensajeError, Pantalla, Selector, Subtitulo, Tarjeta, Texto } from '../../../componentes/ui';
import { useSesion } from '../../../estado/sesion';
import { color, espacio, fuente } from '../../../tema';

function Cifra({ titulo, valor, detalle }: { titulo: string; valor: string | number; detalle?: string }) {
  return (
    <View style={estilos.cifra}>
      <Text style={estilos.cifraValor}>{valor}</Text>
      <Text style={estilos.cifraTitulo}>{titulo}</Text>
      {detalle ? <Text style={estilos.cifraDetalle}>{detalle}</Text> : null}
    </View>
  );
}

function Tabla({ cabeceras, filas }: { cabeceras: string[]; filas: (string | number)[][] }) {
  return (
    <View>
      <View style={[estilos.fila, estilos.cabecera]}>{cabeceras.map((c, i) => <Text key={c} style={[estilos.celda, i === 0 && estilos.primera, estilos.celdaCabecera]}>{c}</Text>)}</View>
      {filas.map((f, j) => (
        <View key={j} style={estilos.fila}>{f.map((v, i) => <Text key={i} style={[estilos.celda, i === 0 && estilos.primera]}>{v}</Text>)}</View>
      ))}
    </View>
  );
}

function Bloque({ b, agrupacion }: { b: BloqueResultados; agrupacion: 'dia' | 'semana' }) {
  const nada = b.totales.conversaciones + b.totales.solicitudes + b.totales.citas === 0;
  if (nada) return <Texto variante="cuerpo">No hay datos {b.datos === 'REAL' ? 'reales' : 'simulados'} en estas fechas.</Texto>;
  return (
    <>
      <View style={estilos.cifras}>
        <Cifra titulo="Conversaciones" valor={b.totales.conversaciones} />
        <Cifra titulo="Solicitudes" valor={b.totales.solicitudes} />
        <Cifra titulo="Citas" valor={b.totales.citas} />
        <Cifra titulo="Derivaciones correctas" valor={b.derivaciones.porcentajeCorrectas === null ? '—' : `${b.derivaciones.porcentajeCorrectas} %`}
          detalle={`${b.derivaciones.correctas} de ${b.derivaciones.valoradas} valoradas por los médicos`} />
        <Cifra titulo="Urgencias detectadas" valor={b.urgencias.llamar112 + b.urgencias.urgenciasMemorial}
          detalle={`112: ${b.urgencias.llamar112} · Urgencias del Memorial: ${b.urgencias.urgenciasMemorial}`} />
        <Cifra titulo="De solicitud a cita" valor={b.tiempoMedioSolicitudACitaHoras === null ? '—' : `${b.tiempoMedioSolicitudACitaHoras} h`} detalle="Tiempo medio" />
        <Cifra titulo="«Hablar con una persona»" valor={b.hablarConPersona.usos} detalle="Veces que se usó" />
        <Cifra titulo="Valoración media" valor={b.valoracion.media === null ? '—' : `${b.valoracion.media} / 5`} detalle={`${b.valoracion.numero} valoraciones`} />
        <Cifra titulo="Llamadas evitadas (estimación)" valor={b.llamadasEvitadas} detalle="Solicitudes que llegaron con el resumen completo" />
      </View>

      <Subtitulo>{agrupacion === 'semana' ? 'Por semana (lunes)' : 'Por día'}</Subtitulo>
      <Tabla cabeceras={['Periodo', 'Conversaciones', 'Solicitudes', 'Citas']}
        filas={b.porPeriodo.map((p) => [p.periodo, p.conversaciones, p.solicitudes, p.citas])} />

      <Subtitulo>Por especialidad</Subtitulo>
      <Tabla cabeceras={['Especialidad', 'Conversaciones', 'Solicitudes', 'Citas']}
        filas={b.porEspecialidad.slice(0, 15).map((e) => [e.especialidad, e.conversaciones, e.solicitudes, e.citas])} />

      <Subtitulo>Principales correcciones de los médicos</Subtitulo>
      {b.derivaciones.correcciones.length === 0 ? <Texto variante="suave">Ninguna.</Texto> : (
        <Tabla cabeceras={['El asistente propuso', 'El médico indica', 'Veces']} filas={b.derivaciones.correcciones.map((c) => [c.de, c.a, c.veces])} />
      )}
    </>
  );
}

export default function PanelResultados() {
  const { tokenStaff } = useSesion();
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [agrupacion, setAgrupacion] = useState<'dia' | 'semana'>('dia');
  const [datos, setDatos] = useState<'REAL' | 'SIMULADO'>('REAL');
  const [r, setR] = useState<Resultados | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtros = useCallback(() => {
    const f: Record<string, string> = { agrupacion };
    if (/^\d{4}-\d{2}-\d{2}$/.test(desde)) f.desde = desde;
    if (/^\d{4}-\d{2}-\d{2}$/.test(hasta)) f.hasta = hasta;
    return f;
  }, [desde, hasta, agrupacion]);

  const cargar = useCallback(() => {
    if (tokenStaff) api.resultados(tokenStaff, filtros()).then(setR, (e: Error) => setError(e.message));
  }, [tokenStaff, filtros]);
  useFocusEffect(cargar);

  async function descargarCsv() {
    setError(null);
    try {
      const res = await fetch(`${BASE}/api/admin/resultados.csv?${new URLSearchParams(filtros()).toString()}`, { headers: { Authorization: `Bearer ${tokenStaff}` } });
      if (!res.ok) throw new Error(`Error ${res.status}`);
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? 'resultados.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!tokenStaff) return <Pantalla><SinSesionStaff /></Pantalla>;
  return (
    <Pantalla ancho="ancho">
      <Texto variante="titulo">Resultados</Texto>
      <View style={{ flexDirection: 'row', gap: espacio.m, flexWrap: 'wrap' }}>
        <View style={{ flex: 1, minWidth: 180 }}><Campo etiqueta="Desde (AAAA-MM-DD)" value={desde} onChangeText={setDesde} placeholder="últimos 30 días" autoCapitalize="none" /></View>
        <View style={{ flex: 1, minWidth: 180 }}><Campo etiqueta="Hasta (AAAA-MM-DD)" value={hasta} onChangeText={setHasta} placeholder="hoy" autoCapitalize="none" /></View>
      </View>
      <Selector etiqueta="Agrupar por" valor={agrupacion} onCambio={setAgrupacion} opciones={[{ valor: 'dia', etiqueta: 'Día' }, { valor: 'semana', etiqueta: 'Semana' }]} />
      <Boton titulo="Ver resultados" icono="refresh" onPress={cargar} />
      {Platform.OS === 'web' ? <Boton titulo="Descargar CSV" icono="download-outline" variante="secundario" onPress={descargarCsv} /> : null}
      <MensajeError error={error} />
      {!r && !error ? <Cargando /> : null}
      {r ? (
        <>
          <Texto variante="suave" estilo={{ marginTop: espacio.m }}>Del {r.desde} al {r.hasta}</Texto>
          <Selector valor={datos} onCambio={setDatos} opciones={[{ valor: 'REAL', etiqueta: 'Datos reales' }, { valor: 'SIMULADO', etiqueta: 'Datos simulados (demo)' }]} />
          {datos === 'SIMULADO' ? <Aviso tipo="aviso">Datos SIMULADOS: demo, pacientes ficticios y agendas simuladas. No los mezcles con los reales.</Aviso> : null}
          <Tarjeta><Bloque b={datos === 'REAL' ? r.real : r.simulado} agrupacion={r.agrupacion} /></Tarjeta>
        </>
      ) : null}
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  cifras: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.m },
  cifra: { minWidth: 160, flex: 1, backgroundColor: color.arena, borderRadius: 10, padding: espacio.m },
  cifraValor: { fontFamily: fuente.serif, fontSize: 30, color: color.granate },
  cifraTitulo: { fontFamily: fuente.sansMedia, fontSize: 15, color: color.tinta, marginTop: 2 },
  cifraDetalle: { fontFamily: fuente.sans, fontSize: 13, color: color.texto, marginTop: 2 },
  fila: { flexDirection: 'row', borderBottomWidth: 1, borderColor: color.borde, paddingVertical: 8 },
  cabecera: { borderBottomWidth: 2, borderColor: color.rosa },
  celda: { flex: 1, fontFamily: fuente.sans, fontSize: 15, color: color.tinta, textAlign: 'right' },
  primera: { flex: 2, textAlign: 'left' },
  celdaCabecera: { fontFamily: fuente.sansMedia, color: color.texto },
});
