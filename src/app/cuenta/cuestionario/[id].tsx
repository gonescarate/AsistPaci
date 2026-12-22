// Cuestionario previo de la especialidad, tras confirmar la cita (BLOQUE 5).
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { api, type Cuestionario } from '../../../api/cliente';
import { RequiereSesion } from '../../../componentes/RequiereSesion';
import { Aviso, Boton, Campo, Cargando, MensajeError, Pantalla, Texto } from '../../../componentes/ui';
import { useAuth } from '../../../estado/auth';
import { usePreferencias } from '../../../estado/preferencias';
import { fechaLegible } from '../../../logica/zonaHoraria';
import { espacio } from '../../../tema';

export default function CuestionarioPrevio() {
  const { t, idioma } = usePreferencias();
  const { cuenta } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [q, setQ] = useState<Cuestionario | null>(null);
  const [respuestas, setRespuestas] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (cuenta) api.cuestionario(Number(id)).then((c) => { setQ(c); setRespuestas(c.respuestas ?? {}); }, (e: Error) => setError(e.message));
  }, [cuenta, id]);

  if (!cuenta) return <Pantalla><RequiereSesion /></Pantalla>;
  if (!q) return <Pantalla>{error ? <MensajeError error={error} /> : <Cargando />}</Pantalla>;
  const algo = Object.values(respuestas).some((v) => v.trim());

  return (
    <Pantalla>
      <Texto variante="titulo">{q.especialidad}</Texto>
      <Texto variante="suave" estilo={{ marginBottom: espacio.m }}>{t.pedidos.para(q.paciente)} · {fechaLegible(q.inicio, idioma)}</Texto>
      {q.completadoEn ? <Aviso tipo="ok">{t.cuestionario.hecho}</Aviso> : <Aviso>{t.cuestionario.intro}</Aviso>}
      {!q.editable ? <Aviso tipo="aviso">{t.cuestionario.cerrado}</Aviso> : null}
      {q.preguntas.map((p) => (
        <Campo key={p.clave} etiqueta={p.texto} value={respuestas[p.clave] ?? ''} multiline editable={q.editable}
          onChangeText={(v) => setRespuestas((r) => ({ ...r, [p.clave]: v }))} />
      ))}
      <MensajeError error={error} />
      {q.editable ? (
        <Boton titulo={t.cuestionario.enviar} icono="send-outline" deshabilitado={!algo} cargando={enviando} onPress={async () => {
          setError(null);
          setEnviando(true);
          try {
            await api.enviarCuestionario(q.citaId, Object.fromEntries(Object.entries(respuestas).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v)));
            router.back();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setEnviando(false);
          }
        }} />
      ) : null}
    </Pantalla>
  );
}
