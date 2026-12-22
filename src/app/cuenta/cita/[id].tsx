// Cambiar o cancelar una cita (paciente).
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { api, type Hueco } from '../../../api/cliente';
import { SelectorHuecos } from '../../../componentes/SelectorHuecos';
import { Aviso, Boton, Cargando, MensajeError, Pantalla, Paso, Texto } from '../../../componentes/ui';
import { usePreferencias } from '../../../estado/preferencias';
import { fechaLegible } from '../../../logica/zonaHoraria';

export default function CambiarCita() {
  const { t, idioma } = usePreferencias();
  const { id, inicio: actual, profesional } = useLocalSearchParams<{ id: string; inicio?: string; profesional?: string }>();
  const [huecos, setHuecos] = useState<Hueco[] | null>(null);
  const [nuevo, setNuevo] = useState<string | null>(null);
  const [confirmarCancelar, setConfirmarCancelar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.huecosCambioCita(Number(id)).then(setHuecos, (e: Error) => setError(e.message));
  }, [id]);

  return (
    <Pantalla>
      <Texto variante="titulo">{t.citaPaciente.titulo}</Texto>
      {actual ? <Aviso>{profesional ? `${profesional} · ` : ''}{fechaLegible(actual, idioma)}</Aviso> : null}
      <MensajeError error={error} />
      <Paso numero={1} titulo={t.citaPaciente.cambiar}>
        {huecos === null ? <Cargando /> : <SelectorHuecos huecos={huecos} valor={nuevo} onCambio={setNuevo} />}
        <Boton titulo={t.citaPaciente.guardarCambio} icono="swap-horizontal" deshabilitado={!nuevo} onPress={async () => {
          try {
            await api.cambiarMiCita(Number(id), nuevo!);
            router.back();
          } catch (e) {
            setError((e as Error).message);
          }
        }} />
      </Paso>
      <Paso numero={2} titulo={t.citaPaciente.cancelar}>
        <Boton titulo={confirmarCancelar ? t.citaPaciente.cancelarConfirmar : t.citaPaciente.cancelar} variante={confirmarCancelar ? 'peligro' : 'secundario'}
          onPress={async () => {
            if (!confirmarCancelar) return setConfirmarCancelar(true);
            try {
              await api.cancelarMiCita(Number(id));
              router.back();
            } catch (e) {
              setError((e as Error).message);
            }
          }} />
      </Paso>
    </Pantalla>
  );
}
