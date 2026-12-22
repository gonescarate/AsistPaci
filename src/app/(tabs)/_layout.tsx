// Barra de pestañas inferior, como en cualquier app: Inicio, Consultar, Pedir cita, Mis citas y Urgencias.
import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import { Redirect, type Href } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';
import { View, type ColorValue } from 'react-native';
import { Marca } from '../../componentes/Marca';
import { SelectorIdioma } from '../../componentes/SelectorIdioma';
import { BotonTamano } from '../../componentes/SelectorTamano';
import { useT } from '../../estado/preferencias';
import { color, fuente } from '../../tema';

type Icono = ComponentProps<typeof Ionicons>['name'];

function icono(lleno: Icono, vacio: Icono) {
  function IconoPestana({ color: c, focused }: { color: ColorValue; focused: boolean }) {
    return <Ionicons name={focused ? lleno : vacio} size={27} color={c as string} />;
  }
  return IconoPestana;
}

// La app "MPC Médicos" (APP_VARIANT=medico) abre directamente la zona del médico.
const APP_MEDICO = Constants.expoConfig?.extra?.variante === 'medico';

export default function LayoutPestanas() {
  const t = useT();
  if (APP_MEDICO) return <Redirect href={'/medico' as Href} />;
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: color.blanco },
        headerTitleStyle: { fontFamily: fuente.serif, fontSize: 22, color: color.tinta },
        headerShadowVisible: true,
        headerRight: () => <View style={{ flexDirection: 'row', alignItems: 'center' }}><BotonTamano /><SelectorIdioma /></View>,
        tabBarActiveTintColor: color.granate,
        tabBarInactiveTintColor: color.apagado,
        tabBarLabelStyle: { fontFamily: fuente.sansMedia, fontSize: 13 },
        tabBarItemStyle: { paddingVertical: 6 },
        tabBarStyle: { backgroundColor: color.blanco, borderTopColor: color.borde, minHeight: 72 },
        sceneStyle: { backgroundColor: color.arena },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t.pestanas.inicio, headerTitle: () => <Marca />, tabBarIcon: icono('home', 'home-outline') }} />
      <Tabs.Screen name="chat" options={{ title: t.pestanas.consultar, headerTitle: t.titulos.consultar, tabBarIcon: icono('chatbubbles', 'chatbubbles-outline') }} />
      <Tabs.Screen name="centros" options={{ title: t.pestanas.pedirCita, headerTitle: t.titulos.pedirCita, tabBarIcon: icono('calendar', 'calendar-outline') }} />
      <Tabs.Screen name="cuenta" options={{ title: t.pestanas.misCitas, headerTitle: t.titulos.misCitas, tabBarIcon: icono('person-circle', 'person-circle-outline') }} />
      <Tabs.Screen
        name="urgencias"
        options={{ title: t.pestanas.urgencias, headerTitle: t.titulos.urgencias, tabBarActiveTintColor: color.peligro, tabBarIcon: icono('medkit', 'medkit-outline') }}
      />
    </Tabs>
  );
}
