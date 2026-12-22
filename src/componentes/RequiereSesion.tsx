// Aviso para entrar con el email antes de pedir cita (no se pierde lo que ya se hizo, p. ej. la conversación).
import { router } from 'expo-router';
import { View } from 'react-native';
import { usePreferencias } from '../estado/preferencias';
import { useRutaActual } from '../utilidades/rutaActual';
import { color, espacio, radio } from '../tema';
import { Boton, Icono, Texto } from './ui';

export function RequiereSesion() {
  const { t } = usePreferencias();
  const ruta = useRutaActual();
  return (
    <View style={{ backgroundColor: color.blanco, borderRadius: radio + 4, borderWidth: 1, borderColor: color.borde, padding: espacio.l, alignItems: 'center', gap: espacio.m }}>
      <Icono nombre="mail-outline" tam={48} />
      <Texto variante="tituloTarjeta" estilo={{ textAlign: 'center' }}>{t.entrar.titulo}</Texto>
      <Texto variante="cuerpo" estilo={{ textAlign: 'center' }}>{t.entrar.paraPedir}</Texto>
      <View style={{ alignSelf: 'stretch' }}>
        <Boton titulo={t.entrar.boton} icono="mail" onPress={() => router.push({ pathname: '/entrar', params: { volver: ruta } })} />
      </View>
    </View>
  );
}
