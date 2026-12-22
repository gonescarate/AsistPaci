// El gestor confirma una solicitud eligiendo un hueco del calendario del médico (BLOQUE 3).
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { api, type Hueco, type ProfesionalResumen } from '../../../api/cliente';
import { SelectorHuecos } from '../../../componentes/SelectorHuecos';
import { SinSesionStaff } from '../../../componentes/ZonaStaff';
import { Aviso, Boton, Campo, Cargando, MensajeError, Pantalla, Paso, Selector, Texto } from '../../../componentes/ui';
import { useSesion } from '../../../estado/sesion';
import { fechaLegible } from '../../../logica/zonaHoraria';

export default function Confirmar() {
  const { tokenStaff } = useSesion();
  const p = useLocalSearchParams<{ id: string; profesionalId?: string; especialidadId?: string; paciente?: string }>();
  const [profesionalId, setProfesionalId] = useState<string | null>(p.profesionalId || null);
  const [medicos, setMedicos] = useState<ProfesionalResumen[]>([]);
  const [huecos, setHuecos] = useState<Hueco[] | null>(null);
  const [inicio, setInicio] = useState<string | null>(null);
  const [enlace, setEnlace] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (p.especialidadId) api.especialidad(Number(p.especialidadId)).then((e) => setMedicos(e.profesionales), () => undefined);
  }, [p.especialidadId]);

  useEffect(() => {
    if (!tokenStaff || !profesionalId) return;
    const desde = new Date().toISOString();
    const hasta = new Date(Date.now() + 21 * 24 * 3600 * 1000).toISOString();
    api.calendario(tokenStaff, Number(profesionalId), desde, hasta).then((c) => setHuecos(c.huecos), (e: Error) => setError(e.message));
  }, [tokenStaff, profesionalId]);

  if (!tokenStaff) return <Pantalla><SinSesionStaff /></Pantalla>;
  const hueco = huecos?.find((h) => h.inicio === inicio);

  return (
    <Pantalla>
      <Texto variante="titulo">Confirmar cita</Texto>
      {p.paciente ? <Texto variante="suave">Paciente: {p.paciente}</Texto> : null}
      <MensajeError error={error} />
      {medicos.length > 0 ? (
        <Paso numero={1} titulo="Médico">
          <Selector valor={profesionalId} onCambio={(v) => { setProfesionalId(v); setInicio(null); setHuecos(null); }}
            opciones={medicos.map((m) => ({ valor: String(m.id), etiqueta: m.nombre }))} />
        </Paso>
      ) : null}
      <Paso numero={medicos.length ? 2 : 1} titulo="Elige el hueco que has acordado con el paciente">
        {!profesionalId ? <Texto variante="suave">Elige primero el médico.</Texto> : huecos === null ? <Cargando /> : huecos.length === 0 ? (
          <>
            <Aviso tipo="aviso">Este médico no tiene huecos libres en las próximas 3 semanas (o aún no tiene horario).</Aviso>
            <Boton titulo="Ver su agenda" variante="secundario" icono="calendar-outline"
              onPress={() => router.push({ pathname: '/staff/agenda/[id]', params: { id: profesionalId } })} />
          </>
        ) : (
          <SelectorHuecos huecos={huecos} valor={inicio} onCambio={setInicio} />
        )}
      </Paso>
      {hueco?.modalidad === 'VIDEOLLAMADA' ? (
        <Campo etiqueta="Enlace de la videollamada (https://…)" value={enlace} onChangeText={setEnlace} autoCapitalize="none" />
      ) : null}
      {hueco ? <Aviso>Se confirmará para el {fechaLegible(hueco.inicio)} y el paciente recibirá un email.</Aviso> : null}
      <Boton titulo="Confirmar cita" icono="checkmark-circle" cargando={enviando} deshabilitado={!hueco} onPress={async () => {
        setError(null);
        setEnviando(true);
        try {
          await api.confirmarSolicitud(tokenStaff, Number(p.id), {
            profesionalId: Number(profesionalId), inicio: hueco!.inicio, modalidad: hueco!.modalidad, enlaceVideo: enlace.trim() || undefined,
          });
          router.back();
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setEnviando(false);
        }
      }} />
    </Pantalla>
  );
}
