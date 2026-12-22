// Estado de la sesión de uso: para quién es la consulta y la conversación en curso.
// Con cuenta se elige un perfil (titular o familiar); sin cuenta solo se guarda la fecha de nacimiento para el chat.
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { ContextoChat, Perfil } from '../api/cliente';
import { edadEnMeses, parsearFechaNacimiento, type ParaQuien } from '../logica/menores';
import { useAuth } from './auth';

interface Sesion {
  // null: todavía no se ha preguntado.
  paraQuien: ParaQuien | null;
  perfil: Perfil | null;
  edadMeses: number | undefined;
  conversacion: { id: number; clave?: string } | null;
  tokenStaff: string | null;
  elegirPerfil: (p: Perfil) => void;
  elegirParaMiSinCuenta: () => void;
  elegirOtraSinCuenta: (fechaNacimiento: string) => void;
  olvidarParaQuien: () => void;
  setConversacion: (c: { id: number; clave?: string } | null) => void;
  setTokenStaff: (t: string | null) => void;
  contextoChat: ContextoChat;
}

const Contexto = createContext<Sesion | null>(null);

export function ProveedorSesion({ children }: { children: ReactNode }) {
  const { cuenta } = useAuth();
  const [paraQuien, setParaQuien] = useState<ParaQuien | null>(null);
  const [perfilId, setPerfilId] = useState<number | null>(null);
  const [fechaOtra, setFechaOtra] = useState<string | null>(null);
  const [conversacion, setConversacion] = useState<{ id: number; clave?: string } | null>(null);
  const [tokenStaff, setTokenStaff] = useState<string | null>(null);

  const valor = useMemo<Sesion>(() => {
    // El perfil elegido solo vale si sigue siendo de la cuenta con la sesión abierta.
    const perfil = cuenta?.perfiles.find((p) => p.id === perfilId) ?? null;
    const fecha = fechaOtra ? parsearFechaNacimiento(fechaOtra) : null;
    const edadMeses = perfil?.edadMeses ?? (fecha ? edadEnMeses(fecha) : undefined);
    const efectivo: ParaQuien | null = perfil ? (perfil.titular ? 'YO' : 'OTRA_PERSONA') : perfilId !== null ? null : paraQuien;
    return {
      paraQuien: efectivo, perfil, edadMeses, conversacion, tokenStaff, setTokenStaff, setConversacion,
      elegirPerfil: (p) => { setPerfilId(p.id); setParaQuien(p.titular ? 'YO' : 'OTRA_PERSONA'); setFechaOtra(null); },
      elegirParaMiSinCuenta: () => { setParaQuien('YO'); setPerfilId(null); setFechaOtra(null); },
      elegirOtraSinCuenta: (f) => { setParaQuien('OTRA_PERSONA'); setPerfilId(null); setFechaOtra(f); },
      olvidarParaQuien: () => { setParaQuien(null); setPerfilId(null); setFechaOtra(null); },
      contextoChat: { paraQuien: efectivo ?? 'YO', edadMeses, relacion: perfil?.relacion ?? undefined },
    };
  }, [cuenta, paraQuien, perfilId, fechaOtra, conversacion, tokenStaff]);

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useSesion(): Sesion {
  const s = useContext(Contexto);
  if (!s) throw new Error('useSesion debe usarse dentro de ProveedorSesion');
  return s;
}
