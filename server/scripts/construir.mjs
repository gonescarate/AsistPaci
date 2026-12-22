// Construye el servidor para producción (dist-servidor/index.js) más sus migraciones SQL y los scripts de
// administración (crear-admin.js y copia-seguridad.js), para poder usarlos dentro del contenedor.
// Uso: npm run construir-servidor   (lo usa el Dockerfile). Arranque: node dist-servidor/index.js
import { build } from 'esbuild';
import { cpSync, rmSync } from 'node:fs';

rmSync('dist-servidor', { recursive: true, force: true });
await build({
  entryPoints: {
    index: 'server/index.ts',
    'crear-admin': 'server/scripts/crear-admin.ts',
    'copia-seguridad': 'server/scripts/copia-seguridad.ts',
  },
  outdir: 'dist-servidor',
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'cjs',
  sourcemap: true,
  logLevel: 'info',
});
// Las migraciones se leen del disco al arrancar (carpeta "migraciones" junto al archivo).
cpSync('server/db/migraciones', 'dist-servidor/migraciones', { recursive: true });
console.log('Servidor listo en dist-servidor/');
