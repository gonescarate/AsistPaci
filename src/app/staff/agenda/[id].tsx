// Agenda de un médico para gestores y ADMIN: horario, ausencias y próximas citas (que se pueden cambiar o cancelar).
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { api, type CitaCalendario, type Hueco } from '../../../api/cliente';
import { EditorAgenda } from '../../../componentes/EditorAgenda';
import { SelectorHuecos } from '../../../componentes/SelectorHuecos';
import { SinSesionStaff } from '../../../componentes/ZonaStaff';
import { Aviso, Boton, MensajeError, Pantalla, Subtitulo, Tarjeta, Texto } from '../../../componentes/ui';
import { useSesion } from '../../../estado/sesion';
import { fechaLegible } from '../../../logica/zonaHoraria';

export default function AgendaMedico() {
  const { tokenStaff } = useSesion();
  const { id, nombre } = useLocalSearchParams<{ id: string; nombre?: string }>();
  const [citas, setCitas] = useState<CitaCalendario[]>([]);
  const [huecos, setHuecos] = useState<Hueco[]>([]);
  const [cambiando, setCambiando] = useState<number | null>(null);
  const [cancelando, setCancelando] = useState<number | null>(null);
  const [nuevo, setNuevo] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(() => {
    if (tokenStaff) api.calendario(tokenStaff, Number(id), new Date().toISOString(), new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString())
      .then((c) => { setCitas(c.citas.filter((x) => x.estado === 'PROGRAMADA')); setHuecos(c.huecos); }, (e: Error) => setError(e.message));
  }, [tokenStaff, id]);
  useEffect(cargar, [cargar]);

  async function hacer(fn: () => Promise<unknown>, ok: string) {
    setError(null);
    setAviso(null);
    try {
      await fn();
      setAviso(ok);
      setCambiando(null);
      setCancelando(null);
      setNuevo(null);
      cargar();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!tokenStaff) return <Pantalla><SinSesionStaff /></Pantalla>;
  return (
    <Pantalla>
      <Stack.Screen options={{ title: nombre ?? 'Agenda' }} />
      <EditorAgenda token={tokenStaff} profesionalId={Number(id)} />
      <Subtitulo>Próximas citas (14 días)</Subtitulo>
      {aviso ? <Aviso tipo="ok">{aviso}</Aviso> : null}
      <MensajeError error={error} />
      {citas.length === 0 ? <Texto variante="suave">No hay citas.</Texto> : citas.map((c) => (
        <Tarjeta key={c.id}>
          <Texto variante="fuerte">{fechaLegible(c.inicio)}</Texto>
          <Texto variante="suave">{c.paciente} {c.apellidos ?? ''} · {c.modalidad === 'VIDEOLLAMADA' ? 'Videollamada' : 'Presencial'}</Texto>
          {cambiando === c.id ? (
            <>
              <SelectorHuecos huecos={huecos} valor={nuevo} onCambio={setNuevo} />
              <Boton titulo="Guardar el cambio" icono="swap-horizontal" deshabilitado={!nuevo}
                onPress={() => hacer(() => api.cambiarCitaGestor(tokenStaff, c.id, nuevo!), 'Cita cambiada. El paciente recibe un email.')} />
              <Boton titulo="No cambiar" variante="secundario" onPress={() => setCambiando(null)} />
            </>
          ) : (
            <>
              <Boton titulo="Cambiar a otro hueco" variante="secundario" onPress={() => { setCambiando(c.id); setCancelando(null); setNuevo(null); }} />
              <Boton titulo={cancelando === c.id ? 'Sí, cancelar la cita' : 'Cancelar la cita'} variante={cancelando === c.id ? 'peligro' : 'secundario'}
                onPress={() => (cancelando === c.id
                  ? hacer(() => api.cancelarCitaGestor(tokenStaff, c.id), 'Cita cancelada. El paciente recibe un email.')
                  : setCancelando(c.id))} />
            </>
          )}
        </Tarjeta>
      ))}
    </Pantalla>
  );
}
