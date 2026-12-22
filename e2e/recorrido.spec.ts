// Pruebas de extremo a extremo (BLOQUE 10), en orden y compartiendo datos:
// 1) el paciente se registra, habla con el asistente y pide cita; 2) el gestor confirma eligiendo un hueco;
// 3) el paciente ve la cita y recibe el email; 4) el médico la ve en "Hoy", abre la ficha y aprueba una hipótesis,
// que el paciente ve; 5) otro médico no puede abrir esa ficha (403); 6) "Hablar con una persona" a mitad del chat.
import { expect, test, type Page } from '@playwright/test';

const API = 'http://localhost:8790';
const CLAVE = 'DemoMemorial2027';
const MEDICO = 'Dr. Carlos Alberto Encinas Ullán';
const n = Date.now() % 100000;
const PACIENTE = { email: `paciente${n}@ejemplo.test`, nombre: `Lucía${n}` };
let urlFicha = '';

async function emails(para: string): Promise<{ asunto: string; texto: string }[]> {
  return (await fetch(`${API}/dev/emails?para=${encodeURIComponent(para)}`)).json();
}
async function codigo(para: string): Promise<string> {
  await expect.poll(async () => (await emails(para)).some((e) => /\b\d{6}\b/.test(e.texto))).toBe(true);
  return /\b(\d{6})\b/.exec((await emails(para)).find((e) => /\b\d{6}\b/.test(e.texto))!.texto)![1];
}
const visible = (p: Page, texto: string | RegExp) => p.getByText(texto, { exact: typeof texto === 'string' }).locator('visible=true').first();

async function entrarPersonal(p: Page, zona: '/staff' | '/medico', email: string) {
  await p.goto(zona);
  await p.locator('input:visible').nth(0).fill(email);
  await p.locator('input:visible').nth(1).fill(CLAVE);
  const antes = (await emails(email)).length;
  await visible(p, 'Continuar').click();
  await visible(p, 'Código de verificación').waitFor();
  await expect.poll(async () => (await emails(email)).length).toBeGreaterThan(antes);
  await p.locator('input:visible').first().fill(await codigo(email));
  await visible(p, 'Entrar').click();
}

test.describe.configure({ mode: 'serial' });

test('1 · el paciente se registra, habla con el asistente y pide cita', async ({ page }) => {
  await page.goto('/chat');
  await visible(page, 'Para mí').click();
  const caja = page.getByPlaceholder('Escribe aquí tu mensaje…').locator('visible=true');
  await caja.fill('Me duele la rodilla desde hace dos semanas al bajar escaleras');
  await caja.press('Enter');
  // Preguntas de la plantilla de Traumatología y, al contestarlas, la recomendación.
  await visible(page, /Para que tu médico llegue preparado/).waitFor();
  await caja.fill('Me la torcí jugando al pádel. Es la derecha. Puedo andar pero cojeo. Está un poco hinchada. Nunca me había pasado.');
  await caja.press('Enter');
  await visible(page, 'Te recomendamos').waitFor();
  await visible(page, MEDICO).click();

  // Registro con el código del email.
  await visible(page, 'Entrar con mi email').click();
  await page.locator('input:visible').first().fill(PACIENTE.email);
  await visible(page, 'Enviarme el código').click();
  await visible(page, 'Escribe el código').waitFor();
  await page.locator('input:visible').first().fill(await codigo(PACIENTE.email));
  await visible(page, 'Entrar').click();
  await visible(page, 'Mis datos').waitFor();
  const campos = page.locator('input:visible');
  await campos.nth(0).fill(PACIENTE.nombre);
  await campos.nth(1).fill('Ficticia Prueba');
  await campos.nth(2).fill('10/05/1980');
  await page.getByPlaceholder('600 000 000').locator('visible=true').fill('600123456');
  await visible(page, 'Acepto la política de privacidad del hospital.').click();
  await visible(page, 'Acepto que el hospital trate mis datos de salud para gestionar mis consultas y citas.').click();
  await visible(page, 'Guardar').click();

  await visible(page, `Para mí (${PACIENTE.nombre})`).click();
  await visible(page, 'Revisar y enviar  →').click();
  await visible(page, 'He leído y acepto que el Hospital Memorial Publio Cordón trate mis datos de salud para gestionar esta solicitud.').click();
  await visible(page, 'Enviar solicitud').click();
  await visible(page, 'Solicitud enviada').waitFor();
});

test('2 · el gestor confirma la cita eligiendo un hueco', async ({ page }) => {
  await entrarPersonal(page, '/staff', 'gestor@e2e.hospital.test');
  await visible(page, 'Bandeja de solicitudes').waitFor();
  const boton = (texto: string) => page.getByText(PACIENTE.nombre, { exact: true }).locator('visible=true')
    .locator(`xpath=ancestor::div[.//div[text()="${texto}"]][1]`).getByText(texto, { exact: true });
  await boton('Marcar como contactado').click();
  await boton('Confirmar cita (elegir hueco)').click();
  await visible(page, `Paciente: ${PACIENTE.nombre}`).waitFor();
  await page.getByText(/^\d\d:\d\d$/).locator('visible=true').first().click();
  await visible(page, /Se confirmará para el/).waitFor();
  await page.getByRole('button', { name: 'Confirmar cita' }).locator('visible=true').last().click();
  await expect(page.getByText(PACIENTE.nombre, { exact: true }).locator('visible=true')).toHaveCount(0);
});

test('3 · el paciente ve la cita y ha recibido el email', async ({ page }) => {
  await page.goto('/entrar');
  await page.locator('input:visible').first().fill(PACIENTE.email);
  const antes = (await emails(PACIENTE.email)).length;
  await visible(page, 'Enviarme el código').click();
  await expect.poll(async () => (await emails(PACIENTE.email)).length).toBeGreaterThan(antes);
  const correo = (await emails(PACIENTE.email)).find((e) => /\b\d{6}\b/.test(e.texto) && e.asunto.toLowerCase().includes('código'))!;
  await page.locator('input:visible').first().fill(/\b(\d{6})\b/.exec(correo.texto)![1]);
  await visible(page, 'Entrar').click();
  await page.waitForURL(/\/cuenta|\/$/);
  await page.goto('/cuenta/pedidos');
  await visible(page, MEDICO).waitFor();
  await visible(page, 'Cambiar o cancelar').waitFor();
  expect((await emails(PACIENTE.email)).some((e) => e.asunto === 'Tu cita está confirmada')).toBe(true);
});

test('4 · el médico ve la cita en "Hoy", abre la ficha y aprueba una hipótesis que el paciente ve', async ({ page, browser }) => {
  await entrarPersonal(page, '/medico', 'medico@e2e.hospital.test');
  await visible(page, /^Hola, /).waitFor();
  await visible(page, `${PACIENTE.nombre} Ficticia Prueba`).click();
  await visible(page, 'Hipótesis a valorar').waitFor();
  urlFicha = page.url();
  await visible(page, 'Aprobar').click();
  await visible(page, 'Enviar al paciente').click();
  await visible(page, /^Enviada: /).waitFor();

  // El paciente lo ve en "Información de mi médico".
  const paciente = await browser.newPage();
  await paciente.goto('/entrar');
  await paciente.locator('input:visible').first().fill(PACIENTE.email);
  const antes = (await emails(PACIENTE.email)).length;
  await visible(paciente, 'Enviarme el código').click();
  await expect.poll(async () => (await emails(PACIENTE.email)).length).toBeGreaterThan(antes);
  const correo = (await emails(PACIENTE.email)).filter((e) => e.asunto.toLowerCase().includes('código')).at(0)!;
  await paciente.locator('input:visible').first().fill(/\b(\d{6})\b/.exec(correo.texto)![1]);
  await visible(paciente, 'Entrar').click();
  await paciente.waitForURL(/\/cuenta|\/$/);
  await paciente.goto('/cuenta/informacion');
  await visible(paciente, 'Valorar lesión meniscal o ligamentosa').waitFor();
  expect((await emails(PACIENTE.email)).some((e) => e.asunto === 'Tu médico ha publicado información en la app')).toBe(true);
});

test('5 · otro médico intenta abrir ese paciente y recibe 403', async ({ page }) => {
  expect(urlFicha).toMatch(/\/medico\/paciente\/\d+/);
  // Entra directamente en la dirección de la ficha (la sesión del personal vive en memoria: pide entrar ahí mismo).
  await page.goto(new URL(urlFicha).pathname);
  await visible(page, 'MPC Médicos').waitFor();
  const email = 'medico2@e2e.hospital.test';
  await page.locator('input:visible').nth(0).fill(email);
  await page.locator('input:visible').nth(1).fill(CLAVE);
  await visible(page, 'Continuar').click();
  await visible(page, 'Código de verificación').waitFor();
  await page.locator('input:visible').first().fill(await codigo(email));
  await visible(page, 'Entrar').click();
  await visible(page, 'Solo puedes ver a tus pacientes').waitFor();
});

test('6 · "Hablar con una persona" a mitad del chat lleva lo ya contado', async ({ page }) => {
  await page.goto('/chat');
  await visible(page, 'Para mí').click();
  const caja = page.getByPlaceholder('Escribe aquí tu mensaje…').locator('visible=true');
  await caja.fill('Llevo dos semanas con dolor de cabeza por las tardes');
  await caja.press('Enter');
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: /Hablar con una persona/ }).locator('visible=true').first().click();
  await visible(page, 'Llamar ahora al 913 548 990').waitFor();
  await expect(page.getByRole('checkbox', { name: /Añadir lo que ya he contado/ })).toBeChecked();
  const campos = page.locator('input:visible');
  await campos.nth(0).fill(`Persona${n} Ficticia`);
  await page.getByPlaceholder('600 000 000').locator('visible=true').fill('600555444');
  await visible(page, 'Revisar y enviar  →').click();
  await visible(page, 'He leído y acepto que el Hospital Memorial Publio Cordón trate mis datos de salud para gestionar esta solicitud.').click();
  await visible(page, 'Enviar solicitud').click();
  await visible(page, 'Te llamaremos lo antes posible.').waitFor();

  // El gestor lo ve en su bandeja con lo que el paciente ya contó.
  await entrarPersonal(page, '/staff', 'gestor@e2e.hospital.test');
  await visible(page, 'Bandeja de solicitudes').waitFor();
  await visible(page, `Persona${n} Ficticia`).waitFor();
  await visible(page, /Lo que ya contó en el chat: .*dolor de cabeza/).waitFor();
});
