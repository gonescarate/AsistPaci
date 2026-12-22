// Preferencias guardadas en el propio dispositivo: idioma, datos de contacto (si el paciente quiere)
// y los códigos de lo que ha pedido, para "Mis citas". Nada de esto sale del dispositivo salvo los códigos.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { TEXTOS, type Idioma, type Textos } from '../i18n/textos';
import { ESCALA_LETRA, type TamanoLetra } from '../logica/accesibilidad';

export interface ContactoGuardado { nombre: string; telefono: string; email: string }
export interface PedidoGuardado { codigo: string; tipo: string; titulo: string; creadoEn: string }

export type { TamanoLetra } from '../logica/accesibilidad';

interface Preferencias {
  idioma: Idioma;
  t: Textos;
  cambiarIdioma: (i: Idioma) => void;
  contacto: ContactoGuardado | null;
  guardarContacto: (c: ContactoGuardado | null) => void;
  pedidos: PedidoGuardado[];
  anadirPedido: (p: PedidoGuardado) => void;
  borrarTodo: () => Promise<void>;
  tamanoLetra: TamanoLetra;
  cambiarTamano: (t: TamanoLetra) => void;
}

const CLAVES = { idioma: 'mpc.idioma', contacto: 'mpc.contacto', pedidos: 'mpc.pedidos', letra: 'mpc.letra' };
const Contexto = createContext<Preferencias | null>(null);

async function leer<T>(clave: string): Promise<T | null> {
  try {
    const v = await AsyncStorage.getItem(clave);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}

function escribir(clave: string, valor: unknown) {
  AsyncStorage.setItem(clave, JSON.stringify(valor)).catch(() => undefined);
}

export function ProveedorPreferencias({ children }: { children: ReactNode }) {
  const [idioma, setIdioma] = useState<Idioma>('es');
  const [contacto, setContacto] = useState<ContactoGuardado | null>(null);
  const [pedidos, setPedidos] = useState<PedidoGuardado[]>([]);
  const [tamanoLetra, setTamanoLetra] = useState<TamanoLetra>('normal');

  useEffect(() => {
    leer<Idioma>(CLAVES.idioma).then((i) => i && setIdioma(i));
    leer<ContactoGuardado>(CLAVES.contacto).then(setContacto);
    leer<PedidoGuardado[]>(CLAVES.pedidos).then((p) => p && setPedidos(p));
    leer<TamanoLetra>(CLAVES.letra).then((t) => t && t in ESCALA_LETRA && setTamanoLetra(t));
  }, []);

  const cambiarIdioma = useCallback((i: Idioma) => {
    setIdioma(i);
    escribir(CLAVES.idioma, i);
  }, []);

  const cambiarTamano = useCallback((t: TamanoLetra) => {
    setTamanoLetra(t);
    escribir(CLAVES.letra, t);
  }, []);

  const guardarContacto = useCallback((c: ContactoGuardado | null) => {
    setContacto(c);
    if (c) escribir(CLAVES.contacto, c);
    else AsyncStorage.removeItem(CLAVES.contacto).catch(() => undefined);
  }, []);

  const anadirPedido = useCallback((p: PedidoGuardado) => {
    setPedidos((antes) => {
      const nuevos = [p, ...antes].slice(0, 50);
      escribir(CLAVES.pedidos, nuevos);
      return nuevos;
    });
  }, []);

  const borrarTodo = useCallback(async () => {
    setContacto(null);
    setPedidos([]);
    await AsyncStorage.multiRemove([CLAVES.contacto, CLAVES.pedidos]).catch(() => undefined);
  }, []);

  const valor = useMemo<Preferencias>(
    () => ({ idioma, t: TEXTOS[idioma], cambiarIdioma, contacto, guardarContacto, pedidos, anadirPedido, borrarTodo, tamanoLetra, cambiarTamano }),
    [idioma, cambiarIdioma, contacto, guardarContacto, pedidos, anadirPedido, borrarTodo, tamanoLetra, cambiarTamano],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function usePreferencias(): Preferencias {
  const p = useContext(Contexto);
  if (!p) throw new Error('usePreferencias debe usarse dentro de ProveedorPreferencias');
  return p;
}

// Atajo para los textos en el idioma elegido.
export function useT(): Textos {
  return usePreferencias().t;
}

// Multiplicador del tamaño de letra elegido (1 si se usa fuera del proveedor).
export function useEscala(): number {
  const p = useContext(Contexto);
  return p ? ESCALA_LETRA[p.tamanoLetra] : 1;
}
