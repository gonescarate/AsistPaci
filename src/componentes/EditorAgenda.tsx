// Editor de horario de trabajo y ausencias de un médico (BLOQUE 3). Lo usan el propio médico y gestores/ADMIN.
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api, type Ausencia, type Franja } from '../api/cliente';
import { madridAUtc, utcAMadrid, ZONA } from '../logica/zonaHoraria';
import { color, espacio, fuente, radio } from '../tema';
import { Aviso, Boton, Campo, MensajeError, Paso, Selector, Texto } from './ui';

const DIAS = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

function fechaEs(iso: string) {
  return new Date(iso).toLocaleString('es-ES', { timeZone: ZONA, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function EditorAgenda({ token, profesionalId }: { token: string; profesionalId: number }) {
  const [franjas, setFranjas] = useState<Franja[] | null>(null);
  const [ausencias, setAusencias] = useState<Ausencia[]>([]);
  const [nueva, setNueva] = useState<Franja>({ diaSemana: 1, horaInicio: '09:00', horaFin: '14:00', modalidad: 'PRESENCIAL', duracionMin: 30 });
  const [aus, setAus] = useState({ desde: '', hasta: '', motivo: '' });
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(() => {
    api.horario(token, profesionalId).then(setFranjas, (e: Error) => setError(e.message));
    api.ausencias(token, profesionalId).then(setAusencias, () => undefined);
  }, [token, profesionalId]);
  useEffect(cargar, [cargar]);

  async function guardar(lista: Franja[]) {
    setError(null);
    try {
      setFranjas(await api.guardarHorario(token, profesionalId, lista));
      setAviso('Horario guardado.');
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function anadirAusencia() {
    setError(null);
    // Fechas en formato DD/MM/AAAA: la ausencia va desde el inicio del primer día hasta el final del último (hora de Madrid).
    const aIso = (v: string, fin: boolean) => {
      const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v.trim());
      if (!m) return null;
      const fecha = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
      return madridAUtc(fecha, fin ? '23:59' : '00:00')?.toISOString() ?? null;
    };
    const desde = aIso(aus.desde, false);
    const hasta = aIso(aus.hasta || aus.desde, true);
    if (!desde || !hasta) return setError('Escribe las fechas como DD/MM/AAAA.');
    try {
      const r = await api.crearAusencia(token, profesionalId, { desde, hasta, motivo: aus.motivo.trim() || undefined });
      setAviso(r.citasAfectadas ? `Ausencia guardada. Atención: hay ${r.citasAfectadas} cita(s) en esas fechas; habla con los pacientes.` : 'Ausencia guardada.');
      setAus({ desde: '', hasta: '', motivo: '' });
      cargar();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <View>
      {aviso ? <Aviso tipo="ok">{aviso}</Aviso> : null}
      <MensajeError error={error} />
      <Paso numero={1} titulo="Horario semanal">
        {franjas?.length === 0 ? <Texto variante="suave">Sin horario: no se ofrecen huecos.</Texto> : null}
        {franjas?.map((f, i) => (
          <View key={i} style={estilos.franja}>
            <Text style={estilos.franjaTexto}>
              {DIAS[f.diaSemana]} · {f.horaInicio}–{f.horaFin} · {f.duracionMin} min · {f.modalidad === 'VIDEOLLAMADA' ? 'Videollamada' : 'Presencial'}
            </Text>
            <Pressable onPress={() => guardar(franjas.filter((_, j) => j !== i))} accessibilityRole="button" accessibilityLabel="Quitar franja">
              <Text style={estilos.quitar}>Quitar</Text>
            </Pressable>
          </View>
        ))}
        <Selector etiqueta="Día" valor={String(nueva.diaSemana)} onCambio={(v) => setNueva({ ...nueva, diaSemana: Number(v) })}
          opciones={DIAS.slice(1).map((d, i) => ({ valor: String(i + 1), etiqueta: d.slice(0, 3) }))} />
        <View style={{ flexDirection: 'row', gap: espacio.s }}>
          <View style={{ flex: 1 }}><Campo etiqueta="Desde (HH:MM)" value={nueva.horaInicio} onChangeText={(v) => setNueva({ ...nueva, horaInicio: v })} /></View>
          <View style={{ flex: 1 }}><Campo etiqueta="Hasta (HH:MM)" value={nueva.horaFin} onChangeText={(v) => setNueva({ ...nueva, horaFin: v })} /></View>
        </View>
        <Selector etiqueta="Duración de la consulta" valor={String(nueva.duracionMin)} onCambio={(v) => setNueva({ ...nueva, duracionMin: Number(v) })}
          opciones={['15', '20', '30', '45', '60'].map((m) => ({ valor: m, etiqueta: `${m} min` }))} />
        <Selector etiqueta="Modalidad" valor={nueva.modalidad} onCambio={(v) => setNueva({ ...nueva, modalidad: v })}
          opciones={[{ valor: 'PRESENCIAL', etiqueta: 'Presencial' }, { valor: 'VIDEOLLAMADA', etiqueta: 'Videollamada' }]} />
        <Boton titulo="Añadir franja" icono="add" variante="secundario" onPress={() => guardar([...(franjas ?? []), nueva])} />
      </Paso>

      <Paso numero={2} titulo="Ausencias (vacaciones, congresos…)">
        {ausencias.map((a) => (
          <View key={a.id} style={estilos.franja}>
            <Text style={estilos.franjaTexto}>{fechaEs(a.desde)} → {fechaEs(a.hasta)}{a.motivo ? ` · ${a.motivo}` : ''}</Text>
            <Pressable onPress={() => api.borrarAusencia(token, a.id).then(cargar, (e: Error) => setError(e.message))} accessibilityRole="button">
              <Text style={estilos.quitar}>Quitar</Text>
            </Pressable>
          </View>
        ))}
        <View style={{ flexDirection: 'row', gap: espacio.s }}>
          <View style={{ flex: 1 }}><Campo etiqueta="Desde (DD/MM/AAAA)" value={aus.desde} onChangeText={(v) => setAus({ ...aus, desde: v })} /></View>
          <View style={{ flex: 1 }}><Campo etiqueta="Hasta (DD/MM/AAAA)" value={aus.hasta} onChangeText={(v) => setAus({ ...aus, hasta: v })} /></View>
        </View>
        <Campo etiqueta="Motivo (opcional)" value={aus.motivo} onChangeText={(v) => setAus({ ...aus, motivo: v })} />
        <Boton titulo="Añadir ausencia" icono="airplane-outline" variante="secundario" onPress={anadirAusencia} />
      </Paso>
      <Texto variante="pequeno">Horas en hora de Madrid. Hoy: {utcAMadrid(new Date()).fecha}.</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  franja: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: color.arena, borderRadius: radio, padding: espacio.s + 2, marginBottom: 6 },
  franjaTexto: { flex: 1, fontFamily: fuente.sans, fontSize: 16, color: color.tinta },
  quitar: { fontFamily: fuente.sansMedia, color: color.peligro, textDecorationLine: 'underline', padding: 4 },
});
