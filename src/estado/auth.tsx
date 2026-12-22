// Sesión del paciente. El token de acceso vive en memoria; el de renovación, en el almacén seguro del móvil
// (expo-secure-store) o, en la web, en una cookie httpOnly que gestiona el servidor.
import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { api, sesionApi, type Cuenta, type Tokens } from '../api/cliente';

const CLAVE = 'mpc.renovacion';
const ES_WEB = Platform.OS === 'web';

interface Auth {
  cargando: boolean;
  cuenta: Cuenta | null;
  entrar: (email: string, codigo: string, idioma: 'es' | 'en') => Promise<{ cuentaNueva: boolean }>;
  salir: (todos?: boolean) => Promise<void>;
  recargar: () => Promise<Cuenta | null>;
  // Se llama tras entrar para unir a la cuenta lo hecho antes sin sesión (p. ej. la conversación).
  alEntrar: (fn: () => Promise<void>) => void;
}

const Contexto = createContext<Auth | null>(null);

async function guardarRenovacion(t: string | null) {
  if (ES_WEB) return;
  if (t) await SecureStore.setItemAsync(CLAVE, t);
  else await SecureStore.deleteItemAsync(CLAVE);
}

export function ProveedorAuth({ children }: { children: ReactNode }) {
  const [cuenta, setCuenta] = useState<Cuenta | null>(null);
  const [cargando, setCargando] = useState(true);
  const acceso = useRef<string | null>(null);
  const renovando = useRef<Promise<string | null> | null>(null);
  const pendientes = useRef<(() => Promise<void>)[]>([]);

  const aplicar = useCallback(async (t: Tokens) => {
    acceso.current = t.acceso;
    if (t.renovacion) await guardarRenovacion(t.renovacion);
  }, []);

  const renovar = useCallback(async (): Promise<string | null> => {
    // Si varias peticiones caducan a la vez, solo se renueva una vez.
    renovando.current ??= (async () => {
      try {
        const guardada = ES_WEB ? undefined : (await SecureStore.getItemAsync(CLAVE)) ?? undefined;
        if (!ES_WEB && !guardada) return null;
        const t = await api.renovar(guardada);
        await aplicar(t);
        return t.acceso;
      } catch {
        acceso.current = null;
        await guardarRenovacion(null).catch(() => undefined);
        return null;
      } finally {
        renovando.current = null;
      }
    })();
    return renovando.current;
  }, [aplicar]);

  useEffect(() => {
    sesionApi.acceso = () => acceso.current;
    sesionApi.renovar = renovar;
  }, [renovar]);

  const recargar = useCallback(async () => {
    if (!acceso.current) {
      setCuenta(null);
      return null;
    }
    try {
      const c = await api.cuenta();
      setCuenta(c);
      return c;
    } catch {
      setCuenta(null);
      return null;
    }
  }, []);

  // Al abrir la app se intenta recuperar la sesión guardada.
  useEffect(() => {
    (async () => {
      sesionApi.renovar = renovar;
      const token = await renovar();
      if (token) await recargar();
      setCargando(false);
    })();
  }, [renovar, recargar]);

  const entrar = useCallback(async (email: string, codigo: string, idioma: 'es' | 'en') => {
    const t = await api.verificarCodigo(email, codigo, idioma);
    await aplicar(t);
    await recargar();
    const tareas = pendientes.current.splice(0);
    for (const tarea of tareas) await tarea().catch(() => undefined);
    return { cuentaNueva: Boolean(t.cuentaNueva) };
  }, [aplicar, recargar]);

  const salir = useCallback(async (todos = false) => {
    await (todos ? api.salirTodo() : api.salir()).catch(() => undefined);
    acceso.current = null;
    await guardarRenovacion(null).catch(() => undefined);
    setCuenta(null);
  }, []);

  const alEntrar = useCallback((fn: () => Promise<void>) => {
    pendientes.current.push(fn);
  }, []);

  const valor = useMemo<Auth>(() => ({ cargando, cuenta, entrar, salir, recargar, alEntrar }), [cargando, cuenta, entrar, salir, recargar, alEntrar]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useAuth(): Auth {
  const a = useContext(Contexto);
  if (!a) throw new Error('useAuth debe usarse dentro de ProveedorAuth');
  return a;
}

// Perfil titular (o null si aún no ha completado sus datos).
export function useTitular() {
  return useAuth().cuenta?.perfiles.find((p) => p.titular) ?? null;
}
