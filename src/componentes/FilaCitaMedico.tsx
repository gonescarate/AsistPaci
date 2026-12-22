// Una cita en la lista del médico: hora, paciente, edad, modalidad, motivo y prioridad. Toca para abrir la ficha.
import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { edadLegible, horaMadrid } from '../logica/medico';
import { ETIQUETA_PRIORIDAD, type Prioridad } from '../logica/reserva';
import { color, espacio, fuente, radio } from '../tema';

export interface CitaFila {
  id: number; inicio: string; modalidad: string; estado: string; pacienteId: number; paciente: string; apellidos: string | null;
  prioridad: number | null; motivo: string | null; edadMeses?: number | null;
}

export function FilaCitaMedico({ cita }: { cita: CitaFila }) {
  const preferente = cita.prioridad === 1;
  const nombre = `${cita.paciente} ${cita.apellidos ?? ''}`.trim();
  return (
    <Pressable
      onPress={() => router.push(`/medico/paciente/${cita.pacienteId}` as Href)}
      accessibilityRole="button"
      accessibilityLabel={`${horaMadrid(cita.inicio)}, ${nombre}. Abrir ficha`}
      style={({ pressed }) => [estilos.fila, pressed && { opacity: 0.8 }, cita.estado !== 'PROGRAMADA' && { opacity: 0.6 }]}
    >
      <Text style={estilos.hora}>{horaMadrid(cita.inicio)}</Text>
      <View style={{ flex: 1 }}>
        <Text style={estilos.nombre}>{nombre}</Text>
        <Text style={estilos.detalle}>
          {[cita.edadMeses !== undefined ? edadLegible(cita.edadMeses) : null, cita.modalidad === 'VIDEOLLAMADA' ? 'Videollamada' : 'Presencial',
            cita.estado !== 'PROGRAMADA' ? cita.estado.toLowerCase() : null].filter(Boolean).join(' · ')}
        </Text>
        {cita.motivo ? <Text style={estilos.motivo} numberOfLines={1}>{cita.motivo}</Text> : null}
      </View>
      {cita.prioridad ? (
        <Text style={[estilos.prioridad, preferente && { color: color.peligro, borderColor: color.peligro }]}>
          {ETIQUETA_PRIORIDAD[cita.prioridad as Prioridad]}
        </Text>
      ) : null}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, backgroundColor: color.blanco, borderRadius: radio,
    borderWidth: 1, borderColor: color.borde, padding: espacio.m, marginBottom: espacio.s },
  hora: { fontFamily: fuente.sansFuerte, fontSize: 20, color: color.granate, minWidth: 64 },
  nombre: { fontFamily: fuente.sansMedia, fontSize: 17, color: color.tinta },
  detalle: { fontFamily: fuente.sans, fontSize: 14, color: color.texto, marginTop: 2 },
  motivo: { fontFamily: fuente.sans, fontSize: 15, color: color.tinta, marginTop: 4 },
  prioridad: { fontFamily: fuente.sansMedia, fontSize: 13, color: color.granate, borderWidth: 1, borderColor: color.rosa,
    borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, overflow: 'hidden' },
});
