// Hoy: las citas del día en orden, con lo esencial de cada paciente.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { api, type CitaHoy } from '../../../api/cliente';
import { FilaCitaMedico } from '../../../componentes/FilaCitaMedico';
import { Cargando, MensajeError, Pantalla, Texto } from '../../../componentes/ui';
import { useMedico } from '../../../estado/medico';
import { tituloVista } from '../../../logica/medico';
import { espacio } from '../../../tema';

export default function Hoy() {
  const { token, nombre, alFallar } = useMedico();
  const [datos, setDatos] = useState<{ fecha: string; citas: CitaHoy[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useFocusEffect(useCallback(() => {
    api.medicoHoy(token).then(setDatos, (e) => setError(alFallar(e)));
  }, [token, alFallar]));

  const activas = datos?.citas.filter((c) => c.estado === 'PROGRAMADA').length ?? 0;
  return (
    <Pantalla ancho="ancho">
      <Texto variante="titulo">Hola, {nombre}</Texto>
      {datos ? (
        <Texto variante="suave" estilo={{ marginBottom: espacio.m }}>
          {tituloVista('dia', datos.fecha)} · {activas === 0 ? 'sin citas' : activas === 1 ? '1 cita' : `${activas} citas`}
        </Texto>
      ) : null}
      <MensajeError error={error} />
      {!datos && !error ? <Cargando /> : null}
      {datos?.citas.length === 0 ? <Texto variante="cuerpo">Hoy no tienes citas.</Texto> : null}
      {datos?.citas.map((c) => <FilaCitaMedico key={c.id} cita={c} />)}
    </Pantalla>
  );
}
