// Dictado por voz en el chat (BLOQUE 6), solo si el navegador lo permite (Web Speech API).
// En el móvil no hace falta: el teclado del teléfono ya trae su propio micrófono de dictado.
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet } from 'react-native';
import { usePreferencias } from '../estado/preferencias';
import { color } from '../tema';
import { Icono } from './ui';

interface Reconocimiento {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null; onerror: (() => void) | null;
  start: () => void; stop: () => void;
}
type ConstructorReconocimiento = new () => Reconocimiento;

function constructor(): ConstructorReconocimiento | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: ConstructorReconocimiento; webkitSpeechRecognition?: ConstructorReconocimiento };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function BotonDictar({ alTexto }: { alTexto: (texto: string) => void }) {
  const { t, idioma } = usePreferencias();
  const [escuchando, setEscuchando] = useState(false);
  const rec = useRef<Reconocimiento | null>(null);
  const Clase = constructor();
  useEffect(() => () => rec.current?.stop(), []);
  if (!Clase) return null;

  function alternar() {
    if (escuchando) {
      rec.current?.stop();
      return;
    }
    const r = new Clase!();
    r.lang = idioma === 'en' ? 'en-GB' : 'es-ES';
    r.interimResults = false;
    r.continuous = false;
    r.onresult = (e) => {
      const texto = Array.from(e.results).map((x) => x[0].transcript).join(' ').trim();
      if (texto) alTexto(texto);
    };
    r.onend = () => setEscuchando(false);
    r.onerror = () => setEscuchando(false);
    rec.current = r;
    setEscuchando(true);
    r.start();
  }

  return (
    <Pressable onPress={alternar} accessibilityRole="button" accessibilityLabel={escuchando ? t.accesibilidad.parar : t.accesibilidad.dictar}
      accessibilityState={{ selected: escuchando }} style={[estilos.boton, escuchando && { backgroundColor: color.peligro }]}>
      <Icono nombre={escuchando ? 'mic' : 'mic-outline'} colorIcono={escuchando ? color.blanco : color.granate} tam={24} />
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  boton: { borderRadius: 25, width: 50, height: 50, alignItems: 'center', justifyContent: 'center', backgroundColor: color.granateSuave },
});
