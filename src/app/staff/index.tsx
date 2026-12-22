// Acceso del personal del hospital: Gestores Personales de Salud y ADMIN.
import { router } from 'expo-router';
import { useState } from 'react';
import { api } from '../../api/cliente';
import { Boton, Campo, MensajeError, Pantalla, Parrafo } from '../../componentes/ui';
import { useSesion } from '../../estado/sesion';

export default function AccesoStaff() {
  const { setTokenStaff } = useSesion();
  const [token, setToken] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function entrar(destino: 'bandeja' | 'admin') {
    setError(null);
    try {
      await (destino === 'admin' ? api.pendientes(token) : api.bandeja(token));
      setTokenStaff(token);
      router.push(destino === 'admin' ? '/staff/admin' : '/staff/bandeja');
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Pantalla>
      <Parrafo>Solo para el personal del hospital.</Parrafo>
      <Campo etiqueta="Token de acceso" value={token} onChangeText={setToken} secureTextEntry autoCapitalize="none" />
      <MensajeError error={error} />
      <Boton titulo="Bandeja de gestores" onPress={() => entrar('bandeja')} deshabilitado={!token} />
      <Boton titulo="Panel ADMIN" variante="secundario" onPress={() => entrar('admin')} deshabilitado={!token} />
    </Pantalla>
  );
}
