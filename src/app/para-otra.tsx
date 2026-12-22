// Consulta para otra persona SIN cuenta: solo se pide la fecha de nacimiento (reglas pediátricas del chat, §4).
// Con cuenta, los familiares se añaden en "Mi cuenta" (cuenta/familiar/[id]).
import { router } from 'expo-router';
import { useState } from 'react';
import { Boton, Campo, MensajeError, Pantalla, Texto } from '../componentes/ui';
import { useT } from '../estado/preferencias';
import { useSesion } from '../estado/sesion';
import { edadEnMeses, esMenor, parsearFechaNacimiento } from '../logica/menores';
import { espacio } from '../tema';

export default function ParaOtra() {
  const t = useT();
  const { elegirOtraSinCuenta } = useSesion();
  const [fecha, setFecha] = useState('');
  const [error, setError] = useState<string | null>(null);
  const nacimiento = parsearFechaNacimiento(fecha);
  const menor = nacimiento ? esMenor(edadEnMeses(nacimiento)) : false;

  return (
    <Pantalla>
      <Texto variante="cuerpo" estilo={{ marginBottom: espacio.m }}>{t.anonimo.intro}</Texto>
      <Campo etiqueta={t.paraQuien.fecha} value={fecha} onChangeText={setFecha} placeholder="DD/MM/AAAA" keyboardType="numbers-and-punctuation"
        ayuda={menor ? t.paraQuien.menor : undefined} />
      <MensajeError error={error} />
      <Boton titulo={t.anonimo.continuar} flecha onPress={() => {
        if (!nacimiento) return setError(t.paraQuien.errFecha);
        elegirOtraSinCuenta(fecha.trim());
        router.back();
      }} />
    </Pantalla>
  );
}
