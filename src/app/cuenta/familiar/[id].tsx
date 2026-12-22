// Añadir o editar un familiar a cargo.
import { router, Stack, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { api } from '../../../api/cliente';
import { FormularioPerfil } from '../../../componentes/FormularioPerfil';
import { RequiereSesion } from '../../../componentes/RequiereSesion';
import { Boton, Pantalla } from '../../../componentes/ui';
import { useAuth } from '../../../estado/auth';
import { usePreferencias } from '../../../estado/preferencias';
import { useSesion } from '../../../estado/sesion';

export default function Familiar() {
  const { t } = usePreferencias();
  const { cuenta, recargar } = useAuth();
  const { elegirPerfil } = useSesion();
  const { id, volver } = useLocalSearchParams<{ id: string; volver?: string }>();
  const [confirmar, setConfirmar] = useState(false);
  if (!cuenta) return <Pantalla><RequiereSesion /></Pantalla>;
  const nuevo = id === 'nuevo';
  const actual = nuevo ? null : cuenta.perfiles.find((p) => p.id === Number(id) && !p.titular) ?? null;

  return (
    <Pantalla>
      <Stack.Screen options={{ title: nuevo ? t.familiares.nuevo : t.familiares.editar }} />
      <FormularioPerfil
        inicial={actual}
        familiar
        textoBoton={t.perfil.guardar}
        onGuardar={async (p) => {
          const guardado = nuevo ? await api.anadirFamiliar(p) : await api.editarFamiliar(Number(id), p);
          await recargar();
          if (volver) {
            // Si venía de pedir cita o del chat, la consulta pasa a ser para este familiar.
            elegirPerfil(guardado);
            router.replace(volver as Href);
          } else {
            router.back();
          }
        }}
      />
      {actual ? (
        <Boton titulo={confirmar ? t.familiares.quitarConfirmar : t.familiares.quitar} variante="peligro" onPress={async () => {
          if (!confirmar) return setConfirmar(true);
          await api.quitarFamiliar(actual.id);
          await recargar();
          router.back();
        }} />
      ) : null}
    </Pantalla>
  );
}
