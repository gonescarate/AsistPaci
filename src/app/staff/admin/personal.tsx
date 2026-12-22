// Personal (BLOQUE 2): el ADMIN da de alta a médicos, gestores y administradores (invitación por email) y puede desactivarlos.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { api, type PersonaStaff, type RolStaff } from '../../../api/cliente';
import { SinSesionStaff } from '../../../componentes/ZonaStaff';
import { Aviso, Boton, Campo, Cargando, MensajeError, Pantalla, Paso, Selector, Subtitulo, Tarjeta, Texto } from '../../../componentes/ui';
import { useSesion } from '../../../estado/sesion';
import { normalizar } from '../../../logica/texto';
import { color, fuente } from '../../../tema';

const ROLES: { valor: RolStaff; etiqueta: string }[] = [
  { valor: 'MEDICO', etiqueta: 'Médico/a' }, { valor: 'GESTOR', etiqueta: 'Gestor/a' }, { valor: 'ADMIN', etiqueta: 'Administrador/a' },
];

export default function Personal() {
  const { tokenStaff } = useSesion();
  const [lista, setLista] = useState<PersonaStaff[] | null>(null);
  const [profesionales, setProfesionales] = useState<{ id: number; nombre: string; especialidad: string }[]>([]);
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [rol, setRol] = useState<RolStaff>('GESTOR');
  const [buscar, setBuscar] = useState('');
  const [profesionalId, setProfesionalId] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(() => {
    if (tokenStaff) api.personal(tokenStaff).then(setLista, (e: Error) => setError(e.message));
  }, [tokenStaff]);
  useEffect(() => {
    cargar();
    api.profesionales().then(setProfesionales, () => undefined);
  }, [cargar]);

  const candidatos = useMemo(() => {
    const q = normalizar(buscar);
    return q.length < 2 ? [] : profesionales.filter((p) => normalizar(p.nombre).includes(q)).slice(0, 8);
  }, [buscar, profesionales]);

  if (!tokenStaff) return <Pantalla><SinSesionStaff /></Pantalla>;

  async function alta() {
    setError(null);
    setAviso(null);
    try {
      const r = await api.altaPersonal(tokenStaff!, { nombre: nombre.trim(), email: email.trim(), rol, profesionalId: rol === 'MEDICO' && profesionalId ? Number(profesionalId) : undefined });
      setAviso(`Invitación enviada a ${email.trim()}.${r.enlace ? ` (Desarrollo: ${r.enlace})` : ''}`);
      setNombre(''); setEmail(''); setBuscar(''); setProfesionalId(null);
      cargar();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Pantalla>
      <Texto variante="titulo">Personal</Texto>
      {aviso ? <Aviso tipo="ok">{aviso}</Aviso> : null}
      <MensajeError error={error} />

      <Paso numero={1} titulo="Dar de alta">
        <Campo etiqueta="Nombre y apellidos" value={nombre} onChangeText={setNombre} />
        <Campo etiqueta="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
        <Selector etiqueta="Rol" opciones={ROLES} valor={rol} onCambio={setRol} />
        {rol === 'MEDICO' ? (
          <>
            <Campo etiqueta="Ficha del profesional (busca por nombre)" value={buscar} onChangeText={(v) => { setBuscar(v); setProfesionalId(null); }} />
            {candidatos.length ? (
              <Selector valor={profesionalId} onCambio={setProfesionalId}
                opciones={candidatos.map((p) => ({ valor: String(p.id), etiqueta: `${p.nombre} · ${p.especialidad}` }))} />
            ) : null}
          </>
        ) : null}
        <Boton titulo="Enviar invitación" icono="mail" onPress={alta}
          deshabilitado={!nombre.trim() || !email.trim() || (rol === 'MEDICO' && !profesionalId)} />
      </Paso>

      <Subtitulo>Equipo</Subtitulo>
      {!lista ? <Cargando /> : lista.map((p) => (
        <Tarjeta key={p.id}>
          <Text style={{ fontFamily: fuente.sansMedia, fontSize: 17, color: p.activo ? color.tinta : color.apagado }}>
            {p.nombre} · {ROLES.find((r) => r.valor === p.rol)?.etiqueta}{p.activo ? '' : ' (desactivado)'}
          </Text>
          <Texto variante="pequeno">{p.email}{p.profesional ? ` · ${p.profesional}` : ''}{p.conClave ? '' : ' · sin contraseña todavía'}</Texto>
          <View style={{ flexDirection: 'row', gap: 16, marginTop: 8 }}>
            {!p.conClave ? (
              <Text style={{ color: color.granate, fontFamily: fuente.sansMedia, textDecorationLine: 'underline' }} accessibilityRole="button"
                onPress={() => api.invitarPersonal(tokenStaff, p.id).then(() => setAviso(`Invitación reenviada a ${p.email}.`), (e: Error) => setError(e.message))}>
                Reenviar invitación
              </Text>
            ) : null}
            <Text style={{ color: p.activo ? color.peligro : color.ok, fontFamily: fuente.sansMedia, textDecorationLine: 'underline' }} accessibilityRole="button"
              onPress={() => api.activarPersonal(tokenStaff, p.id, !p.activo).then(cargar, (e: Error) => setError(e.message))}>
              {p.activo ? 'Desactivar' : 'Activar'}
            </Text>
          </View>
        </Tarjeta>
      ))}
    </Pantalla>
  );
}
