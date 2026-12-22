// Límite de peticiones en memoria (ventana deslizante). Suficiente para un solo servidor;
// con varios servidores habría que moverlo a la base de datos o a Redis (ver docs/DESPLIEGUE.md).
export class Limitador {
  private readonly marcas = new Map<string, number[]>();

  constructor(private readonly max: number, private readonly ventanaMs: number) {}

  // Devuelve true si la petición se permite y la anota.
  permitir(clave: string, ahora = Date.now()): boolean {
    const desde = ahora - this.ventanaMs;
    const lista = (this.marcas.get(clave) ?? []).filter((t) => t > desde);
    if (lista.length >= this.max) {
      this.marcas.set(clave, lista);
      return false;
    }
    lista.push(ahora);
    this.marcas.set(clave, lista);
    return true;
  }

  reiniciar() {
    this.marcas.clear();
  }
}
