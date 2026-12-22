// "Mis citas": estado de lo que el paciente ha pedido desde este dispositivo.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { api, type Seguimiento } from '../../api/cliente';
import { Aviso, Boton, Cargando, Icono, MensajeError, Pantalla, Texto, type NombreIcono } from '../../componentes/ui';
import { usePreferencias } from '../../estado/preferencias';
import { URL_MYCARE_WEB } from '../../logica/hospital';
import { color, espacio, fuente, radio } from '../../tema';

const ESTILO_ESTADO: Record<string, { color: string; fondo: string; icono: NombreIcono }> = {
  PENDIENTE: { color: color.aviso, fondo: color.avisoSuave, icono: 'time-outline' },
  RECIBIDA: { color: color.aviso, fondo: color.avisoSuave, icono: 'time-outline' },
  CONTACTADO: { color: color.granate, fondo: color.granateSuave, icono: 'call-outline' },
  EN_REVISION: { color: color.granate, fondo: color.granateSuave, icono: 'search-outline' },
  CONFIRMADA: { color: color.ok, fondo: color.okSuave, icono: 'checkmark-circle' },
  RESPONDIDA: { color: color.ok, fondo: color.okSuave, icono: 'checkmark-circle' },
  DESCARTADA: { color: color.apagado, fondo: color.crema, icono: 'close-circle-outline' },
};

function fecha(iso: string, idioma: string): string {
  const d = new Date(iso.replace(' ', 'T') + (iso.includes('Z') ? '' : 'Z'));
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString(idioma === 'en' ? 'en-GB' : 'es-ES', { day: 'numeric', month: 'long' });
}

export default function MisCitas() {
  const { t, idioma, pedidos, borrarTodo } = usePreferencias();
  const [estados, setEstados] = useState<Seguimiento[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [borrado, setBorrado] = useState(false);

  const cargar = useCallback(() => {
    if (pedidos.length === 0) return;
    setError(null);
    api.seguimiento(pedidos.map((p) => p.codigo)).then(setEstados, (e: Error) => setError(e.message));
  }, [pedidos]);

  useFocusEffect(cargar);

  if (pedidos.length === 0) {
    return (
      <Pantalla>
        {borrado ? <Aviso tipo="ok">{t.misCitas.borrado}</Aviso> : null}
        <View style={estilos.vacio}>
          <Icono nombre="calendar-outline" tam={56} colorIcono={color.rosa} />
          <Texto variante="cuerpo" estilo={{ textAlign: 'center', marginTop: espacio.m }}>{t.misCitas.vacio}</Texto>
        </View>
        <Boton titulo={t.misCitas.pedir} flecha onPress={() => router.push('/centros')} />
      </Pantalla>
    );
  }

  return (
    <Pantalla>
      <Texto variante="titulo">{t.misCitas.titulo}</Texto>
      <MensajeError error={error} />
      {!estados && !error ? <Cargando /> : null}
      {pedidos.map((p) => {
        const s = estados?.find((e) => e.codigo === p.codigo);
        const estado = s?.estado ?? 'PENDIENTE';
        const estilo = ESTILO_ESTADO[estado] ?? ESTILO_ESTADO.PENDIENTE;
        return (
          <View key={p.codigo} style={estilos.tarjeta}>
            <Texto variante="etiqueta">{t.misCitas.tipos[p.tipo] ?? p.tipo}</Texto>
            <Text style={estilos.titulo}>{p.titulo}</Text>
            <Texto variante="pequeno">{t.misCitas.pedidaEl(fecha(p.creadoEn, idioma))}</Texto>
            {s ? (
              <View style={[estilos.estado, { backgroundColor: estilo.fondo }]}>
                <Icono nombre={estilo.icono} tam={22} colorIcono={estilo.color} />
                <Text style={[estilos.estadoTexto, { color: estilo.color }]}>{t.misCitas.estados[estado] ?? estado}</Text>
              </View>
            ) : null}
            {estado === 'CONFIRMADA' ? (
              <Boton titulo={t.hecho.mycare} variante="secundario" flecha onPress={() => Linking.openURL(URL_MYCARE_WEB)} />
            ) : null}
          </View>
        );
      })}
      <Boton titulo={t.misCitas.actualizar} icono="refresh" variante="secundario" onPress={cargar} />
      <Texto variante="pequeno" estilo={{ marginTop: espacio.l, textAlign: 'center' }}>{t.misCitas.privacidad}</Texto>
      <Text style={estilos.borrar} accessibilityRole="button"
        onPress={() => { borrarTodo(); setEstados(null); setBorrado(true); }}>{t.misCitas.borrar}</Text>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  vacio: { alignItems: 'center', paddingVertical: espacio.xxl },
  tarjeta: { backgroundColor: color.blanco, borderRadius: radio, borderWidth: 1, borderColor: color.borde, padding: espacio.l, marginBottom: espacio.s + 2 },
  titulo: { fontFamily: fuente.serif, fontSize: 22, lineHeight: 28, color: color.tinta, marginTop: 4 },
  estado: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 16, marginTop: espacio.m, alignSelf: 'flex-start' },
  estadoTexto: { fontFamily: fuente.sansMedia, fontSize: 17 },
  borrar: { fontFamily: fuente.sans, fontSize: 15, color: color.peligro, textAlign: 'center', textDecorationLine: 'underline', marginTop: espacio.m, padding: espacio.s },
});
