// Acceso del personal del hospital (BLOQUE 2): cada rol va a su zona.
import { router, type Href } from 'expo-router';
import { EntradaPersonal } from '../../componentes/EntradaPersonal';
import { Pantalla } from '../../componentes/ui';
import { useSesion } from '../../estado/sesion';

export default function AccesoStaff() {
  const { setTokenStaff } = useSesion();
  return (
    <Pantalla>
      <EntradaPersonal titulo="Acceso del personal" alEntrar={({ token, rol }) => {
        setTokenStaff(token);
        if (rol === 'MEDICO') router.replace('/medico' as Href);
        else if (rol === 'ADMIN') router.replace('/staff/admin');
        else router.replace('/staff/bandeja');
      }} />
    </Pantalla>
  );
}
