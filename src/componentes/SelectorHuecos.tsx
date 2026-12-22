// Huecos libres agrupados por día (hora de Madrid), con botones grandes.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Hueco } from '../api/cliente';
import { usePreferencias } from '../estado/preferencias';
import { utcAMadrid, ZONA } from '../logica/zonaHoraria';
import { color, espacio, fuente } from '../tema';
import { Texto } from './ui';

const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function SelectorHuecos({ huecos, valor, onCambio, maxDias = 10 }: {
  huecos: Hueco[]; valor: string | null; onCambio: (inicio: string) => void; maxDias?: number;
}) {
  const { idioma } = usePreferencias();
  const porDia = new Map<string, Hueco[]>();
  for (const h of huecos) {
    const dia = utcAMadrid(new Date(h.inicio)).fecha;
    porDia.set(dia, [...(porDia.get(dia) ?? []), h]);
  }
  const dias = [...porDia.entries()].slice(0, maxDias);
  if (dias.length === 0) return <Texto variante="cuerpo">{idioma === 'en' ? 'No free slots.' : 'No hay huecos libres.'}</Texto>;
  return (
    <View style={{ gap: espacio.m }}>
      {dias.map(([dia, lista]) => (
        <View key={dia}>
          <Text style={estilos.dia}>
            {mayuscula(new Date(lista[0].inicio).toLocaleDateString(idioma === 'en' ? 'en-GB' : 'es-ES', { timeZone: ZONA, weekday: 'long', day: 'numeric', month: 'long' }))}
          </Text>
          <View style={estilos.horas}>
            {lista.map((h) => {
              const activo = h.inicio === valor;
              return (
                <Pressable key={h.inicio} onPress={() => onCambio(h.inicio)} style={[estilos.hora, activo && estilos.activa]}
                  accessibilityRole="radio" accessibilityState={{ selected: activo }}>
                  <Text style={[estilos.horaTexto, activo && { color: color.blanco }]}>
                    {utcAMadrid(new Date(h.inicio)).hora}{h.modalidad === 'VIDEOLLAMADA' ? ' 📹' : ''}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  dia: { fontFamily: fuente.sansMedia, fontSize: 16, color: color.tinta, marginBottom: 6 },
  horas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hora: { borderWidth: 1.5, borderColor: color.borde, backgroundColor: color.blanco, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14, minWidth: 74, alignItems: 'center' },
  activa: { backgroundColor: color.granate, borderColor: color.granate },
  horaTexto: { fontFamily: fuente.sansMedia, fontSize: 17, color: color.tinta },
});
