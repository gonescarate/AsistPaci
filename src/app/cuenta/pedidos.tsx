// Mis citas y solicitudes (de la cuenta y sus familiares).
import { router, useFocusEffect } from 'expo-router';
import { Linking } from 'react-native';
import { useCallback, useState } from 'react';
import { api, type Pedido } from '../../api/cliente';
import { TarjetaPedido } from '../../componentes/ListaDispositivo';
import { RequiereSesion } from '../../componentes/RequiereSesion';
import { Boton, Cargando, MensajeError, Pantalla, Texto } from '../../componentes/ui';
import { fechaLegible } from '../../logica/zonaHoraria';
import { useAuth } from '../../estado/auth';
import { usePreferencias } from '../../estado/preferencias';

export default function Pedidos() {
  const { t, idioma } = usePreferencias();
  const { cuenta } = useAuth();
  const [lista, setLista] = useState<Pedido[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useFocusEffect(useCallback(() => {
    if (cuenta) api.pedidos().then(setLista, (e: Error) => setError(e.message));
  }, [cuenta]));
  if (!cuenta) return <Pantalla><RequiereSesion /></Pantalla>;
  return (
    <Pantalla>
      <Texto variante="titulo">{t.pedidos.titulo}</Texto>
      <MensajeError error={error} />
      {!lista && !error ? <Cargando /> : null}
      {lista?.length === 0 ? <Texto variante="cuerpo">{t.pedidos.vacio}</Texto> : null}
      {lista?.map((p) => (
        <TarjetaPedido key={`${p.tipo}-${p.id}`} tipo={p.leLlamamos ? 'LLAMADA' : p.tipo}
          titulo={p.profesional ?? p.especialidad ?? (t.misCitas.tipos[p.tipo] ?? p.tipo)}
          subtitulo={[p.fecha ? fechaLegible(p.fecha, idioma) : null, t.pedidos.para(p.paciente)].filter(Boolean).join(' · ')}
          creadoEn={p.creadaEn} estado={p.estado}>
          {p.tipo === 'CITA' && p.estado === 'PROGRAMADA' && p.fecha && p.fecha > new Date().toISOString() ? (
            <>
              {p.enlaceVideo ? <Boton titulo={t.citaPaciente.video} icono="videocam" onPress={() => Linking.openURL(p.enlaceVideo!)} /> : null}
              {p.cuestionario ? (
                <Boton titulo={p.cuestionario === 'COMPLETADO' ? t.cuestionario.revisar : t.cuestionario.boton} icono="clipboard-outline"
                  variante={p.cuestionario === 'COMPLETADO' ? 'secundario' : 'primario'}
                  onPress={() => router.push({ pathname: '/cuenta/cuestionario/[id]', params: { id: String(p.id) } })} />
              ) : null}
              <Boton titulo={t.citaPaciente.gestionar} variante="secundario" onPress={() => router.push({
                pathname: '/cuenta/cita/[id]', params: { id: String(p.id), inicio: p.fecha!, profesional: p.profesional ?? '' },
              })} />
            </>
          ) : null}
        </TarjetaPedido>
      ))}
    </Pantalla>
  );
}
