// Entrada del personal: email + contraseña y después el código del email (doble factor).
// La usan la zona de gestores/ADMIN (/staff) y la zona del médico (/medico).
import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';
import { api, type RolStaff } from '../api/cliente';
import { color, espacio, fuente, radio } from '../tema';
import { Boton, Campo, MensajeError, Texto } from './ui';

export function EntradaPersonal({ titulo, alEntrar }: {
  titulo: string;
  alEntrar: (s: { token: string; nombre: string; rol: RolStaff; profesionalId: number | null }) => void;
}) {
  const [email, setEmail] = useState('');
  const [clave, setClave] = useState('');
  const [codigo, setCodigo] = useState('');
  const [paso, setPaso] = useState<'clave' | 'codigo'>('clave');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function hacer(fn: () => Promise<void>) {
    setError(null);
    setOcupado(true);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return paso === 'clave' ? (
    <>
      <Texto variante="titulo">{titulo}</Texto>
      <Texto variante="suave" estilo={{ marginBottom: espacio.m }}>Solo para el personal del Hospital Memorial.</Texto>
      <Campo etiqueta="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      <Campo etiqueta="Contraseña" value={clave} onChangeText={setClave} secureTextEntry autoComplete="current-password" />
      <MensajeError error={error} />
      <Boton titulo="Continuar" cargando={ocupado} onPress={() => hacer(async () => {
        await api.staffEntrar(email.trim(), clave);
        setPaso('codigo');
      })} />
    </>
  ) : (
    <>
      <Texto variante="titulo">Código de verificación</Texto>
      <Texto variante="suave" estilo={{ marginBottom: espacio.m }}>Te hemos enviado un código de 6 cifras a {email.trim()}.</Texto>
      <TextInput style={estilos.codigo} value={codigo} onChangeText={(v) => setCodigo(v.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} accessibilityLabel="Código de 6 cifras" autoFocus />
      <MensajeError error={error} />
      <Boton titulo="Entrar" cargando={ocupado} onPress={() => hacer(async () => {
        const r = await api.staffVerificar(email.trim(), codigo);
        alEntrar({ token: r.acceso, nombre: r.nombre, rol: r.rol, profesionalId: r.profesionalId });
      })} />
      <Boton titulo="Volver" variante="secundario" onPress={() => { setPaso('clave'); setCodigo(''); }} />
    </>
  );
}

const estilos = StyleSheet.create({
  codigo: { backgroundColor: color.blanco, borderWidth: 2, borderColor: color.rosa, borderRadius: radio, paddingVertical: 16, marginBottom: espacio.m,
    fontFamily: fuente.sansFuerte, fontSize: 32, letterSpacing: 12, textAlign: 'center', color: color.tinta },
});
