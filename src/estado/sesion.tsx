// Estado de la sesión: para quién es la consulta (§4) y quién la lleva. Vive solo en memoria.
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { ContextoChat, DatosPaciente, DatosResponsable } from '../api/cliente';
import { edadEnMeses, parsearFechaNacimiento, type ParaQuien } from '../logica/menores';

interface Sesion {
  // null: todavía no se ha preguntado.
  paraQuien: ParaQuien | null;
  paciente: DatosPaciente | null;
  responsable: DatosResponsable | null;
  edadMeses: number | undefined;
  tokenStaff: string | null;
  elegirParaMi: () => void;
  elegirOtraPersona: (paciente: DatosPaciente, responsable: DatosResponsable) => void;
  olvidarParaQuien: () => void;
  setTokenStaff: (t: string | null) => void;
  contextoChat: ContextoChat;
}

const Contexto = createContext<Sesion | null>(null);

export function ProveedorSesion({ children }: { children: ReactNode }) {
  const [paraQuien, setParaQuien] = useState<ParaQuien | null>(null);
  const [paciente, setPaciente] = useState<DatosPaciente | null>(null);
  const [responsable, setResponsable] = useState<DatosResponsable | null>(null);
  const [tokenStaff, setTokenStaff] = useState<string | null>(null);

  const valor = useMemo<Sesion>(() => {
    const nacimiento = paciente?.fechaNacimiento ? parsearFechaNacimiento(paciente.fechaNacimiento) : null;
    const edadMeses = nacimiento ? edadEnMeses(nacimiento) : undefined;
    return {
      paraQuien, paciente, responsable, edadMeses, tokenStaff, setTokenStaff,
      elegirParaMi: () => { setParaQuien('YO'); setPaciente(null); setResponsable(null); },
      elegirOtraPersona: (p, r) => { setParaQuien('OTRA_PERSONA'); setPaciente(p); setResponsable(r); },
      olvidarParaQuien: () => { setParaQuien(null); setPaciente(null); setResponsable(null); },
      contextoChat: { paraQuien: paraQuien ?? 'YO', edadMeses, relacion: responsable?.relacion },
    };
  }, [paraQuien, paciente, responsable, tokenStaff]);

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useSesion(): Sesion {
  const s = useContext(Contexto);
  if (!s) throw new Error('useSesion debe usarse dentro de ProveedorSesion');
  return s;
}
