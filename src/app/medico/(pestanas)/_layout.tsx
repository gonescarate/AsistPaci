// Pestañas del médico: Hoy, Calendario, Mis pacientes y Mi agenda.
import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';
import { Pressable, Text, type ColorValue } from 'react-native';
import { useMedico } from '../../../estado/medico';
import { color, fuente } from '../../../tema';

type Icono = ComponentProps<typeof Ionicons>['name'];

function icono(lleno: Icono, vacio: Icono) {
  function IconoPestana({ color: c, focused }: { color: ColorValue; focused: boolean }) {
    return <Ionicons name={focused ? lleno : vacio} size={26} color={c as string} />;
  }
  return IconoPestana;
}

function BotonSalir() {
  const { nombre, salir } = useMedico();
  return (
    <Pressable onPress={salir} accessibilityRole="button" accessibilityLabel={`Cerrar sesión de ${nombre}`} style={{ paddingHorizontal: 16, paddingVertical: 8 }}>
      <Text style={{ fontFamily: fuente.sansMedia, color: color.granate, fontSize: 15 }}>Salir</Text>
    </Pressable>
  );
}

export default function PestanasMedico() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: color.blanco },
        headerTitleStyle: { fontFamily: fuente.serif, fontSize: 22, color: color.tinta },
        headerRight: () => <BotonSalir />,
        tabBarActiveTintColor: color.granate,
        tabBarInactiveTintColor: color.apagado,
        tabBarLabelStyle: { fontFamily: fuente.sansMedia, fontSize: 13 },
        tabBarStyle: { backgroundColor: color.blanco, borderTopColor: color.borde, minHeight: 64 },
        sceneStyle: { backgroundColor: color.arena },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Hoy', tabBarIcon: icono('today', 'today-outline') }} />
      <Tabs.Screen name="calendario" options={{ title: 'Calendario', tabBarIcon: icono('calendar', 'calendar-outline') }} />
      <Tabs.Screen name="pacientes" options={{ title: 'Mis pacientes', tabBarIcon: icono('people', 'people-outline') }} />
      <Tabs.Screen name="agenda" options={{ title: 'Mi agenda', tabBarIcon: icono('time', 'time-outline') }} />
    </Tabs>
  );
}
