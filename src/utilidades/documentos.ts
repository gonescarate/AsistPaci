// Elegir informes (PDF o imagen) y convertirlos a base64 para enviarlos al servidor.
import * as DocumentPicker from 'expo-document-picker';
import type { Documento } from '../api/cliente';

const TIPOS = ['application/pdf', 'image/jpeg', 'image/png'];
const MAX_BYTES = 10 * 1024 * 1024;

async function aBase64(uri: string): Promise<string> {
  const blob = await (await fetch(uri)).blob();
  return new Promise((ok, mal) => {
    const lector = new FileReader();
    lector.onload = () => ok(String(lector.result).split(',')[1] ?? '');
    lector.onerror = () => mal(new Error('No se pudo leer el archivo'));
    lector.readAsDataURL(blob);
  });
}

export async function elegirDocumentos(): Promise<Documento[]> {
  const r = await DocumentPicker.getDocumentAsync({ type: TIPOS, multiple: true, copyToCacheDirectory: true });
  if (r.canceled) return [];
  const docs: Documento[] = [];
  for (const a of r.assets) {
    if (a.size !== undefined && a.size > MAX_BYTES) throw new Error(`${a.name} supera los 10 MB`);
    const mime = a.mimeType ?? (a.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
    docs.push({ nombre: a.name, mime, base64: a.base64 ?? (await aBase64(a.uri)) });
  }
  return docs;
}
