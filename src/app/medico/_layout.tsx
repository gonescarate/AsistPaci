// App del médico (BLOQUE 4): su propio inicio de sesión y, dentro, sus pestañas y la ficha del paciente.
import { Stack } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ErrorApi } from '../../api/cliente';
import { EntradaPersonal } from '../../componentes/EntradaPersonal';
import { Aviso, Boton, Cargando, Pantalla } from '../../componentes/ui';
import { ProveedorMedico, type Medico } from '../../estado/medico';
import { useSesion } from '../../estado/sesion';
import { color, fuente } from '../../tema';

export default function LayoutMedico() {
  const { tokenStaff, setTokenStaff } = useSesion();
  // Datos del médico, ligados al token con el que se pidieron (al cambiar de sesión se vuelven a pedir).
  const [leido, setLeido] = useState<{ token: string; nombre: string; profesionalId: number | null; rol: string } | null>(null);
  const yo = leido && leido.token === tokenStaff ? leido : null;
  const [caducada, setCaducada] = useState(false);

  useEffect(() => {
    if (tokenStaff) api.staffYo(tokenStaff).then((d) => setLeido({ ...d, token: tokenStaff }), () => setTokenStaff(null));
  }, [tokenStaff, setTokenStaff]);

  const salir = useCallback(() => {
    if (tokenStaff) api.staffSalir(tokenStaff).catch(() => undefined);
    setTokenStaff(null);
  }, [tokenStaff, setTokenStaff]);

  const alFallar = useCallback((e: unknown) => {
    if (e instanceof ErrorApi && e.estado === 401) {
      setCaducada(true);
      setTokenStaff(null);
    }
    return (e as Error).message;
  }, [setTokenStaff]);

  const valor = useMemo<Medico | null>(() => (tokenStaff && yo?.profesionalId
    ? { token: tokenStaff, nombre: yo.nombre, profesionalId: yo.profesionalId, alFallar, salir } : null), [tokenStaff, yo, alFallar, salir]);

  if (!tokenStaff) {
    return (
      <Pantalla>
        {caducada ? <Aviso tipo="aviso">Tu sesión se ha cerrado tras 30 minutos sin actividad. Vuelve a entrar.</Aviso> : null}
        <EntradaPersonal titulo="MPC Médicos" alEntrar={({ token }) => { setCaducada(false); setTokenStaff(token); }} />
      </Pantalla>
    );
  }
  if (!yo) return <Pantalla><Cargando /></Pantalla>;
  if (yo.rol !== 'MEDICO' || !valor) {
    return (
      <Pantalla>
        <Aviso tipo="aviso">
          {yo.rol !== 'MEDICO' ? 'Esta zona es solo para médicos. Usa la zona del personal.' : 'Tu cuenta no está enlazada a tu ficha de profesional. Pide al ADMIN que la enlace.'}
        </Aviso>
        <Boton titulo="Salir" variante="secundario" onPress={salir} />
      </Pantalla>
    );
  }

  return (
    <ProveedorMedico valor={valor}>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: color.blanco },
          headerTintColor: color.granate,
          headerTitleStyle: { fontFamily: fuente.serif, fontSize: 22, color: color.tinta },
          contentStyle: { backgroundColor: color.arena },
        }}
      >
        <Stack.Screen name="(pestanas)" options={{ headerShown: false }} />
        <Stack.Screen name="paciente/[id]" options={{ title: 'Ficha del paciente' }} />
      </Stack>
    </ProveedorMedico>
  );
}
