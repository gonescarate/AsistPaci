// Una conversación guardada, para releerla.
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '../../../api/cliente';
import { Cargando, MensajeError, Pantalla, Texto } from '../../../componentes/ui';
import { usePreferencias } from '../../../estado/preferencias';
import { color, espacio, fuente } from '../../../tema';

export default function Conversacion() {
  const { t } = usePreferencias();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [c, setC] = useState<Awaited<ReturnType<typeof api.conversacion>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.conversacion(Number(id)).then(setC, (e: Error) => setError(e.message));
  }, [id]);
  if (error) return <Pantalla><MensajeError error={error} /></Pantalla>;
  if (!c) return <Pantalla><Cargando /></Pantalla>;
  return (
    <Pantalla>
      {c.especialidad ? <Texto variante="etiqueta" estilo={{ marginBottom: espacio.m }}>{t.conversaciones.sugerida(c.especialidad)}</Texto> : null}
      {c.mensajes.map((m, i) => (
        <View key={i} style={[estilos.burbuja, m.rol === 'paciente' ? estilos.paciente : estilos.asistente]}>
          <Text style={estilos.quien}>{m.rol === 'paciente' ? t.conversaciones.tu : t.conversaciones.asistente}</Text>
          <Text style={[estilos.texto, m.rol === 'paciente' && { color: color.blanco }]}>{m.texto}</Text>
        </View>
      ))}
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  burbuja: { maxWidth: '88%', borderRadius: 18, paddingVertical: 10, paddingHorizontal: 16, marginBottom: espacio.s },
  paciente: { alignSelf: 'flex-end', backgroundColor: color.granate },
  asistente: { alignSelf: 'flex-start', backgroundColor: color.blanco, borderWidth: 1, borderColor: color.borde },
  quien: { fontFamily: fuente.sansMedia, fontSize: 12, color: color.apagado, marginBottom: 2 },
  texto: { fontFamily: fuente.sans, fontSize: 17, lineHeight: 25, color: color.tinta },
});
