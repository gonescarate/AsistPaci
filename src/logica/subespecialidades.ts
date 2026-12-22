// Elección de subespecialidad para recomendar un médico concreto (MEMORIAL.md §3).
import { TRAUMA_INFANTIL, TRAUMATOLOGIA } from './menores';
import { contieneAlguno } from './texto';

export const UNIDAD_MEMORIA = 'Unidad de Trastornos de la Memoria';

interface ReglaSub {
  subespecialidad: string;
  patrones: RegExp[];
}

const REGLAS: Record<string, ReglaSub[]> = {
  [TRAUMATOLOGIA]: [
    { subespecialidad: 'Rodilla', patrones: [/rodilla/, /menisco/, /ligamento cruzado/, /rotula/, /knee/, /meniscus/, /acl\b/] },
    { subespecialidad: 'Cadera', patrones: [/cadera/, /ingle/, /\bhip\b/, /groin/] },
    { subespecialidad: 'Hombro y Codo', patrones: [/hombro/, /codo/, /manguito/, /shoulder/, /elbow/, /rotator cuff/] },
    { subespecialidad: 'Mano y Muñeca', patrones: [/\bmano/, /muneca/, /dedo/, /tunel carpiano/, /\bhand/, /wrist/, /finger/, /carpal/] },
    { subespecialidad: 'Pie y Tobillo', patrones: [/\bpie\b/, /\bpies\b/, /tobillo/, /juanete/, /talon/, /\bfoot/, /\bfeet/, /ankle/, /bunion/, /heel/] },
    { subespecialidad: 'Preservación Articular', patrones: [/preservacion articular/, /cartilago/, /artrosis (precoz|incipiente)/, /joint preservation/, /cartilage/] },
  ],
  'Otorrinolaringología': [
    { subespecialidad: 'Otología, Otoneurología y Otoneurocirugía', patrones: [/oido/, /oreja/, /sordera/, /oigo/, /vertigo/, /mareo/, /acufeno/, /pitido/, /\bear/, /hearing/, /dizz/, /tinnitus/] },
    { subespecialidad: 'Rinología, Laringología y Voz', patrones: [/nariz/, /sinusitis/, /\bvoz\b/, /afoni/, /ronquera/, /garganta/, /laringe/, /ronc/, /nose/, /sinus/, /voice/, /hoarse/, /throat/, /snor/] },
  ],
  'Psiquiatría': [
    { subespecialidad: 'Trastornos de Conducta y TDAH', patrones: [/tdah/, /hiperactiv/, /deficit de atencion/, /conducta/, /adhd/, /attention deficit/, /behaviou?r/] },
    { subespecialidad: 'Trastornos Depresivos y Bipolares', patrones: [/depresi/, /bipolar/, /tristeza/, /animo bajo/, /depress/, /low mood/] },
  ],
  'Neurología': [
    { subespecialidad: UNIDAD_MEMORIA, patrones: [/memoria/, /olvid/, /demencia/, /alzheimer/, /deterioro cognitivo/, /memory/, /forget/, /dementia/, /cognitive decline/] },
  ],
  'Dermatología y Venereología': [
    { subespecialidad: 'Dermatología Dermacue', patrones: [/dermacue/] },
  ],
};

export function elegirSubespecialidad(especialidad: string, texto: string, esMenor = false): string | null {
  if (especialidad === TRAUMATOLOGIA && esMenor) return TRAUMA_INFANTIL;
  const regla = (REGLAS[especialidad] ?? []).find((r) => contieneAlguno(texto, r.patrones));
  return regla?.subespecialidad ?? null;
}
