// Agenda de un médico para gestores y ADMIN: horario, ausencias y próximas citas.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { api, type CitaCalendario } from '../../../api/cliente';
import { EditorAgenda } from '../../../componentes/EditorAgenda';
import { SinSesionStaff } from '../../../componentes/ZonaStaff';
import { Pantalla, Subtitulo, Tarjeta, Texto } from '../../../componentes/ui';
import { useSesion } from '../../../estado/sesion';
import { fechaLegible } from '../../../logica/zonaHoraria';

export default function AgendaMedico() {
  const { tokenStaff } = useSesion();
  const { id, nombre } = useLocalSearchParams<{ id: string; nombre?: string }>();
  const [citas, setCitas] = useState<CitaCalendario[]>([]);
  useEffect(() => {
    if (tokenStaff) api.calendario(tokenStaff, Number(id), new Date().toISOString(), new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString())
      .then((c) => setCitas(c.citas.filter((x) => x.estado === 'PROGRAMADA')), () => undefined);
  }, [tokenStaff, id]);
  if (!tokenStaff) return <Pantalla><SinSesionStaff /></Pantalla>;
  return (
    <Pantalla>
      <Stack.Screen options={{ title: nombre ?? 'Agenda' }} />
      <EditorAgenda token={tokenStaff} profesionalId={Number(id)} />
      <Subtitulo>Próximas citas (14 días)</Subtitulo>
      {citas.length === 0 ? <Texto variante="suave">No hay citas.</Texto> : citas.map((c) => (
        <Tarjeta key={c.id}>
          <Texto variante="fuerte">{fechaLegible(c.inicio)}</Texto>
          <Texto variante="suave">{c.paciente} {c.apellidos ?? ''} · {c.modalidad === 'VIDEOLLAMADA' ? 'Videollamada' : 'Presencial'}</Texto>
        </Tarjeta>
      ))}
    </Pantalla>
  );
}
