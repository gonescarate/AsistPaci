// Dos apps a partir del mismo código (BLOQUE 4):
// - "MPC Hospital" para pacientes (por defecto).
// - "MPC Médicos" para los médicos: APP_VARIANT=medico (perfiles "medico-*" de eas.json). Abre directamente en /medico.
// Los identificadores de tienda son provisionales: los confirma el hospital antes de publicar (ver PROGRESO.md).
import type { ConfigContext, ExpoConfig } from 'expo/config';

const MEDICO = process.env.APP_VARIANT === 'medico';
const ID = MEDICO ? 'es.memorialpubliocordon.medicos' : 'es.memorialpubliocordon.pacientes';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: MEDICO ? 'MPC Médicos' : 'MPC Hospital',
  slug: config.slug ?? 'mpc-hospital',
  scheme: MEDICO ? 'mpcmedicos' : 'mpchospital',
  ios: { ...config.ios, bundleIdentifier: ID },
  android: { ...config.android, package: ID },
  extra: { ...config.extra, variante: MEDICO ? 'medico' : 'paciente' },
});
