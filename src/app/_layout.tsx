import { FrankRuhlLibre_500Medium, FrankRuhlLibre_600SemiBold } from '@expo-google-fonts/frank-ruhl-libre';
import { Roboto_400Regular, Roboto_500Medium, Roboto_700Bold } from '@expo-google-fonts/roboto';
import { useFonts } from 'expo-font';
import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View } from 'react-native';
import { ProveedorAuth } from '../estado/auth';
import { ProveedorPreferencias, useT } from '../estado/preferencias';
import { ProveedorSesion } from '../estado/sesion';
import { ANCHO, color, fuente } from '../tema';

function Navegacion() {
  const t = useT();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: color.blanco },
        headerTintColor: color.granate,
        headerTitleStyle: { fontFamily: fuente.serif, fontSize: 22, color: color.tinta },
        headerBackButtonDisplayMode: 'default',
        headerBackTitle: t.comun.atras,
        contentStyle: { backgroundColor: color.arena },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: t.pestanas.inicio }} />
      <Stack.Screen name="ayuda" options={{ title: t.titulos.ayuda }} />
      <Stack.Screen name="para-otra" options={{ title: t.titulos.paraOtra }} />
      <Stack.Screen name="especialidad/[id]" options={{ title: t.titulos.especialidad }} />
      <Stack.Screen name="cita/nueva" options={{ title: t.titulos.nuevaCita }} />
      <Stack.Screen name="cita/confirmada" options={{ title: t.titulos.hecho, headerBackVisible: false }} />
      <Stack.Screen name="consulta/[tipo]" options={{ title: t.titulos.consulta }} />
      <Stack.Screen name="le-llamamos" options={{ title: t.titulos.leLlamamos }} />
      <Stack.Screen name="entrar" options={{ title: t.entrar.titulo }} />
      <Stack.Screen name="cuenta/datos" options={{ title: t.cuenta.datos }} />
      <Stack.Screen name="cuenta/familiares" options={{ title: t.cuenta.familiares }} />
      <Stack.Screen name="cuenta/familiar/[id]" options={{ title: t.familiares.nuevo }} />
      <Stack.Screen name="cuenta/pedidos" options={{ title: t.cuenta.pedidos }} />
      <Stack.Screen name="cuenta/conversaciones" options={{ title: t.cuenta.conversaciones }} />
      <Stack.Screen name="cuenta/conversacion/[id]" options={{ title: t.cuenta.conversaciones }} />
      <Stack.Screen name="cuenta/documentos" options={{ title: t.cuenta.documentos }} />
      <Stack.Screen name="cuenta/avisos" options={{ title: t.cuenta.avisos }} />
      <Stack.Screen name="cuenta/privacidad" options={{ title: t.cuenta.privacidad }} />
      {/* Personal del hospital: no aparece en la app del paciente; se entra por la dirección /staff. */}
      <Stack.Screen name="staff/index" options={{ title: 'Acceso del personal' }} />
      <Stack.Screen name="staff/bandeja" options={{ title: 'Bandeja de gestores' }} />
      <Stack.Screen name="staff/admin/index" options={{ title: 'Panel ADMIN' }} />
      <Stack.Screen name="staff/admin/pendientes" options={{ title: 'Pendiente con el hospital' }} />
      <Stack.Screen name="staff/admin/personal" options={{ title: 'Personal' }} />
      <Stack.Screen name="staff/invitacion" options={{ title: 'Crear contraseña' }} />
      <Stack.Screen name="staff/confirmar/[id]" options={{ title: 'Confirmar cita' }} />
      <Stack.Screen name="staff/agendas" options={{ title: 'Agendas' }} />
      <Stack.Screen name="staff/agenda/[id]" options={{ title: 'Agenda' }} />
      <Stack.Screen name="cuenta/cita/[id]" options={{ title: t.citaPaciente.titulo }} />
      <Stack.Screen name="cuenta/cuestionario/[id]" options={{ title: t.cuestionario.titulo }} />
      <Stack.Screen name="staff/admin/resultados" options={{ title: 'Resultados' }} />
      <Stack.Screen name="staff/admin/piloto" options={{ title: 'Piloto' }} />
      <Stack.Screen name="staff/admin/registro" options={{ title: 'Registro de accesos' }} />
      <Stack.Screen name="staff/admin/plantillas" options={{ title: 'Plantillas de resumen' }} />
      <Stack.Screen name="cuenta/informacion" options={{ title: t.informacion.titulo }} />
      {/* App del médico (BLOQUE 4): zona propia con su inicio de sesión, en /medico. */}
      <Stack.Screen name="medico" options={{ headerShown: false, title: 'MPC Médicos' }} />
    </Stack>
  );
}

export default function Layout() {
  const ruta = usePathname();
  // El personal trabaja sobre todo en el ordenador: su zona usa más ancho.
  const anchoMax = ruta.startsWith('/medico') || ruta.startsWith('/staff') ? ANCHO.ancho : ANCHO.normal;
  const [fuentesListas] = useFonts({
    FrankRuhlLibre_500Medium, FrankRuhlLibre_600SemiBold, Roboto_400Regular, Roboto_500Medium, Roboto_700Bold,
  });

  if (!fuentesListas) {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: color.arena }}>
      <ActivityIndicator color={color.granate} />
    </View>;
  }

  return (
    <ProveedorPreferencias>
      <ProveedorAuth>
      <ProveedorSesion>
        <StatusBar style="dark" />
        {/* En el ordenador la app se ve como en el móvil: una columna centrada. En el teléfono ocupa toda la pantalla. */}
        <View style={{ flex: 1, backgroundColor: color.crema }}>
          <View style={{ flex: 1, width: '100%', maxWidth: anchoMax, alignSelf: 'center', backgroundColor: color.arena,
            borderLeftWidth: 1, borderRightWidth: 1, borderColor: color.borde, overflow: 'hidden' }}>
            <Navegacion />
          </View>
        </View>
      </ProveedorSesion>
      </ProveedorAuth>
    </ProveedorPreferencias>
  );
}
