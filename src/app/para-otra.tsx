// Consulta para otra persona (MEMORIAL.md §4). Si es menor, quien escribe figura como responsable.
import { router } from 'expo-router';
import { useState } from 'react';
import { Boton, Campo, MensajeError, Pantalla, Parrafo, Paso, Selector } from '../componentes/ui';
import { useT } from '../estado/preferencias';
import { useSesion } from '../estado/sesion';
import { edadEnMeses, esMenor, parsearFechaNacimiento, type RelacionResponsable } from '../logica/menores';

export default function ParaOtra() {
  const t = useT();
  const { elegirOtraPersona, paciente, responsable } = useSesion();
  const [relacion, setRelacion] = useState<RelacionResponsable | null>(responsable?.relacion ?? null);
  const [nombre, setNombre] = useState(paciente?.nombre ?? '');
  const [fecha, setFecha] = useState(paciente?.fechaNacimiento ?? '');
  const [tuNombre, setTuNombre] = useState(responsable?.nombre ?? '');
  const [tuTelefono, setTuTelefono] = useState(responsable?.telefono ?? '');
  const [error, setError] = useState<string | null>(null);

  const nacimiento = parsearFechaNacimiento(fecha);
  const menor = nacimiento ? esMenor(edadEnMeses(nacimiento)) : false;

  function continuar() {
    if (nombre.trim().length < 2) return setError(t.paraQuien.errNombre);
    if (!nacimiento) return setError(t.paraQuien.errFecha);
    if (!relacion) return setError(t.paraQuien.errRelacion);
    if (menor && relacion === 'FAMILIAR_A_CARGO') return setError(t.paraQuien.errMenor);
    if (tuNombre.trim().length < 2 || !/^\+?[0-9 ]{9,15}$/.test(tuTelefono.trim())) return setError(t.comun.datosInvalidos);
    elegirOtraPersona(
      { nombre: nombre.trim(), fechaNacimiento: fecha.trim() },
      { nombre: tuNombre.trim(), telefono: tuTelefono.trim(), relacion },
    );
    router.back();
  }

  return (
    <Pantalla>
      <Parrafo suave>{t.paraQuien.intro}</Parrafo>
      <Paso numero={1} titulo={t.paraQuien.quien}>
        <Campo etiqueta={t.paraQuien.nombre} value={nombre} onChangeText={setNombre} />
        <Campo etiqueta={t.paraQuien.fecha} value={fecha} onChangeText={setFecha} placeholder="DD/MM/AAAA" keyboardType="numbers-and-punctuation"
          ayuda={menor ? t.paraQuien.menor : undefined} />
      </Paso>
      <Paso numero={2} titulo={t.paraQuien.tu}>
        <Selector etiqueta={t.paraQuien.relacion} valor={relacion} onCambio={setRelacion} opciones={[
          { valor: 'PADRE_MADRE', etiqueta: t.paraQuien.padre }, { valor: 'TUTOR', etiqueta: t.paraQuien.tutor },
          { valor: 'FAMILIAR_A_CARGO', etiqueta: t.paraQuien.familiar },
        ]} />
        <Campo etiqueta={t.paraQuien.tuNombre} value={tuNombre} onChangeText={setTuNombre} autoComplete="name" />
        <Campo etiqueta={t.paraQuien.tuTelefono} value={tuTelefono} onChangeText={setTuTelefono} keyboardType="phone-pad" autoComplete="tel" placeholder="600 000 000" />
      </Paso>
      <MensajeError error={error} />
      <Boton titulo={t.paraQuien.guardar} icono="checkmark" onPress={continuar} />
    </Pantalla>
  );
}
