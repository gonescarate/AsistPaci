// Tamaño de letra (BLOQUE 6): botón "Aa" en la cabecera que va pasando por normal → grande → muy grande,
// y un selector completo para la pantalla de ayuda.
import { Pressable, StyleSheet, Text } from 'react-native';
import { usePreferencias, type TamanoLetra } from '../estado/preferencias';
import { color, fuente } from '../tema';
import { Selector } from './ui';

const ORDEN: TamanoLetra[] = ['normal', 'grande', 'muy_grande'];

function useNombres() {
  const { t } = usePreferencias();
  return { normal: t.accesibilidad.normal, grande: t.accesibilidad.grande, muy_grande: t.accesibilidad.muyGrande } as Record<TamanoLetra, string>;
}

export function BotonTamano() {
  const { tamanoLetra, cambiarTamano, t } = usePreferencias();
  const nombres = useNombres();
  const siguiente = ORDEN[(ORDEN.indexOf(tamanoLetra) + 1) % ORDEN.length];
  return (
    <Pressable onPress={() => cambiarTamano(siguiente)} accessibilityRole="button" accessibilityLabel={t.accesibilidad.cambiar(nombres[tamanoLetra])}
      style={({ focused }: { pressed: boolean; focused?: boolean }) => [estilos.boton, focused && { outlineStyle: 'solid', outlineWidth: 3, outlineColor: color.dorado } as object]}>
      <Text style={[estilos.texto, { fontSize: 14 + ORDEN.indexOf(tamanoLetra) * 3 }]}>Aa</Text>
    </Pressable>
  );
}

export function SelectorTamano() {
  const { tamanoLetra, cambiarTamano, t } = usePreferencias();
  const nombres = useNombres();
  return <Selector etiqueta={t.accesibilidad.tamano} valor={tamanoLetra} onCambio={cambiarTamano} opciones={ORDEN.map((v) => ({ valor: v, etiqueta: nombres[v] }))} />;
}

const estilos = StyleSheet.create({
  boton: { minWidth: 44, height: 38, borderRadius: 999, backgroundColor: color.arena, alignItems: 'center', justifyContent: 'center', marginRight: 8, paddingHorizontal: 10 },
  texto: { fontFamily: fuente.sansFuerte, color: color.granate },
});
