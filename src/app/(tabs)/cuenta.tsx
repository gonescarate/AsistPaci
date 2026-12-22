// Mi cuenta (BLOQUE 1): datos, familiares, citas, conversaciones, documentos, información del médico, avisos y privacidad.
import { router } from 'expo-router';
import { View } from 'react-native';
import { irAHablarConPersona } from '../../componentes/BotonPersona';
import { ListaDispositivo } from '../../componentes/ListaDispositivo';
import { Boton, Cargando, FilaNavegable, Icono, Pantalla, Texto } from '../../componentes/ui';
import { useAuth, useTitular } from '../../estado/auth';
import { usePreferencias } from '../../estado/preferencias';
import { color, espacio } from '../../tema';

export default function MiCuenta() {
  const { t } = usePreferencias();
  const { cargando, cuenta, salir } = useAuth();
  const titular = useTitular();

  if (cargando) return <Pantalla><Cargando /></Pantalla>;

  if (!cuenta) {
    return (
      <Pantalla>
        <View style={{ alignItems: 'center', paddingVertical: espacio.l, gap: espacio.m }}>
          <Icono nombre="person-circle-outline" tam={72} colorIcono={color.rosa} />
          <Texto variante="cuerpo" estilo={{ textAlign: 'center' }}>{t.cuenta.sinSesion}</Texto>
        </View>
        <Boton titulo={t.entrar.boton} icono="mail" onPress={() => router.push('/entrar')} />
        <ListaDispositivo />
      </Pantalla>
    );
  }

  return (
    <Pantalla>
      <Texto variante="titulo">{titular ? t.cuenta.hola(titular.nombre) : t.cuenta.titulo}</Texto>
      <Texto variante="suave" estilo={{ marginBottom: espacio.m }}>{cuenta.email}</Texto>
      {!titular ? (
        <FilaNavegable icono="alert-circle" titulo={t.cuenta.completar} href="/cuenta/datos" />
      ) : null}
      <FilaNavegable icono="calendar-outline" titulo={t.cuenta.pedidos} detalle={t.cuenta.pedidosDetalle} href="/cuenta/pedidos" />
      <FilaNavegable icono="notifications-outline" titulo={t.cuenta.avisos}
        detalle={cuenta.avisosSinLeer ? t.cuenta.nuevos(cuenta.avisosSinLeer) : undefined} href="/cuenta/avisos" />
      <FilaNavegable icono="person-outline" titulo={t.cuenta.datos} detalle={t.cuenta.datosDetalle} href="/cuenta/datos" />
      <FilaNavegable icono="people-outline" titulo={t.cuenta.familiares} detalle={t.cuenta.familiaresDetalle} href="/cuenta/familiares" />
      <FilaNavegable icono="chatbubbles-outline" titulo={t.cuenta.conversaciones} detalle={t.cuenta.conversacionesDetalle} href="/cuenta/conversaciones" />
      <FilaNavegable icono="medkit-outline" titulo={t.cuenta.informacion} detalle={t.cuenta.informacionDetalle} href="/cuenta/informacion" />
      <FilaNavegable icono="document-text-outline" titulo={t.cuenta.documentos} detalle={t.cuenta.documentosDetalle} href="/cuenta/documentos" />
      <FilaNavegable icono="headset-outline" titulo={t.persona.boton} detalle={t.persona.detalle} onPress={() => irAHablarConPersona(false)} />
      <FilaNavegable icono="shield-checkmark-outline" titulo={t.cuenta.privacidad} detalle={t.cuenta.privacidadDetalle} href="/cuenta/privacidad" />
      <View style={{ height: espacio.m }} />
      <Boton titulo={t.cuenta.salir} icono="log-out-outline" variante="secundario" onPress={() => salir()} />
      <Boton titulo={t.cuenta.salirTodo} variante="secundario" onPress={() => salir(true)} />
      <ListaDispositivo />
    </Pantalla>
  );
}
