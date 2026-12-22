// Registro de accesos (BLOQUE 7): quién abrió qué y cuándo, y los intentos sin permiso. Solo ADMIN.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { api, type FilaRegistro } from '../../../api/cliente';
import { SinSesionStaff } from '../../../componentes/ZonaStaff';
import { Boton, Campo, Cargando, Casilla, MensajeError, Pantalla, Selector, Tarjeta, Texto } from '../../../componentes/ui';
import { useSesion } from '../../../estado/sesion';
import { fechaLegible } from '../../../logica/zonaHoraria';
import { color, espacio, fuente } from '../../../tema';

const ACCIONES: Record<string, string> = {
  VER_FICHA: 'Abrió la ficha', VER_DOCUMENTO: 'Abrió un documento', VER_CONVERSACION: 'Abrió una conversación', DENEGADO: 'Acceso denegado',
};
type RolFiltro = 'TODOS' | 'MEDICO' | 'GESTOR' | 'ADMIN' | 'PACIENTE';

export default function Registro() {
  const { tokenStaff } = useSesion();
  const [rol, setRol] = useState<RolFiltro>('TODOS');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [pacienteId, setPacienteId] = useState('');
  const [soloDenegados, setSoloDenegados] = useState(false);
  const [filas, setFilas] = useState<FilaRegistro[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const buscar = useCallback(() => {
    if (!tokenStaff) return;
    const f: Record<string, string> = {};
    if (rol !== 'TODOS') f.rol = rol;
    if (/^\d{4}-\d{2}-\d{2}$/.test(desde)) f.desde = desde;
    if (/^\d{4}-\d{2}-\d{2}$/.test(hasta)) f.hasta = hasta;
    if (/^\d+$/.test(pacienteId)) f.pacienteId = pacienteId;
    if (soloDenegados) f.soloDenegados = '1';
    setError(null);
    api.registro(tokenStaff, f).then(setFilas, (e: Error) => setError(e.message));
  }, [tokenStaff, rol, desde, hasta, pacienteId, soloDenegados]);
  useFocusEffect(buscar);

  if (!tokenStaff) return <Pantalla><SinSesionStaff /></Pantalla>;
  return (
    <Pantalla ancho="ancho">
      <Texto variante="titulo">Registro de accesos</Texto>
      <Texto variante="suave" estilo={{ marginBottom: espacio.m }}>
        Cada vez que alguien del personal abre una ficha, una conversación o un documento queda anotado aquí, igual que cada intento sin permiso.
      </Texto>
      <Selector etiqueta="Quién" valor={rol} onCambio={setRol} opciones={[
        { valor: 'TODOS', etiqueta: 'Todos' }, { valor: 'MEDICO', etiqueta: 'Médicos' }, { valor: 'GESTOR', etiqueta: 'Gestores' },
        { valor: 'ADMIN', etiqueta: 'ADMIN' }, { valor: 'PACIENTE', etiqueta: 'Pacientes' },
      ]} />
      <View style={{ flexDirection: 'row', gap: espacio.m, flexWrap: 'wrap' }}>
        <View style={{ flex: 1, minWidth: 180 }}><Campo etiqueta="Desde (AAAA-MM-DD)" value={desde} onChangeText={setDesde} autoCapitalize="none" /></View>
        <View style={{ flex: 1, minWidth: 180 }}><Campo etiqueta="Hasta (AAAA-MM-DD)" value={hasta} onChangeText={setHasta} autoCapitalize="none" /></View>
        <View style={{ flex: 1, minWidth: 180 }}><Campo etiqueta="Nº de paciente" value={pacienteId} onChangeText={setPacienteId} keyboardType="number-pad" /></View>
      </View>
      <Casilla marcada={soloDenegados} onCambio={setSoloDenegados} texto="Solo accesos denegados" />
      <Boton titulo="Buscar" icono="search" onPress={buscar} />
      <MensajeError error={error} />
      {!filas && !error ? <Cargando /> : null}
      {filas?.length === 0 ? <Texto variante="cuerpo">No hay registros con estos filtros.</Texto> : null}
      {filas?.map((f) => (
        <Tarjeta key={f.id}>
          <Text style={{ fontFamily: fuente.sansMedia, color: f.permitido ? color.granate : color.peligro }}>
            {ACCIONES[f.accion] ?? f.accion} · {fechaLegible(f.creadoEn)}
          </Text>
          <Texto variante="cuerpo">
            {f.persona ? `${f.persona} (${f.rol})` : f.rol ?? 'Sin sesión'}
            {f.paciente ? ` → paciente nº ${f.pacienteId} (${f.paciente})` : f.entidad ? ` → ${f.entidad.toLowerCase()}${f.entidadId ? ` nº ${f.entidadId}` : ''}` : ''}
          </Texto>
          <Texto variante="pequeno">{[f.motivo, f.ruta, f.ip ? `IP ${f.ip}` : null].filter(Boolean).join(' · ')}</Texto>
        </Tarjeta>
      ))}
    </Pantalla>
  );
}
