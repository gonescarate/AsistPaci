// Importa fichas de Nexus Health a la tabla health_content (MEMORIAL.md §9).
// Uso: npm run importar-contenido -- ruta/al/archivo.json
// El archivo se rellena a mano (ver server/scripts/health-content.ejemplo.json). Este script NO descarga nada de la web:
// copiar el contenido del hospital requiere su autorización.
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { abrirBD, migrar, type BD } from '../db/conexion';

export const FichaSchema = z.object({
  titulo: z.string().trim().min(2),
  tipo: z.enum(['TERMINO', 'ENFERMEDAD', 'TRATAMIENTO', 'PRUEBA', 'ARTICULO']),
  url: z.string().url().refine((u) => new URL(u).hostname.endsWith('memorialpubliocordon.com'), 'la URL debe ser de memorialpubliocordon.com'),
  especialidad: z.string().nullable().optional(),
  resumen: z.string().default(''),
  palabrasClave: z.array(z.string()).default([]),
  idioma: z.enum(['es', 'en']).default('es'),
});

export function importarFichas(db: BD, datos: unknown): { importadas: number; errores: string[] } {
  const lista = z.array(z.unknown()).parse(datos);
  const errores: string[] = [];
  const idEsp = db.prepare('SELECT id FROM especialidad WHERE nombre = ?');
  const insertar = db.prepare(
    `INSERT INTO health_content (titulo, tipo, url, especialidad_id, resumen, palabras_clave, idioma) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(url) DO UPDATE SET titulo = excluded.titulo, tipo = excluded.tipo, especialidad_id = excluded.especialidad_id,
       resumen = excluded.resumen, palabras_clave = excluded.palabras_clave, idioma = excluded.idioma`,
  );
  let importadas = 0;
  lista.forEach((bruta, i) => {
    const r = FichaSchema.safeParse(bruta);
    if (!r.success) return errores.push(`Ficha ${i + 1}: ${r.error.issues.map((x) => x.message).join('; ')}`);
    const f = r.data;
    const esp = f.especialidad ? (idEsp.get(f.especialidad) as { id: number } | undefined) : undefined;
    if (f.especialidad && !esp) return errores.push(`Ficha ${i + 1}: especialidad desconocida "${f.especialidad}"`);
    insertar.run(f.titulo, f.tipo, f.url, esp?.id ?? null, f.resumen, JSON.stringify(f.palabrasClave), f.idioma);
    importadas++;
  });
  return { importadas, errores };
}

if (require.main === module) {
  const ruta = process.argv[2];
  if (!ruta) {
    console.error('Indica el archivo: npm run importar-contenido -- ruta/al/archivo.json');
    process.exit(1);
  }
  const db = abrirBD(process.env.RUTA_BD ?? 'server/datos/mpc.db');
  migrar(db);
  const { importadas, errores } = importarFichas(db, JSON.parse(readFileSync(ruta, 'utf8')));
  console.log(`Fichas importadas: ${importadas}`);
  for (const e of errores) console.log(`  ✖ ${e}`);
  process.exitCode = errores.length ? 1 : 0;
}
