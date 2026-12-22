// Formulario de perfil: lo usan "Mis datos" (titular) y "Familiar" (con relación). DNI y teléfono se cifran en el servidor.
import { useState } from 'react';
import { View } from 'react-native';
import type { Perfil, PerfilEntrada } from '../api/cliente';
import { usePreferencias } from '../estado/preferencias';
import { edadEnMeses, esMenor, parsearFechaNacimiento, type RelacionResponsable } from '../logica/menores';
import type { TipoPago } from '../logica/seguros';
import { FormularioPago } from './FormularioPago';
import { Boton, Campo, MensajeError, Paso, Selector } from './ui';

function aFechaEs(iso: string | null): string {
  if (!iso) return '';
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

export function FormularioPerfil({ inicial, familiar, onGuardar, textoBoton, extra }: {
  inicial: Perfil | null;
  familiar: boolean;
  onGuardar: (p: PerfilEntrada) => Promise<void>;
  textoBoton: string;
  extra?: React.ReactNode;
}) {
  const { t, idioma } = usePreferencias();
  const [d, setD] = useState({
    nombre: inicial?.nombre ?? '', apellidos: inicial?.apellidos ?? '', fecha: aFechaEs(inicial?.fechaNacimiento ?? null),
    sexo: inicial?.sexo ?? null, telefono: inicial?.telefono ?? '', documentoTipo: inicial?.documentoTipo ?? null,
    documento: inicial?.documento ?? '', historia: inicial?.numeroHistoria ?? '', alergias: inicial?.alergias ?? '',
    medicacion: inicial?.medicacion ?? '', tipoPago: (inicial?.tipoPago ?? 'PRIVADO') as TipoPago, aseguradora: inicial?.aseguradora ?? '',
    relacion: (inicial?.relacion ?? null) as RelacionResponsable | null,
  });
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cambia = <K extends keyof typeof d>(k: K) => (v: (typeof d)[K]) => setD({ ...d, [k]: v });
  const nacimiento = parsearFechaNacimiento(d.fecha);
  const menor = nacimiento ? esMenor(edadEnMeses(nacimiento)) : false;

  async function guardar() {
    setError(null);
    if (d.nombre.trim().length < 2) return setError(t.paraQuien.errNombre);
    if (!nacimiento) return setError(t.paraQuien.errFecha);
    if (familiar && !d.relacion) return setError(t.paraQuien.errRelacion);
    if (familiar && menor && d.relacion === 'FAMILIAR_A_CARGO') return setError(t.paraQuien.errMenor);
    if (!familiar && !/^\+?[0-9 ]{9,15}$/.test(d.telefono.trim())) return setError(t.comun.datosInvalidos);
    setGuardando(true);
    try {
      await onGuardar({
        nombre: d.nombre.trim(), apellidos: d.apellidos.trim() || undefined, fechaNacimiento: d.fecha.trim(), sexo: d.sexo ?? undefined,
        telefono: d.telefono.trim() || undefined, idioma, documentoTipo: d.documento.trim() ? d.documentoTipo ?? undefined : undefined,
        documento: d.documento.trim() || undefined, numeroHistoria: d.historia.trim() || undefined, alergias: d.alergias.trim() || undefined,
        medicacion: d.medicacion.trim() || undefined, tipoPago: d.tipoPago, aseguradora: d.aseguradora.trim() || undefined,
        relacion: familiar ? d.relacion ?? undefined : undefined,
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <View>
      <Paso numero={1} titulo={familiar ? t.paraQuien.quien : t.perfil.identidad}>
        <Campo etiqueta={t.perfil.nombre} value={d.nombre} onChangeText={cambia('nombre')} autoComplete={familiar ? 'off' : 'given-name'} />
        <Campo etiqueta={t.perfil.apellidos} value={d.apellidos} onChangeText={cambia('apellidos')} autoComplete={familiar ? 'off' : 'family-name'} />
        <Campo etiqueta={t.perfil.fecha} value={d.fecha} onChangeText={cambia('fecha')} placeholder="DD/MM/AAAA" keyboardType="numbers-and-punctuation"
          ayuda={menor ? t.paraQuien.menor : undefined} />
        <Selector etiqueta={t.perfil.sexo} valor={d.sexo} onCambio={cambia('sexo')} opciones={[
          { valor: 'MUJER', etiqueta: t.perfil.mujer }, { valor: 'HOMBRE', etiqueta: t.perfil.hombre },
          { valor: 'OTRO', etiqueta: t.perfil.otro }, { valor: 'NO_INDICA', etiqueta: t.perfil.noIndica },
        ]} />
        {familiar ? (
          <Selector etiqueta={t.familiares.relacion} valor={d.relacion} onCambio={cambia('relacion')} opciones={[
            { valor: 'PADRE_MADRE', etiqueta: t.paraQuien.padre }, { valor: 'TUTOR', etiqueta: t.paraQuien.tutor },
            { valor: 'FAMILIAR_A_CARGO', etiqueta: t.paraQuien.familiar },
          ]} />
        ) : null}
        <Selector etiqueta={t.perfil.documento} valor={d.documentoTipo} onCambio={cambia('documentoTipo')} opciones={[
          { valor: 'DNI', etiqueta: 'DNI' }, { valor: 'NIE', etiqueta: 'NIE' }, { valor: 'PASAPORTE', etiqueta: idioma === 'en' ? 'Passport' : 'Pasaporte' },
        ]} />
        {d.documentoTipo ? <Campo etiqueta={t.perfil.numero} value={d.documento} onChangeText={cambia('documento')} autoCapitalize="characters" /> : null}
      </Paso>

      {!familiar ? (
        <Paso numero={2} titulo={t.perfil.contacto}>
          <Campo etiqueta={t.perfil.telefono} value={d.telefono} onChangeText={cambia('telefono')} keyboardType="phone-pad" autoComplete="tel" placeholder="600 000 000" />
        </Paso>
      ) : null}

      <Paso numero={familiar ? 2 : 3} titulo={t.perfil.salud}>
        <Campo etiqueta={t.perfil.alergias} value={d.alergias} onChangeText={cambia('alergias')} multiline />
        <Campo etiqueta={t.perfil.medicacion} value={d.medicacion} onChangeText={cambia('medicacion')} multiline />
        <Campo etiqueta={t.perfil.historia} value={d.historia} onChangeText={cambia('historia')} />
      </Paso>

      <Paso numero={familiar ? 3 : 4} titulo={t.perfil.pago}>
        <FormularioPago tipo={d.tipoPago} aseguradora={d.aseguradora} onTipo={cambia('tipoPago')} onAseguradora={cambia('aseguradora')} />
      </Paso>

      {extra}
      <MensajeError error={error} />
      <Boton titulo={textoBoton} icono="checkmark" onPress={guardar} cargando={guardando} />
    </View>
  );
}
