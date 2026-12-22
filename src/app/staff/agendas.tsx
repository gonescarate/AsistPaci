// Agendas de los médicos (gestores y ADMIN): buscar un médico y abrir su horario, ausencias y citas.
import { useEffect, useMemo, useState } from 'react';
import { api } from '../../api/cliente';
import { SinSesionStaff } from '../../componentes/ZonaStaff';
import { Campo, FilaNavegable, Pantalla, Texto } from '../../componentes/ui';
import { useSesion } from '../../estado/sesion';
import { normalizar } from '../../logica/texto';

export default function Agendas() {
  const { tokenStaff } = useSesion();
  const [lista, setLista] = useState<{ id: number; nombre: string; especialidad: string }[]>([]);
  const [q, setQ] = useState('');
  useEffect(() => {
    api.profesionales().then(setLista, () => undefined);
  }, []);
  const filtrada = useMemo(() => {
    const n = normalizar(q);
    return (n ? lista.filter((p) => normalizar(`${p.nombre} ${p.especialidad}`).includes(n)) : lista).slice(0, 40);
  }, [q, lista]);
  if (!tokenStaff) return <Pantalla><SinSesionStaff /></Pantalla>;
  return (
    <Pantalla>
      <Texto variante="titulo">Agendas de los médicos</Texto>
      <Campo etiqueta="Buscar médico o especialidad" value={q} onChangeText={setQ} />
      {filtrada.map((p) => (
        <FilaNavegable key={p.id} icono="calendar-outline" titulo={p.nombre} detalle={p.especialidad}
          href={{ pathname: '/staff/agenda/[id]', params: { id: String(p.id), nombre: p.nombre } }} />
      ))}
    </Pantalla>
  );
}
