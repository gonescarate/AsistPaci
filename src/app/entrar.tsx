// Entrar con email y código de 6 cifras (sin contraseña). Al terminar vuelve a donde estaba el paciente.
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { TextInput, StyleSheet } from 'react-native';
import { api } from '../api/cliente';
import { Boton, Campo, MensajeError, Pantalla, Texto } from '../componentes/ui';
import { useAuth } from '../estado/auth';
import { usePreferencias } from '../estado/preferencias';
import { color, espacio, fuente, radio } from '../tema';

export default function Entrar() {
  const { t, idioma } = usePreferencias();
  const { entrar } = useAuth();
  const { volver } = useLocalSearchParams<{ volver?: string }>();
  const [email, setEmail] = useState('');
  const [codigo, setCodigo] = useState('');
  const [paso, setPaso] = useState<'email' | 'codigo'>('email');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pedir() {
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError(t.entrar.errEmail);
    setOcupado(true);
    try {
      await api.pedirCodigo(email.trim(), idioma);
      setPaso('codigo');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function verificar() {
    setError(null);
    if (!/^\d{6}$/.test(codigo)) return setError(t.entrar.errCodigo);
    setOcupado(true);
    try {
      const { cuentaNueva } = await entrar(email.trim(), codigo, idioma);
      const destino = (volver || '/(tabs)/cuenta') as Href;
      if (cuentaNueva) router.replace({ pathname: '/cuenta/datos', params: { volver: volver ?? '' } });
      else router.replace(destino);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Pantalla>
      {paso === 'email' ? (
        <>
          <Texto variante="titulo">{t.entrar.titulo}</Texto>
          <Texto variante="cuerpo" estilo={{ marginBottom: espacio.l }}>{t.entrar.intro}</Texto>
          <Campo etiqueta={t.entrar.email} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none"
            autoComplete="email" textContentType="emailAddress" onSubmitEditing={pedir} />
          <MensajeError error={error} />
          <Boton titulo={t.entrar.enviar} icono="mail" onPress={pedir} cargando={ocupado} />
        </>
      ) : (
        <>
          <Texto variante="titulo">{t.entrar.codigoTitulo}</Texto>
          <Texto variante="cuerpo" estilo={{ marginBottom: espacio.l }}>{t.entrar.codigoIntro(email.trim())}</Texto>
          <TextInput style={estilos.codigo} value={codigo} onChangeText={(v) => setCodigo(v.replace(/\D/g, '').slice(0, 6))}
            keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6}
            accessibilityLabel={t.entrar.codigo} placeholder="••••••" placeholderTextColor={color.borde} onSubmitEditing={verificar} autoFocus />
          <MensajeError error={error} />
          <Boton titulo={t.entrar.entrar} icono="log-in" onPress={verificar} cargando={ocupado} />
          <Boton titulo={t.entrar.reenviar} variante="secundario" onPress={pedir} />
          <Boton titulo={t.entrar.cambiarEmail} variante="secundario" onPress={() => { setPaso('email'); setCodigo(''); }} />
        </>
      )}
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  codigo: { backgroundColor: color.blanco, borderWidth: 2, borderColor: color.rosa, borderRadius: radio, paddingVertical: 18, marginBottom: espacio.m,
    fontFamily: fuente.sansFuerte, fontSize: 36, letterSpacing: 14, textAlign: 'center', color: color.tinta },
});
