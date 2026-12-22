// Bandeja de gestores: solicitudes ordenadas por prioridad del triaje (MEMORIAL.md §6).
import { useCallback, useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { api, type SolicitudBandeja } from '../../api/cliente';
import { Boton, Cargando, MensajeError, Pantalla, Parrafo, Tarjeta } from '../../componentes/ui';
import { useSesion } from '../../estado/sesion';
import { SinSesionStaff } from '../../componentes/ZonaStaff';
import { telefonoMarcable } from '../../logica/hospital';
import { ETIQUETA_PRIORIDAD, type Prioridad } from '../../logica/reserva';
import { color } from '../../tema';

const HORARIO: Record<string, string> = { MANANA: 'mañana', TARDE: 'tarde', INDIFERENTE: 'cualquier hora' };

export default function Bandeja() {
  const { tokenStaff } = useSesion();
  const [lista, setLista] = useState<SolicitudBandeja[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(() => {
    if (tokenStaff) api.bandeja(tokenStaff).then(setLista, (e: Error) => setError(e.message));
  }, [tokenStaff]);

  useEffect(cargar, [cargar]);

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
      <MensajeError error={error} />
      {!lista && !error ? <Cargando /> : null}
      {lista?.length === 0 ? <Parrafo>No hay solicitudes pendientes.</Parrafo> : null}
      {lista?.map((s) => (
        <Tarjeta key={s.id}>
          <Text style={{ fontWeight: '700', color: s.prioridad === 1 ? color.peligro : color.granate }}>
            {ETIQUETA_PRIORIDAD[s.prioridad as Prioridad]} · {s.estado}{s.leLlamamos ? ' · Le llamamos' : ''}
          </Text>
          <Text style={{ fontSize: 16, fontWeight: '600', color: color.tinta, marginTop: 4 }}>
            {s.paciente}{s.responsable ? ` (responsable: ${s.responsable})` : ''}
          </Text>
          <Text style={{ color: color.apagado }}>
            {s.profesional ?? s.especialidad ?? 'Sin médico elegido'} · {HORARIO[s.preferenciaHorario]}
            {s.preferenciaDias ? ` · ${s.preferenciaDias}` : ''} · {s.modalidad.toLowerCase()}
          </Text>
          <Text style={{ color: color.apagado }}>
            {s.tipoPago === 'POLIZA_REEMBOLSO' ? `Póliza de reembolso${s.aseguradora ? ` (${s.aseguradora})` : ''}` : 'Privado'} · idioma: {s.idioma}
          </Text>
          {s.resumenTriaje ? <Text style={{ color: color.tinta, marginTop: 6 }}>{s.resumenTriaje}</Text> : null}
          <View style={{ marginTop: 8 }}>
            <Boton titulo={`Llamar al ${s.telefono}`} variante="secundario" onPress={() => Linking.openURL(telefonoMarcable(s.telefono))} />
            {s.estado === 'PENDIENTE' ? <Boton titulo="Marcar como contactado" onPress={() => cambiar(s.id, 'CONTACTADO')} /> : null}
            {s.estado === 'CONTACTADO' ? (
              <>
                <Boton titulo="Cita confirmada" onPress={() => cambiar(s.id, 'CONFIRMADA')} />
                <Boton titulo="Descartar" variante="peligro" onPress={() => cambiar(s.id, 'DESCARTADA')} />
              </>
            ) : null}
          </View>
        </Tarjeta>
      ))}
    </Pantalla>
  );
}
