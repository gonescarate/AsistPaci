// Mis datos. La primera vez también se aceptan la privacidad y el tratamiento de datos de salud.
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { api } from '../../api/cliente';
import { FormularioPerfil } from '../../componentes/FormularioPerfil';
import { URL_PRIVACIDAD } from '../../componentes/Revision';
import { RequiereSesion } from '../../componentes/RequiereSesion';
import { Aviso, Casilla, Pantalla, Texto } from '../../componentes/ui';
import { useAuth, useTitular } from '../../estado/auth';
import { usePreferencias } from '../../estado/preferencias';
import { color, espacio, fuente, radio } from '../../tema';

export default function MisDatos() {
  const { t } = usePreferencias();
  const { cuenta, recargar } = useAuth();
  const titular = useTitular();
  const { volver } = useLocalSearchParams<{ volver?: string }>();
  const primeraVez = !titular;
  const [privacidad, setPrivacidad] = useState(Boolean(cuenta?.consentimientos.includes('PRIVACIDAD')));
  const [salud, setSalud] = useState(Boolean(cuenta?.consentimientos.includes('DATOS_SALUD')));
  const [ia, setIa] = useState(Boolean(cuenta?.consentimientos.includes('MEJORA_IA')));
  const [guardado, setGuardado] = useState(false);

  if (!cuenta) return <Pantalla><RequiereSesion /></Pantalla>;

  return (
    <Pantalla>
      <Texto variante="titulo">{t.perfil.titulo}</Texto>
      <Texto variante="suave" estilo={{ marginBottom: espacio.m }}>{t.perfil.intro}</Texto>
      {guardado ? <Aviso tipo="ok">{t.perfil.guardado}</Aviso> : null}
      <FormularioPerfil
        inicial={titular}
        familiar={false}
        textoBoton={t.perfil.guardar}
        extra={primeraVez ? (
          <View style={{ backgroundColor: color.granateSuave, borderRadius: radio, padding: espacio.m, marginBottom: espacio.s }}>
            <Casilla marcada={privacidad} onCambio={setPrivacidad} texto={t.perfil.aceptoPrivacidad} />
            <Text style={{ fontFamily: fuente.sansMedia, fontSize: 16, color: color.granate, textDecorationLine: 'underline', marginLeft: 44, marginBottom: 8 }}
              onPress={() => Linking.openURL(URL_PRIVACIDAD)}>{t.revision.politica} ↗</Text>
            <Casilla marcada={salud} onCambio={setSalud} texto={t.perfil.aceptoSalud} />
            <Casilla marcada={ia} onCambio={setIa} texto={t.perfil.aceptoIA} />
          </View>
        ) : null}
        onGuardar={async (p) => {
          if (primeraVez && (!privacidad || !salud)) throw new Error(t.perfil.errConsent);
          if (primeraVez) {
            await api.consentimiento('PRIVACIDAD', true);
            await api.consentimiento('DATOS_SALUD', true);
            if (ia) await api.consentimiento('MEJORA_IA', true);
          }
          await api.guardarPerfil(p);
          await recargar();
          if (volver) router.replace(volver as Href);
          else if (primeraVez) router.replace('/(tabs)/cuenta');
          else setGuardado(true);
        }}
      />
    </Pantalla>
  );
}
