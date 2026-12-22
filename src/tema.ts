// Identidad visual tomada de la web del Hospital Memorial Publio Cordón (redesign.css):
// granate #763F46/#884C53, azul noche #223645, dorado #CC9F52, arena #F6F4F0,
// títulos en Frank Ruhl Libre (serif) y texto en Roboto.
export const color = {
  granate: '#763F46',
  granateVivo: '#884C53',
  granateOscuro: '#572E34',
  granateSuave: '#F2E8E9',
  rosa: '#E8D6D9',
  noche: '#223645',
  dorado: '#CC9F52',
  arena: '#F6F4F0',
  crema: '#ECEEE9',
  tinta: '#292929',
  texto: '#53565B',
  apagado: '#5F6B73', // oscurecido para WCAG AA (4,5:1 sobre arena y crema)
  borde: '#E3E7EA',
  blanco: '#FFFFFF',
  peligro: '#B3261E',
  peligroSuave: '#FBECEA',
  ok: '#386F52',
  okSuave: '#E8F2EC',
  aviso: '#8A5A00',
  avisoSuave: '#FBF3E2',
};

export const fuente = {
  serif: 'FrankRuhlLibre_500Medium',
  serifFuerte: 'FrankRuhlLibre_600SemiBold',
  sans: 'Roboto_400Regular',
  sansMedia: 'Roboto_500Medium',
  sansFuerte: 'Roboto_700Bold',
};

export const espacio = { xs: 4, s: 8, m: 16, l: 24, xl: 32, xxl: 48 };
export const radio = 12;
// Ancho máximo del contenido en ordenador: formularios y listas, y portada.
// normal: la app del paciente (columna de móvil). ancho: zonas del personal en el ordenador (calendario, fichas).
export const ANCHO = { normal: 600, ancho: 1100 };

export const sombra = {
  shadowColor: '#223645',
  shadowOpacity: 0.07,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 4 },
  elevation: 2,
};
