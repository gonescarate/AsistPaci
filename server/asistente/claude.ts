// Asistente real con Claude. La clave de la API vive en el servidor (.env), nunca en la app.
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { descripcionContexto, instruccionesSistema } from './instrucciones';
import { PropuestaSchema, type Asistente, type ContextoChat, type EspecialidadCatalogo, type MensajeChat, type PropuestaAsistente } from './tipos';

export class AsistenteClaude implements Asistente {
  // Solo la clave del .env: no se usan otras credenciales que pueda haber en el ordenador.
  private readonly client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY?.trim(), authToken: null });

  constructor(private readonly modelo = process.env.ANTHROPIC_MODEL?.trim() || 'claude-opus-5-5') {}

  async proponer(mensajes: MensajeChat[], contexto: ContextoChat, catalogo: EspecialidadCatalogo[]): Promise<PropuestaAsistente> {
    const historial: Anthropic.MessageParam[] = mensajes.map((m) => ({
      role: m.rol === 'paciente' ? 'user' : 'assistant',
      content: m.texto,
    }));
    // El contexto (para quién es la consulta) va delante de la conversación, fuera del prefijo que se cachea.
    historial.unshift({ role: 'user', content: `[Contexto de la app] ${descripcionContexto(contexto)}` });

    const respuesta = await this.client.messages.parse({
      model: this.modelo,
      max_tokens: 16000,
      system: [{ type: 'text', text: instruccionesSistema(catalogo), cache_control: { type: 'ephemeral' } }],
      output_config: { effort: 'medium', format: zodOutputFormat(PropuestaSchema) },
      messages: historial,
    });

    if (respuesta.stop_reason === 'refusal' || !respuesta.parsed_output) {
      throw new Error(`El asistente no devolvió una respuesta válida (${respuesta.stop_reason})`);
    }
    return respuesta.parsed_output;
  }
}
