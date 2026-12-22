// ES | EN en la cabecera, como en la web del hospital (MEMORIAL.md §10).
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { usePreferencias } from '../estado/preferencias';
import type { Idioma } from '../i18n/textos';
import { color, fuente } from '../tema';

export function SelectorIdioma() {
  const { idioma, cambiarIdioma, t } = usePreferencias();
  return (
    <View style={estilos.caja}>
      {(['es', 'en'] as Idioma[]).map((i) => (
        <Pressable key={i} onPress={() => cambiarIdioma(i)} style={[estilos.opcion, idioma === i && estilos.activa]}
          accessibilityRole="radio" accessibilityState={{ selected: idioma === i }} aria-checked={idioma === i} accessibilityLabel={t.idioma[i]}>
          <Text style={[estilos.texto, idioma === i && { color: color.blanco }]}>{i.toUpperCase()}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  caja: { flexDirection: 'row', backgroundColor: color.arena, borderRadius: 999, padding: 3, marginRight: 12 },
  opcion: { paddingVertical: 7, paddingHorizontal: 13, borderRadius: 999 },
  activa: { backgroundColor: color.granate },
  texto: { fontFamily: fuente.sansFuerte, fontSize: 15, color: color.tinta },
});
