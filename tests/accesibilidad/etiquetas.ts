// Lee las etiquetas JSX de apertura de un componente (p. ej. <Pressable ...>) respetando llaves y comillas.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

export function archivosTsx(carpeta: string): string[] {
  return readdirSync(carpeta, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? archivosTsx(join(carpeta, e.name)) : e.name.endsWith('.tsx') ? [join(carpeta, e.name)] : []);
}

export interface Etiqueta { archivo: string; linea: number; atributos: string; hijos: string }

export function etiquetas(raiz: string, componente: string): Etiqueta[] {
  const res: Etiqueta[] = [];
  for (const archivo of archivosTsx(raiz)) {
    const s = readFileSync(archivo, 'utf8');
    const re = new RegExp(`<${componente}\\b`, 'g');
    let m: RegExpExecArray | null;
    while ((m = re.exec(s))) {
      let i = m.index + m[0].length;
      let llaves = 0;
      let comilla: string | null = null;
      for (; i < s.length; i++) {
        const c = s[i];
        if (comilla) { if (c === comilla && s[i - 1] !== '\\') comilla = null; continue; }
        if (c === '"' || c === "'" || c === '`') comilla = c;
        else if (c === '{') llaves++;
        else if (c === '}') llaves--;
        else if (c === '>' && llaves === 0) break;
      }
      const atributos = s.slice(m.index + m[0].length, i);
      const autoCerrada = atributos.trimEnd().endsWith('/');
      const fin = autoCerrada ? i : s.indexOf(`</${componente}>`, i);
      res.push({
        archivo: relative(raiz, archivo), linea: s.slice(0, m.index).split('\n').length, atributos,
        hijos: autoCerrada || fin < 0 ? '' : s.slice(i + 1, fin),
      });
    }
  }
  return res;
}
