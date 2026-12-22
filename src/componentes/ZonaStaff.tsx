// Aviso cuando el personal no tiene sesión (o ha caducado tras 30 minutos sin actividad).
import { router, type Href } from 'expo-router';
import { Aviso, Boton } from './ui';

export function SinSesionStaff({ medico = false }: { medico?: boolean }) {
  return (
    <>
      <Aviso tipo="aviso">Tu sesión ha terminado (se cierra tras 30 minutos sin actividad). Vuelve a entrar.</Aviso>
      <Boton titulo="Entrar" onPress={() => router.replace((medico ? '/medico' : '/staff') as Href)} />
    </>
  );
}
