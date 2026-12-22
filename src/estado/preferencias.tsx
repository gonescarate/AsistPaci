// Preferencias guardadas en el propio dispositivo: idioma, datos de contacto (si el paciente quiere)
// y los códigos de lo que ha pedido, para "Mis citas". Nada de esto sale del dispositivo salvo los códigos.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { TEXTOS, type Idioma, type Textos } from '../i18n/textos';

export interface ContactoGuardado { nombre: string; telefono: string; email: string }
export interface PedidoGuardado { codigo: string; tipo: string; titulo: string; creadoEn: string }

interface Preferencias {
  idioma: Idioma;
  t: Textos;
  cambiarIdioma: (i: Idioma) => void;
  contacto: ContactoGuardado | null;
  guardarContacto: (c: ContactoGuardado | null) => void;
  pedidos: PedidoGuardado[];
  anadirPedido: (p: PedidoGuardado) => void;
  borrarTodo: () => Promise<void>;
}

const CLAVES = { idioma: 'mpc.idioma', contacto: 'mpc.contacto', pedidos: 'mpc.pedidos' };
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

  useEffect(() => {
    leer<Idioma>(CLAVES.idioma).then((i) => i && setIdioma(i));
    leer<ContactoGuardado>(CLAVES.contacto).then(setContacto);
    leer<PedidoGuardado[]>(CLAVES.pedidos).then((p) => p && setPedidos(p));
  }, []);

  const cambiarIdioma = useCallback((i: Idioma) => {
    setIdioma(i);
    escribir(CLAVES.idioma, i);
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
    () => ({ idioma, t: TEXTOS[idioma], cambiarIdioma, contacto, guardarContacto, pedidos, anadirPedido, borrarTodo }),
    [idioma, cambiarIdioma, contacto, guardarContacto, pedidos, anadirPedido, borrarTodo],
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
