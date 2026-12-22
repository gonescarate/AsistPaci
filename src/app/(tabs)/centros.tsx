// Pedir cita: buscador por especialidad, síntoma o médico, y Centers del hospital (MEMORIAL.md §2).
// Al tocar un médico se va directo a pedir cita con él.
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, type Centro, type ProfesionalResumen } from '../../api/cliente';
import { irAHablarConPersona } from '../../componentes/BotonPersona';
import { Cargando, FilaNavegable, Icono, MensajeError, Pantalla, Parrafo, Subtitulo, Texto } from '../../componentes/ui';
import { useT } from '../../estado/preferencias';
import { normalizar } from '../../logica/texto';
import { color, espacio, fuente, radio } from '../../tema';

// Bloque 8: durante el piloto, lo que no participa lleva a "Hablar con una persona".
function destino(e: { id: number; enPiloto?: boolean }) {
  return e.enPiloto === false
    ? { onPress: () => irAHablarConPersona(false) }
    : { href: { pathname: '/especialidad/[id]' as const, params: { id: String(e.id) } } };
}

type ProfesionalBusqueda = ProfesionalResumen & { especialidadId: number; especialidad: string };

// Palabras de uso común (en español e inglés) que llevan a una especialidad aunque no aparezcan en su nombre.
const SINONIMOS: Record<string, string[]> = {
  'Traumatología y Cirugía Ortopédica': ['rodilla', 'hombro', 'espalda', 'cadera', 'tobillo', 'hueso', 'fractura', 'trauma', 'knee', 'shoulder', 'back', 'hip', 'bone'],
  'Dermatología y Venereología': ['piel', 'lunar', 'acne', 'mancha', 'dermatologo', 'skin', 'mole', 'derma'],
  'Otorrinolaringología': ['oido', 'garganta', 'nariz', 'vertigo', 'otorrino', 'orl', 'ear', 'throat', 'nose', 'ent'],
  'Oftalmología': ['ojo', 'vista', 'gafas', 'oculista', 'eye', 'sight'],
  'Cardiología': ['corazon', 'pecho', 'tension', 'cardiologo', 'heart', 'cardio'],
  'Aparato Digestivo': ['estomago', 'digestivo', 'higado', 'colon', 'stomach', 'liver'],
  'Neurología': ['cabeza', 'migrana', 'memoria', 'neurologo', 'headache', 'memory', 'neuro'],
  'Psiquiatría': ['ansiedad', 'depresion', 'psiquiatra', 'tdah', 'anxiety', 'adhd'],
  'Pediatría': ['nino', 'nina', 'bebe', 'hijo', 'pediatra', 'child', 'baby', 'kid'],
  'Neumología': ['pulmon', 'tos', 'asma', 'respirar', 'lung', 'cough', 'asthma'],
  'Endocrinología y Nutrición': ['tiroides', 'diabetes', 'peso', 'nutricion', 'thyroid', 'weight'],
  'Ginecología': ['ginecologo', 'regla', 'menopausia', 'gynaec', 'gynec'],
};

export default function PedirCita() {
  const t = useT();
  const [centros, setCentros] = useState<Centro[] | null>(null);
  const [profesionales, setProfesionales] = useState<ProfesionalBusqueda[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [abierto, setAbierto] = useState<number | null>(null);

  useEffect(() => {
    Promise.all([api.centros(), api.profesionales()]).then(([c, p]) => {
      setCentros(c);
      setProfesionales(p);
    }, (e: Error) => setError(e.message));
  }, []);

  const q = normalizar(busqueda);
  const resultados = useMemo(() => {
    if (q.length < 2 || !centros) return null;
    const especialidades = centros.flatMap((c) => c.especialidades.map((e) => ({ ...e, center: c.nombre })))
      .filter((e) => normalizar(e.nombre).includes(q) || (SINONIMOS[e.nombre] ?? []).some((s) => s.startsWith(q) || q.includes(s)));
    const medicos = profesionales
      .filter((p) => normalizar(`${p.nombre} ${p.subespecialidad ?? ''}`).includes(q))
      .slice(0, 20);
    return { especialidades, medicos };
  }, [q, centros, profesionales]);

  return (
    <Pantalla>
      <Texto variante="titulo">{t.buscar.titulo}</Texto>
      <View style={estilos.buscador}>
        <Icono nombre="search" tam={24} colorIcono={color.granate} />
        <TextInput style={estilos.entrada} value={busqueda} onChangeText={setBusqueda} placeholder={t.buscar.placeholder}
          placeholderTextColor={color.apagado} accessibilityLabel={t.buscar.placeholder} autoCorrect={false} />
        {busqueda ? <Pressable onPress={() => setBusqueda('')} accessibilityRole="button" accessibilityLabel={t.buscar.borrar} hitSlop={10}><Icono nombre="close-circle" tam={26} colorIcono={color.apagado} /></Pressable> : null}
      </View>

      <MensajeError error={error} />
      {!centros && !error ? <Cargando /> : null}

      {resultados ? (
        <>
          {resultados.especialidades.length === 0 && resultados.medicos.length === 0 ? <Parrafo suave>{t.buscar.nada(busqueda)}</Parrafo> : null}
          {resultados.especialidades.length ? <Subtitulo>{t.buscar.especialidades}</Subtitulo> : null}
          {resultados.especialidades.map((e) => (
            <FilaNavegable key={e.id} icono="medical-outline" titulo={e.nombre} detalle={e.enPiloto === false ? t.buscar.fueraPiloto : e.center}
              {...destino(e)} />
          ))}
          {resultados.medicos.length ? <Subtitulo>{t.buscar.profesionales}</Subtitulo> : null}
          {resultados.medicos.map((p) => (
            <FilaNavegable key={p.id} icono="person-outline" titulo={p.nombre}
              detalle={`${p.especialidad}${p.subespecialidad ? ` · ${p.subespecialidad}` : ''}`}
              href={{ pathname: '/cita/nueva', params: { profesionalId: String(p.id) } }} />
          ))}
        </>
      ) : (
        <>
          <Subtitulo>{t.buscar.centros}</Subtitulo>
          {centros?.map((c) => {
            const visible = abierto === c.id;
            return (
              <View key={c.id} style={[estilos.centro, visible && { borderColor: color.rosa }]}>
                <Pressable style={estilos.centroCabecera} onPress={() => setAbierto(visible ? null : c.id)} accessibilityRole="button"
                  accessibilityState={{ expanded: visible }}>
                  <View style={{ flex: 1 }}>
                    <Text style={estilos.centroNombre}>{c.nombre}</Text>
                    <Text style={estilos.centroDetalle} numberOfLines={visible ? undefined : 1}>{c.especialidades.map((e) => e.nombre).join(' · ')}</Text>
                  </View>
                  <View style={estilos.chevron}><Icono nombre={visible ? 'remove' : 'add'} tam={22} /></View>
                </Pressable>
                {visible ? (
                  <View style={estilos.lista}>
                    {c.especialidades.map((e) => (
                      <FilaNavegable key={e.id} titulo={e.nombre}
                        detalle={e.enPiloto === false ? t.buscar.fueraPiloto : e.reservable ? t.buscar.nProf(e.profesionales) : t.buscar.soloEspecialista}
                        {...destino(e)} />
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}
        </>
      )}
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  buscador: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: color.blanco, borderRadius: 999,
    borderWidth: 2, borderColor: color.rosa, paddingHorizontal: espacio.l, marginTop: espacio.s },
  entrada: { flex: 1, paddingVertical: 16, fontSize: 18, fontFamily: fuente.sans, color: color.tinta },
  centro: { backgroundColor: color.blanco, borderRadius: radio, borderWidth: 1, borderColor: color.borde, marginBottom: espacio.s, overflow: 'hidden' },
  centroCabecera: { flexDirection: 'row', alignItems: 'center', padding: espacio.l, gap: espacio.m },
  centroNombre: { fontFamily: fuente.serif, fontSize: 21, color: color.tinta },
  centroDetalle: { fontFamily: fuente.sans, fontSize: 15, color: color.apagado, marginTop: 4, lineHeight: 21 },
  chevron: { width: 38, height: 38, borderRadius: 19, backgroundColor: color.granateSuave, alignItems: 'center', justifyContent: 'center' },
  lista: { backgroundColor: color.arena, padding: espacio.s, paddingBottom: 0 },
});
