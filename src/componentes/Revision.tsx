// "Comprueba que todo está bien": resumen antes de enviar, con el consentimiento de privacidad (RGPD).
import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { usePreferencias } from '../estado/preferencias';
import { color, espacio, fuente, radio } from '../tema';
import { Boton, Casilla, MensajeError, Texto } from './ui';

export const URL_PRIVACIDAD = 'https://www.memorialpubliocordon.com/politica-privacidad/';

export function Revision({ filas, onEnviar, onCorregir, enviando, error }: {
  filas: { etiqueta: string; valor: string }[];
  onEnviar: () => void;
  onCorregir: () => void;
  enviando: boolean;
  error: string | null;
}) {
  const { t } = usePreferencias();
  const [acepto, setAcepto] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  return (
    <View>
      <Texto variante="titulo">{t.revision.titulo}</Texto>
      <View style={estilos.caja}>
        {filas.filter((f) => f.valor).map((f, i) => (
          <View key={f.etiqueta} style={[estilos.fila, i > 0 && estilos.separador]}>
            <Texto variante="pequeno">{f.etiqueta}</Texto>
            <Text style={estilos.valor}>{f.valor}</Text>
          </View>
        ))}
      </View>

      <View style={estilos.privacidad}>
        <Casilla marcada={acepto} onCambio={(v) => { setAcepto(v); setAviso(null); }} texto={t.revision.acepto} />
        <Text style={estilos.enlace} onPress={() => Linking.openURL(URL_PRIVACIDAD)} accessibilityRole="link">{t.revision.politica} ↗</Text>
      </View>

      <MensajeError error={aviso ?? error} />
      <Boton titulo={t.revision.confirmar} icono="send" cargando={enviando}
        onPress={() => (acepto ? onEnviar() : setAviso(t.revision.errAcepto))} />
      <Boton titulo={t.revision.corregir} variante="secundario" onPress={onCorregir} />
    </View>
  );
}

const estilos = StyleSheet.create({
  caja: { backgroundColor: color.blanco, borderRadius: radio, borderWidth: 1, borderColor: color.borde, paddingHorizontal: espacio.l, marginVertical: espacio.m },
  fila: { paddingVertical: 14 },
  separador: { borderTopWidth: 1, borderColor: color.borde },
  valor: { fontFamily: fuente.sansMedia, fontSize: 18, lineHeight: 24, color: color.tinta, marginTop: 2 },
  privacidad: { backgroundColor: color.granateSuave, borderRadius: radio, padding: espacio.m, marginBottom: espacio.s },
  enlace: { fontFamily: fuente.sansMedia, fontSize: 16, color: color.granate, textDecorationLine: 'underline', marginTop: espacio.s, marginLeft: 44 },
});
