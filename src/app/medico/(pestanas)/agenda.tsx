// Mi agenda: horario de trabajo y ausencias (el mismo editor que usan los gestores).
import { EditorAgenda } from '../../../componentes/EditorAgenda';
import { Pantalla, Texto } from '../../../componentes/ui';
import { useMedico } from '../../../estado/medico';
import { espacio } from '../../../tema';

export default function MiAgenda() {
  const { token, profesionalId } = useMedico();
  return (
    <Pantalla ancho="ancho">
      <Texto variante="suave" estilo={{ marginBottom: espacio.m }}>
        Los pacientes y los gestores solo ven huecos dentro de tu horario y fuera de tus ausencias.
      </Texto>
      <EditorAgenda token={token} profesionalId={profesionalId} />
    </Pantalla>
  );
}
