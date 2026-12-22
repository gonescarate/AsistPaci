// Sesión de la app del médico: quién es y su ficha de profesional. El token vive solo en memoria (como el resto del personal).
import { createContext, useContext, type ReactNode } from 'react';

export interface Medico {
  token: string;
  nombre: string;
  profesionalId: number;
  // Si el servidor responde 401 (30 minutos sin actividad), se vuelve a la entrada.
  alFallar: (e: unknown) => string;
  salir: () => void;
}

const Contexto = createContext<Medico | null>(null);

export function ProveedorMedico({ valor, children }: { valor: Medico; children: ReactNode }) {
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useMedico(): Medico {
  const m = useContext(Contexto);
  if (!m) throw new Error('useMedico fuera de la app del médico');
  return m;
}
