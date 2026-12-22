// Estado de lo pedido: tarjetas de estado comunes y la lista de lo pedido desde este dispositivo sin cuenta.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { api, type Seguimiento } from '../api/cliente';
import { usePreferencias } from '../estado/preferencias';
import { URL_MYCARE_WEB } from '../logica/hospital';
import { color, espacio, fuente, radio } from '../tema';
import { Boton, Icono, Subtitulo, Texto, type NombreIcono } from './ui';

const ESTILO_ESTADO: Record<string, { color: string; fondo: string; icono: NombreIcono }> = {
  PENDIENTE: { color: color.aviso, fondo: color.avisoSuave, icono: 'time-outline' },
  RECIBIDA: { color: color.aviso, fondo: color.avisoSuave, icono: 'time-outline' },
  CONTACTADO: { color: color.granate, fondo: color.granateSuave, icono: 'call-outline' },
  EN_REVISION: { color: color.granate, fondo: color.granateSuave, icono: 'search-outline' },
  CONFIRMADA: { color: color.ok, fondo: color.okSuave, icono: 'checkmark-circle' },
  PROGRAMADA: { color: color.ok, fondo: color.okSuave, icono: 'checkmark-circle' },
  RESPONDIDA: { color: color.ok, fondo: color.okSuave, icono: 'checkmark-circle' },
  DESCARTADA: { color: color.apagado, fondo: color.crema, icono: 'close-circle-outline' },
  CANCELADA: { color: color.apagado, fondo: color.crema, icono: 'close-circle-outline' },
};

export function fechaCorta(iso: string, idioma: string): string {
  const d = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z');
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString(idioma === 'en' ? 'en-GB' : 'es-ES', { day: 'numeric', month: 'long' });
}

export function TarjetaPedido({ tipo, titulo, subtitulo, creadoEn, estado, children }: {
  tipo: string; titulo: string; subtitulo?: string; creadoEn: string; estado: string | null; children?: React.ReactNode;
}) {
  const { t, idioma } = usePreferencias();
  const estilo = ESTILO_ESTADO[estado ?? 'PENDIENTE'] ?? ESTILO_ESTADO.PENDIENTE;
  return (
    <View style={estilos.tarjeta}>
      <Texto variante="etiqueta">{t.misCitas.tipos[tipo] ?? tipo}</Texto>
      <Text style={estilos.titulo}>{titulo}</Text>
      {subtitulo ? <Texto variante="suave">{subtitulo}</Texto> : null}
      <Texto variante="pequeno">{t.misCitas.pedidaEl(fechaCorta(creadoEn, idioma))}</Texto>
      {estado ? (
        <View style={[estilos.estado, { backgroundColor: estilo.fondo }]}>
          <Icono nombre={estilo.icono} tam={22} colorIcono={estilo.color} />
          <Text style={[estilos.estadoTexto, { color: estilo.color }]}>{t.misCitas.estados[estado] ?? estado}</Text>
        </View>
      ) : null}
      {children}
      {estado === 'CONFIRMADA' || estado === 'PROGRAMADA' ? <Boton titulo={t.hecho.mycare} variante="secundario" flecha onPress={() => Linking.openURL(URL_MYCARE_WEB)} /> : null}
    </View>
  );
}

// Lo pedido desde este dispositivo sin iniciar sesión (p. ej. "Le llamamos").
export function ListaDispositivo() {
  const { t, pedidos } = usePreferencias();
  const [estados, setEstados] = useState<Seguimiento[] | null>(null);
  const cargar = useCallback(() => {
    if (pedidos.length) api.seguimiento(pedidos.map((p) => p.codigo)).then(setEstados, () => undefined);
  }, [pedidos]);
  useFocusEffect(cargar);
  if (pedidos.length === 0) return null;
  return (
    <View>
      <Subtitulo>{t.cuenta.dispositivo}</Subtitulo>
      {pedidos.map((p) => (
        <TarjetaPedido key={p.codigo} tipo={p.tipo} titulo={p.titulo} creadoEn={p.creadoEn}
          estado={estados?.find((e) => e.codigo === p.codigo)?.estado ?? null} />
      ))}
      <Texto variante="pequeno" estilo={{ marginTop: espacio.s, textAlign: 'center' }}>{t.misCitas.privacidad}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { backgroundColor: color.blanco, borderRadius: radio, borderWidth: 1, borderColor: color.borde, padding: espacio.l, marginBottom: espacio.s + 2 },
  titulo: { fontFamily: fuente.serif, fontSize: 22, lineHeight: 28, color: color.tinta, marginTop: 4 },
  estado: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 16, marginTop: espacio.m, alignSelf: 'flex-start' },
  estadoTexto: { fontFamily: fuente.sansMedia, fontSize: 17 },
});
