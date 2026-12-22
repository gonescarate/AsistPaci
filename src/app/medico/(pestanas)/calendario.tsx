// Calendario del médico: vistas día, semana y mes (hora de Madrid). Toca una cita para abrir la ficha.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api, type Calendario } from '../../../api/cliente';
import { FilaCitaMedico } from '../../../componentes/FilaCitaMedico';
import { Cargando, Icono, MensajeError, Pantalla, Selector, Texto } from '../../../componentes/ui';
import { useMedico } from '../../../estado/medico';
import { fechaMadrid, moverVista, rangoVista, rejillaMes, tituloVista, type VistaCalendario } from '../../../logica/medico';
import { sumarDias, utcAMadrid } from '../../../logica/zonaHoraria';
import { color, espacio, fuente, radio } from '../../../tema';

const DIAS_CORTOS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

function diaLargo(fecha: string) {
  const t = new Date(`${fecha}T12:00:00Z`).toLocaleDateString('es-ES', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const cuantas = (n: number, una: string, varias: string) => `${n} ${n === 1 ? una : varias}`;

export default function CalendarioMedico() {
  const { token, profesionalId, alFallar } = useMedico();
  const hoy = utcAMadrid(new Date()).fecha;
  const [vista, setVista] = useState<VistaCalendario>('dia');
  const [fecha, setFecha] = useState(hoy);
  const [cal, setCal] = useState<Calendario | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    const r = rangoVista(vista, fecha);
    setCal(null);
    api.calendario(token, profesionalId, r.desde, r.hasta).then(setCal, (e) => setError(alFallar(e)));
  }, [token, profesionalId, vista, fecha, alFallar]));

  const citasDe = (dia: string) => (cal?.citas ?? []).filter((c) => fechaMadrid(c.inicio) === dia && c.estado !== 'CANCELADA');
  const huecosDe = (dia: string) => (cal?.huecos ?? []).filter((h) => fechaMadrid(h.inicio) === dia).length;
  const r = rangoVista(vista, fecha);
  const dias: string[] = [];
  for (let d = r.inicio; d < r.fin; d = sumarDias(d, 1)) dias.push(d);

  return (
    <Pantalla ancho="ancho">
      <Selector etiqueta="Vista" valor={vista} onCambio={setVista}
        opciones={[{ valor: 'dia', etiqueta: 'Día' }, { valor: 'semana', etiqueta: 'Semana' }, { valor: 'mes', etiqueta: 'Mes' }]} />
      <View style={estilos.navegacion}>
        <Pressable onPress={() => setFecha(moverVista(vista, fecha, -1))} accessibilityRole="button" accessibilityLabel="Anterior" style={estilos.flecha}>
          <Icono nombre="chevron-back" />
        </Pressable>
        <Pressable onPress={() => setFecha(hoy)} accessibilityRole="button" accessibilityLabel="Volver a hoy" style={{ flex: 1 }}>
          <Text style={estilos.titulo}>{tituloVista(vista, fecha)}</Text>
        </Pressable>
        <Pressable onPress={() => setFecha(moverVista(vista, fecha, 1))} accessibilityRole="button" accessibilityLabel="Siguiente" style={estilos.flecha}>
          <Icono nombre="chevron-forward" />
        </Pressable>
      </View>
      <MensajeError error={error} />
      {!cal && !error ? <Cargando /> : null}

      {cal && vista === 'dia' ? (
        <>
          {citasDe(fecha).length === 0 ? <Texto variante="cuerpo">No hay citas este día.</Texto> : citasDe(fecha).map((c) => <FilaCitaMedico key={c.id} cita={c} />)}
          <Texto variante="suave" estilo={{ marginTop: espacio.s }}>Huecos libres: {huecosDe(fecha)}</Texto>
        </>
      ) : null}

      {cal && vista === 'semana' ? dias.map((d) => (
        <View key={d} style={{ marginBottom: espacio.m }}>
          <Pressable onPress={() => { setFecha(d); setVista('dia'); }} accessibilityRole="button" accessibilityLabel={`Ver ${diaLargo(d)}`}>
            <Text style={[estilos.dia, d === hoy && { color: color.granate }]}>{diaLargo(d)} · {cuantas(citasDe(d).length, 'cita', 'citas')} · {cuantas(huecosDe(d), 'libre', 'libres')}</Text>
          </Pressable>
          {citasDe(d).map((c) => <FilaCitaMedico key={c.id} cita={c} />)}
        </View>
      )) : null}

      {cal && vista === 'mes' ? (
        <View accessibilityRole="grid">
          <View style={estilos.semana}>{DIAS_CORTOS.map((d) => <Text key={d} style={estilos.cabecera}>{d}</Text>)}</View>
          {rejillaMes(fecha).map((semana, i) => (
            <View key={i} style={estilos.semana}>
              {semana.map((d, j) => d ? (
                <Pressable key={d} onPress={() => { setFecha(d); setVista('dia'); }} accessibilityRole="button"
                  accessibilityLabel={`${diaLargo(d)}: ${citasDe(d).length} citas`}
                  style={[estilos.casilla, d === hoy && { borderColor: color.granate, borderWidth: 2 }]}>
                  <Text style={estilos.numero}>{Number(d.slice(8))}</Text>
                  {citasDe(d).length > 0 ? <Text style={estilos.cuenta}>{citasDe(d).length}</Text> : null}
                </Pressable>
              ) : <View key={`v${j}`} style={[estilos.casilla, { backgroundColor: 'transparent', borderColor: 'transparent' }]} />)}
            </View>
          ))}
          <Texto variante="suave" estilo={{ marginTop: espacio.s }}>El número en granate es el total de citas del día. Toca un día para verlo.</Texto>
        </View>
      ) : null}
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  navegacion: { flexDirection: 'row', alignItems: 'center', marginBottom: espacio.m, gap: espacio.s },
  flecha: { padding: 10, borderRadius: radio, backgroundColor: color.blanco, borderWidth: 1, borderColor: color.borde },
  titulo: { fontFamily: fuente.serif, fontSize: 20, color: color.tinta, textAlign: 'center' },
  dia: { fontFamily: fuente.sansMedia, fontSize: 16, color: color.tinta, marginBottom: espacio.s },
  semana: { flexDirection: 'row', gap: 4, marginBottom: 4 },
  cabecera: { flex: 1, textAlign: 'center', fontFamily: fuente.sansMedia, color: color.texto },
  casilla: { flex: 1, minHeight: 56, backgroundColor: color.blanco, borderRadius: 8, borderWidth: 1, borderColor: color.borde, padding: 6 },
  numero: { fontFamily: fuente.sans, fontSize: 15, color: color.tinta },
  cuenta: { fontFamily: fuente.sansFuerte, fontSize: 18, color: color.granate, textAlign: 'right' },
});
