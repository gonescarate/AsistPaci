// Especialidad → médicos. Al tocar un médico se pide cita con él directamente (MEMORIAL.md §2).
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { api, type Especialidad } from '../../api/cliente';
import { Aviso, Cargando, FilaNavegable, MensajeError, Pantalla, Subtitulo, Texto } from '../../componentes/ui';
import { useT } from '../../estado/preferencias';

export default function VistaEspecialidad() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [esp, setEsp] = useState<Especialidad | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.especialidad(Number(id)).then(setEsp, (e: Error) => setError(e.message));
  }, [id]);

  if (error) return <Pantalla><MensajeError error={error} /></Pantalla>;
  if (!esp) return <Pantalla><Cargando /></Pantalla>;

  // Agrupa por subespecialidad para que sea fácil elegir (p. ej. Rodilla, Cadera…).
  const grupos = new Map<string, typeof esp.profesionales>();
  for (const p of esp.profesionales) {
    const k = p.subespecialidad ?? '';
    grupos.set(k, [...(grupos.get(k) ?? []), p]);
  }

  return (
    <Pantalla>
      <Stack.Screen options={{ title: esp.nombre }} />
      <Texto variante="titulo">{esp.nombre}</Texto>
      <Texto variante="suave">{esp.center}</Texto>
      {!esp.reservable ? <Aviso tipo="aviso">{t.especialidad.noReservable}</Aviso> : (
        <>
          <View style={{ height: 12 }} />
          <FilaNavegable icono="calendar" titulo={t.especialidad.cualquiera} detalle={t.especialidad.cualquieraDetalle}
            onPress={() => router.push({ pathname: '/cita/nueva', params: { especialidadId: String(esp.id) } })} />
          {esp.profesionales.length === 0 ? <Aviso>{t.especialidad.sinMedicos}</Aviso> : null}
          {[...grupos.entries()].map(([sub, lista]) => (
            <View key={sub || 'general'}>
              <Subtitulo>{sub || (grupos.size > 1 ? t.especialidad.general : t.especialidad.medicos)}</Subtitulo>
              {lista.map((p) => (
                <FilaNavegable key={p.id} icono="person-outline" titulo={p.nombre} detalle={`${t.especialidad.pedir}  →`}
                  href={{ pathname: '/cita/nueva', params: { profesionalId: String(p.id) } }} />
              ))}
            </View>
          ))}
        </>
      )}
    </Pantalla>
  );
}
