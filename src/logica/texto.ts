// Utilidades de texto para reconocer frases de los pacientes sin depender de tildes ni mayúsculas.

export function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// true si el texto (ya normalizado o no) contiene alguno de los patrones.
export function contieneAlguno(texto: string, patrones: RegExp[]): boolean {
  const t = normalizar(texto);
  return patrones.some((p) => p.test(t));
}
