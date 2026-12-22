// Crear la contraseña con el enlace de invitación que envía el ADMIN.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { api } from '../../api/cliente';
import { Aviso, Boton, Campo, MensajeError, Pantalla, Texto } from '../../componentes/ui';
import { espacio } from '../../tema';

export default function Invitacion() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const [clave, setClave] = useState('');
  const [repetida, setRepetida] = useState('');
  const [hecho, setHecho] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (hecho) {
    return (
      <Pantalla>
        <Aviso tipo="ok">Contraseña creada para {hecho}. Ya puedes entrar.</Aviso>
        <Boton titulo="Ir al acceso del personal" onPress={() => router.replace('/staff')} />
      </Pantalla>
    );
  }

  return (
    <Pantalla>
      <Texto variante="titulo">Crea tu contraseña</Texto>
      <Texto variante="suave" estilo={{ marginBottom: espacio.m }}>Al menos 12 caracteres, con letras y números.</Texto>
      <Campo etiqueta="Contraseña" value={clave} onChangeText={setClave} secureTextEntry autoComplete="new-password" />
      <Campo etiqueta="Repite la contraseña" value={repetida} onChangeText={setRepetida} secureTextEntry autoComplete="new-password" />
      <MensajeError error={error} />
      <Boton titulo="Guardar contraseña" onPress={async () => {
        setError(null);
        if (!token) return setError('El enlace no es válido.');
        if (clave !== repetida) return setError('Las contraseñas no coinciden.');
        try {
          setHecho((await api.aceptarInvitacion(token, clave)).email);
        } catch (e) {
          setError((e as Error).message);
        }
      }} />
    </Pantalla>
  );
}
