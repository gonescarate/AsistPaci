// Piloto (BLOQUE 8): qué Centers, especialidades y médicos participan, y activarlo.
// Una especialidad "como su Center" participa si su Center participa; un médico "como su especialidad", igual.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { api, type EstadoPiloto } from '../../../api/cliente';
import { SinSesionStaff } from '../../../componentes/ZonaStaff';
import { Aviso, Boton, Cargando, Casilla, MensajeError, Pantalla, Selector, Subtitulo, Tarjeta, Texto } from '../../../componentes/ui';
import { useSesion } from '../../../estado/sesion';
import { espacio } from '../../../tema';

type Tri = 'HEREDA' | 'SI' | 'NO';
const aTri = (v: boolean | null): Tri => (v === null ? 'HEREDA' : v ? 'SI' : 'NO');
const deTri = (v: Tri): boolean | null => (v === 'HEREDA' ? null : v === 'SI');

export default function Piloto() {
  const { tokenStaff } = useSesion();
  const [estado, setEstado] = useState<EstadoPiloto | null>(null);
  const [abierto, setAbierto] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(() => {
    if (tokenStaff) api.piloto(tokenStaff).then(setEstado, (e: Error) => setError(e.message));
  }, [tokenStaff]);
  useFocusEffect(cargar);

  if (!tokenStaff) return <Pantalla><SinSesionStaff /></Pantalla>;
  if (!estado) return <Pantalla>{error ? <MensajeError error={error} /> : <Cargando />}</Pantalla>;

  const hacer = (fn: () => Promise<unknown>) => {
    setError(null);
    fn().then(cargar, (e: Error) => setError(e.message));
  };
  const participan = estado.especialidades.filter((e) => e.participa);

  return (
    <Pantalla ancho="ancho">
      <Texto variante="titulo">Piloto</Texto>
      {estado.activo
        ? <Aviso tipo="ok">El piloto está activo: el asistente solo recomienda lo que participa ({participan.length} especialidades). Lo demás se pide por teléfono o con «Le llamamos».</Aviso>
        : <Aviso tipo="aviso">El piloto está desactivado: el asistente recomienda todas las especialidades.</Aviso>}
      <Boton titulo={estado.activo ? 'Desactivar el piloto' : 'Activar el piloto'} variante={estado.activo ? 'secundario' : 'primario'}
        onPress={() => hacer(() => api.activarPiloto(tokenStaff, !estado.activo))} />
      <MensajeError error={error} />

      <Subtitulo>Participan ahora</Subtitulo>
      <Texto variante="cuerpo">{participan.map((e) => e.nombre).join(' · ') || 'Ninguna especialidad'}</Texto>

      <Subtitulo>Centers</Subtitulo>
      {estado.centers.map((c) => {
        const especialidades = estado.especialidades.filter((e) => e.centerId === c.id);
        return (
          <Tarjeta key={c.id}>
            <Casilla marcada={c.enPiloto} onCambio={(v) => hacer(() => api.marcarPiloto(tokenStaff, 'centers', c.id, v))} texto={c.nombre} />
            <Boton titulo={abierto === c.id ? 'Ocultar especialidades' : `Especialidades (${especialidades.length})`} variante="secundario"
              onPress={() => setAbierto(abierto === c.id ? null : c.id)} />
            {abierto === c.id ? especialidades.map((e) => {
              const medicos = estado.profesionales.filter((p) => p.especialidadId === e.id);
              return (
                <View key={e.id} style={{ marginTop: espacio.m, paddingLeft: espacio.m }}>
                  <Texto variante="fuerte">{e.nombre}{e.participa ? ' · participa' : ''}</Texto>
                  <Selector valor={aTri(e.enPiloto)} onCambio={(v) => hacer(() => api.marcarPiloto(tokenStaff, 'especialidades', e.id, deTri(v)))}
                    opciones={[{ valor: 'HEREDA', etiqueta: 'Como su Center' }, { valor: 'SI', etiqueta: 'Sí' }, { valor: 'NO', etiqueta: 'No' }]} />
                  {e.participa ? medicos.map((p) => (
                    <View key={p.id} style={{ paddingLeft: espacio.m }}>
                      <Texto variante="pequeno">{p.nombre}{p.participa ? '' : ' (no participa)'}</Texto>
                      <Selector valor={aTri(p.enPiloto)} onCambio={(v) => hacer(() => api.marcarPiloto(tokenStaff, 'profesionales', p.id, deTri(v)))}
                        opciones={[{ valor: 'HEREDA', etiqueta: 'Como su especialidad' }, { valor: 'SI', etiqueta: 'Sí' }, { valor: 'NO', etiqueta: 'No' }]} />
                    </View>
                  )) : null}
                </View>
              );
            }) : null}
          </Tarjeta>
        );
      })}
    </Pantalla>
  );
}
