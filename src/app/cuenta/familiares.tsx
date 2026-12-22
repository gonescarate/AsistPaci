// Mis familiares a cargo (como "Mi círculo" de MyCare).
import { router } from 'expo-router';
import { Boton, FilaNavegable, Pantalla, Texto } from '../../componentes/ui';
import { RequiereSesion } from '../../componentes/RequiereSesion';
import { useAuth } from '../../estado/auth';
import { usePreferencias } from '../../estado/preferencias';
import { espacio } from '../../tema';

export default function Familiares() {
  const { t } = usePreferencias();
  const { cuenta } = useAuth();
  if (!cuenta) return <Pantalla><RequiereSesion /></Pantalla>;
  const familiares = cuenta.perfiles.filter((p) => !p.titular);
  const relacion = { PADRE_MADRE: t.paraQuien.padre, TUTOR: t.paraQuien.tutor, FAMILIAR_A_CARGO: t.paraQuien.familiar };
  return (
    <Pantalla>
      <Texto variante="titulo">{t.familiares.titulo}</Texto>
      <Texto variante="suave" estilo={{ marginBottom: espacio.m }}>{t.familiares.intro}</Texto>
      {familiares.length === 0 ? <Texto variante="cuerpo" estilo={{ marginBottom: espacio.m }}>{t.familiares.vacio}</Texto> : null}
      {familiares.map((f) => (
        <FilaNavegable key={f.id} icono="person-outline" titulo={`${f.nombre} ${f.apellidos ?? ''}`.trim()}
          detalle={[f.relacion ? relacion[f.relacion] : null, f.edadMeses !== null ? (f.edadMeses < 24 ? `${f.edadMeses} m` : `${Math.floor(f.edadMeses / 12)}`) : null].filter(Boolean).join(' · ')}
          href={{ pathname: '/cuenta/familiar/[id]', params: { id: String(f.id) } }} />
      ))}
      <Boton titulo={t.familiares.anadir} icono="person-add" onPress={() => router.push({ pathname: '/cuenta/familiar/[id]', params: { id: 'nuevo' } })} />
    </Pantalla>
  );
}
