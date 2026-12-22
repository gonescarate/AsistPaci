// Mis pacientes: los que tienen cita o solicitud conmigo, con buscador.
import { useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { api, type PacienteMedico } from '../../../api/cliente';
import { Campo, Cargando, FilaNavegable, MensajeError, Pantalla, Texto } from '../../../componentes/ui';
import { useMedico } from '../../../estado/medico';
import { edadLegible } from '../../../logica/medico';
import { fechaLegible } from '../../../logica/zonaHoraria';

export default function MisPacientes() {
  const { token, alFallar } = useMedico();
  const [q, setQ] = useState('');
  const [lista, setLista] = useState<PacienteMedico[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    const t = setTimeout(() => api.medicoPacientes(token, q).then(setLista, (e) => setError(alFallar(e))), 250);
    return () => clearTimeout(t);
  }, [token, q, alFallar]));

  return (
    <Pantalla ancho="ancho">
      <Campo etiqueta="Buscar por nombre" value={q} onChangeText={setQ} autoCapitalize="none" placeholder="Escribe un nombre" />
      <MensajeError error={error} />
      {!lista && !error ? <Cargando /> : null}
      {lista?.length === 0 ? <Texto variante="cuerpo">{q ? 'Nadie coincide con la búsqueda.' : 'Todavía no tienes pacientes en la app.'}</Texto> : null}
      {lista?.map((p) => (
        <FilaNavegable key={p.id} icono="person-outline" titulo={`${p.nombre} ${p.apellidos ?? ''}`.trim()} href={`/medico/paciente/${p.id}` as Href}
          detalle={[edadLegible(p.edadMeses), p.proximaCita ? `Próxima: ${fechaLegible(p.proximaCita)}` : null,
            p.ultimaCita ? `Última: ${fechaLegible(p.ultimaCita)}` : null].filter(Boolean).join(' · ')} />
      ))}
    </Pantalla>
  );
}
