// Panel ADMIN: lo que está pendiente de confirmar con el hospital (MEMORIAL.md §1 y §11).
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { api, type Pendientes } from '../../../api/cliente';
import { Aviso, Cargando, MensajeError, Pantalla, Parrafo, Subtitulo, Tarjeta } from '../../../componentes/ui';
import { useSesion } from '../../../estado/sesion';
import { SinSesionStaff } from '../../../componentes/ZonaStaff';
import { color } from '../../../tema';

export default function Admin() {
  const { tokenStaff } = useSesion();
  const [datos, setDatos] = useState<Pendientes | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (tokenStaff) api.pendientes(tokenStaff).then(setDatos, (e: Error) => setError(e.message));
  }, [tokenStaff]);

  if (!tokenStaff) return <Pantalla><SinSesionStaff /></Pantalla>;
  if (error) return <Pantalla><MensajeError error={error} /></Pantalla>;
  if (!datos) return <Pantalla><Cargando /></Pantalla>;

  const sinEspecialidad = datos.profesionales.filter((p) => !p.especialidad);
  const conEspecialidad = datos.profesionales.filter((p) => p.especialidad);

  return (
    <Pantalla>
      <Subtitulo>Temas pendientes con el hospital</Subtitulo>
      {datos.temas.map((t) => (
        <Tarjeta key={t.clave}>
          <Text style={{ fontWeight: '700', color: t.estado === 'RESUELTO' ? color.ok : color.aviso }}>{t.estado} · {t.tema}</Text>
          <Text style={{ color: color.tinta }}>{t.detalle}</Text>
        </Tarjeta>
      ))}

      <Subtitulo>Especialidades por decidir</Subtitulo>
      {datos.especialidades.map((e) => (
        <Parrafo key={e.id}>• {e.nombre} — {e.activa ? 'visible' : 'oculta en la app'}</Parrafo>
      ))}

      <Subtitulo>Profesionales sin especialidad ({sinEspecialidad.length})</Subtitulo>
      <Aviso tipo="aviso">Están inactivos hasta que el hospital indique su especialidad.</Aviso>
      {sinEspecialidad.map((p) => <Parrafo key={p.id}>• {p.nombre}</Parrafo>)}

      <Subtitulo>Datos por confirmar ({conEspecialidad.length} profesionales)</Subtitulo>
      <Parrafo suave>Valores por defecto: idiomas, videollamada y duración de consulta. El hospital debe completarlos.</Parrafo>
      {conEspecialidad.map((p) => (
        <Tarjeta key={p.id}>
          <Text style={{ fontWeight: '600', color: color.tinta }}>{p.nombre}</Text>
          <Text style={{ color: color.apagado }}>
            {p.especialidad} · idiomas: {p.idiomas.join(', ')} · {p.videollamada ? 'videollamada' : 'presencial'} · {p.duracionConsultaMin} min
          </Text>
        </Tarjeta>
      ))}
    </Pantalla>
  );
}
