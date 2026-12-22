// Bandeja de gestores: solicitudes ordenadas por prioridad del triaje (MEMORIAL.md §6).
// Para confirmar, el gestor elige un hueco del calendario del médico (BLOQUE 3).
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { api, type SolicitudBandeja } from '../../api/cliente';
import { Boton, Cargando, MensajeError, Pantalla, Parrafo, Tarjeta, Texto } from '../../componentes/ui';
import { SinSesionStaff } from '../../componentes/ZonaStaff';
import { useSesion } from '../../estado/sesion';
import { telefonoMarcable } from '../../logica/hospital';
import { ETIQUETA_PRIORIDAD, type Prioridad } from '../../logica/reserva';
import { color, fuente } from '../../tema';

const HORARIO: Record<string, string> = { MANANA: 'mañana', TARDE: 'tarde', INDIFERENTE: 'cualquier hora' };

export default function Bandeja() {
  const { tokenStaff } = useSesion();
  const [lista, setLista] = useState<SolicitudBandeja[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(() => {
    if (tokenStaff) api.bandeja(tokenStaff).then(setLista, (e: Error) => setError(e.message));
  }, [tokenStaff]);
  useFocusEffect(cargar);

  if (!tokenStaff) return <Pantalla><SinSesionStaff /></Pantalla>;

  async function cambiar(id: number, estado: string) {
    try {
      await api.cambiarEstado(tokenStaff!, id, estado);
      cargar();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Pantalla>
      <Texto variante="titulo">Bandeja de solicitudes</Texto>
      <Boton titulo="Agendas de los médicos" icono="calendar-outline" variante="secundario" onPress={() => router.push('/staff/agendas')} />
      <MensajeError error={error} />
      {!lista && !error ? <Cargando /> : null}
      {lista?.length === 0 ? <Parrafo>No hay solicitudes pendientes.</Parrafo> : null}
      {lista?.map((s) => (
        <Tarjeta key={s.id}>
          <Text style={{ fontFamily: fuente.sansFuerte, color: s.prioridad === 1 ? color.peligro : color.granate }}>
            {ETIQUETA_PRIORIDAD[s.prioridad as Prioridad]} · {s.estado}{s.leLlamamos ? ' · Le llamamos' : ''}
          </Text>
          <Text style={{ fontFamily: fuente.sansMedia, fontSize: 17, color: color.tinta, marginTop: 4 }}>
            {s.paciente}{s.responsable ? ` (responsable: ${s.responsable})` : ''}
          </Text>
          <Texto variante="suave">
            {s.profesional ?? s.especialidad ?? 'Sin médico elegido'} · {HORARIO[s.preferenciaHorario]}
            {s.preferenciaDias ? ` · ${s.preferenciaDias}` : ''} · {s.modalidad.toLowerCase()}
          </Texto>
          <Texto variante="suave">
            {s.tipoPago === 'POLIZA_REEMBOLSO' ? `Póliza de reembolso${s.aseguradora ? ` (${s.aseguradora})` : ''}` : 'Privado'} · idioma: {s.idioma}
          </Texto>
          {s.resumenTriaje ? <Texto variante="cuerpo" estilo={{ marginTop: 6 }}>{s.resumenTriaje}</Texto> : null}
          <View style={{ marginTop: 8 }}>
            <Boton titulo={`Llamar al ${s.telefono}`} icono="call-outline" variante="secundario" onPress={() => Linking.openURL(telefonoMarcable(s.telefono))} />
            {s.estado === 'PENDIENTE' ? <Boton titulo="Marcar como contactado" onPress={() => cambiar(s.id, 'CONTACTADO')} /> : null}
            {s.estado === 'CONTACTADO' ? (
              <>
                <Boton titulo="Confirmar cita (elegir hueco)" icono="calendar" onPress={() => router.push({
                  pathname: '/staff/confirmar/[id]',
                  params: { id: String(s.id), profesionalId: String(s.profesionalId ?? ''), especialidadId: String(s.especialidadId ?? ''), paciente: s.paciente },
                })} />
                <Boton titulo="Descartar" variante="peligro" onPress={() => cambiar(s.id, 'DESCARTADA')} />
              </>
            ) : null}
          </View>
        </Tarjeta>
      ))}
    </Pantalla>
  );
}
