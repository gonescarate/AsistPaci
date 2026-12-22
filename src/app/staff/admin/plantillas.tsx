// Plantillas de resumen pre-consulta (BLOQUE 5): preguntas por especialidad, editables por ADMIN.
// Quedan "pendientes de validación médica" hasta que un médico del hospital las revise.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { api, type PlantillaResumen, type PreguntaPlantilla } from '../../../api/cliente';
import { SinSesionStaff } from '../../../componentes/ZonaStaff';
import { Aviso, Boton, Campo, Cargando, MensajeError, Pantalla, Tarjeta, Texto } from '../../../componentes/ui';
import { useSesion } from '../../../estado/sesion';
import { espacio } from '../../../tema';

function claveDe(texto: string, usadas: string[]) {
  const base = texto.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, '').trim().split(/\s+/).slice(0, 2).join('_').slice(0, 24) || 'pregunta';
  let clave = base.length >= 2 ? base : `p_${base}`;
  for (let i = 2; usadas.includes(clave); i++) clave = `${base}_${i}`;
  return clave;
}

function Editor({ plantilla, token, alGuardar }: { plantilla: PlantillaResumen; token: string; alGuardar: () => void }) {
  const [preguntas, setPreguntas] = useState<PreguntaPlantilla[]>(plantilla.preguntas);
  const [validador, setValidador] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const cambiar = (i: number, campo: 'es' | 'en', v: string) => setPreguntas((ps) => ps.map((p, j) => (j === i ? { ...p, [campo]: v } : p)));

  async function guardar(cambios: Parameters<typeof api.guardarPlantilla>[2], ok: string) {
    setError(null);
    setAviso(null);
    try {
      await api.guardarPlantilla(token, plantilla.id, cambios);
      setAviso(ok);
      alGuardar();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Tarjeta>
      <Texto variante="tituloTarjeta">{plantilla.especialidad}</Texto>
      {plantilla.validada
        ? <Aviso tipo="ok">Validada por {plantilla.validadaPor}.</Aviso>
        : <Aviso tipo="aviso">Pendiente de validación médica.</Aviso>}
      {preguntas.map((p, i) => (
        <View key={p.clave} style={{ marginBottom: espacio.m }}>
          <Campo etiqueta={`Pregunta ${i + 1} (español)`} value={p.es} onChangeText={(v) => cambiar(i, 'es', v)} />
          <Campo etiqueta={`Pregunta ${i + 1} (inglés)`} value={p.en} onChangeText={(v) => cambiar(i, 'en', v)} />
          <Boton titulo="Quitar esta pregunta" variante="secundario" icono="trash-outline" deshabilitado={preguntas.length <= 1}
            onPress={() => setPreguntas((ps) => ps.filter((_, j) => j !== i))} />
        </View>
      ))}
      <Boton titulo="Añadir una pregunta" variante="secundario" icono="add" onPress={() => setPreguntas((ps) => [
        ...ps, { clave: claveDe(`nueva ${ps.length + 1}`, ps.map((x) => x.clave)), es: '', en: '', patrones: [] },
      ])} />
      <MensajeError error={error} />
      {aviso ? <Aviso tipo="ok">{aviso}</Aviso> : null}
      <Boton titulo="Guardar las preguntas" icono="save-outline"
        onPress={() => guardar({ preguntas }, 'Guardado. Si has cambiado preguntas, la plantilla vuelve a estar pendiente de validación médica.')} />
      {!plantilla.validada ? (
        <>
          <Campo etiqueta="Médico que la ha validado" value={validador} onChangeText={setValidador} placeholder="Nombre y apellidos" />
          <Boton titulo="Marcar como validada" variante="secundario" deshabilitado={validador.trim().length < 3}
            onPress={() => guardar({ validada: true, validadaPor: validador.trim() }, 'Marcada como validada.')} />
        </>
      ) : null}
    </Tarjeta>
  );
}

export default function Plantillas() {
  const { tokenStaff } = useSesion();
  const [lista, setLista] = useState<PlantillaResumen[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cargar = useCallback(() => {
    if (tokenStaff) api.plantillas(tokenStaff).then(setLista, (e: Error) => setError(e.message));
  }, [tokenStaff]);
  useFocusEffect(cargar);
  if (!tokenStaff) return <Pantalla><SinSesionStaff /></Pantalla>;
  return (
    <Pantalla ancho="ancho">
      <Texto variante="titulo">Plantillas de resumen</Texto>
      <Texto variante="suave">
        El asistente hace estas preguntas antes de proponer la cita y el resumen para el médico sale con este formato.
        Después de confirmar la cita, el paciente las ve como cuestionario previo.
      </Texto>
      <MensajeError error={error} />
      {!lista && !error ? <Cargando /> : null}
      {lista?.map((p) => (
        <Editor key={`${p.id}-${p.actualizadaEn}`} plantilla={p} token={tokenStaff} alGuardar={cargar} />
      ))}
    </Pantalla>
  );
}
