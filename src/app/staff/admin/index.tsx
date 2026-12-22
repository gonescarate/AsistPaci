// Panel ADMIN: menú de secciones.
import { router } from 'expo-router';
import { api } from '../../../api/cliente';
import { SinSesionStaff } from '../../../componentes/ZonaStaff';
import { Boton, FilaNavegable, Pantalla, Texto } from '../../../componentes/ui';
import { useSesion } from '../../../estado/sesion';

export default function PanelAdmin() {
  const { tokenStaff, setTokenStaff } = useSesion();
  if (!tokenStaff) return <Pantalla><SinSesionStaff /></Pantalla>;
  return (
    <Pantalla>
      <Texto variante="titulo">Panel ADMIN</Texto>
      <FilaNavegable icono="stats-chart-outline" titulo="Resultados" detalle="Conversaciones, citas, derivaciones, urgencias y valoración (y CSV)" href="/staff/admin/resultados" />
      <FilaNavegable icono="people-outline" titulo="Personal" detalle="Altas, invitaciones y bajas de médicos, gestores y administradores" href="/staff/admin/personal" />
      <FilaNavegable icono="calendar-outline" titulo="Agendas de los médicos" detalle="Horarios, ausencias y citas" href="/staff/agendas" />
      <FilaNavegable icono="mail-unread-outline" titulo="Bandeja de solicitudes" detalle="Lo mismo que ven los gestores" href="/staff/bandeja" />
      <FilaNavegable icono="flag-outline" titulo="Piloto" detalle="Qué Centers, especialidades y médicos participan, y activar el piloto" href="/staff/admin/piloto" />
      <FilaNavegable icono="eye-outline" titulo="Registro de accesos" detalle="Quién ha abierto fichas, conversaciones y documentos, y los accesos denegados" href="/staff/admin/registro" />
      <FilaNavegable icono="clipboard-outline" titulo="Plantillas de resumen" detalle="Preguntas por especialidad para el resumen pre-consulta" href="/staff/admin/plantillas" />
      <FilaNavegable icono="alert-circle-outline" titulo="Pendiente con el hospital" detalle="Datos de profesionales y temas por confirmar" href="/staff/admin/pendientes" />
      <Boton titulo="Cerrar sesión" variante="secundario" onPress={async () => {
        await api.staffSalir(tokenStaff).catch(() => undefined);
        setTokenStaff(null);
        router.replace('/staff');
      }} />
    </Pantalla>
  );
}
