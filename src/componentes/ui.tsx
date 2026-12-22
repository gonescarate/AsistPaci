// Piezas de interfaz reutilizables, con el estilo de la web del Memorial.
import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, type Href } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View,
  type StyleProp, type TextInputProps, type TextStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useEscala } from '../estado/preferencias';
import { ANCHO, color, espacio, fuente, radio, sombra } from '../tema';

import { escalar } from '../logica/accesibilidad';

export { escalar };

// Borde visible cuando se llega con el teclado (Tab) en el ordenador.
const FOCO = { outlineStyle: 'solid', outlineWidth: 3, outlineColor: color.dorado, outlineOffset: 2 } as object;

export type NombreIcono = ComponentProps<typeof Ionicons>['name'];

export function Icono({ nombre, tam = 22, colorIcono = color.granate }: { nombre: NombreIcono; tam?: number; colorIcono?: string }) {
  return <Ionicons name={nombre} size={tam} color={colorIcono} />;
}

// ---------- Texto ----------

type VarianteTexto = 'cuerpo' | 'suave' | 'pequeno' | 'etiqueta' | 'titulo' | 'tituloGrande' | 'tituloTarjeta' | 'enlace' | 'fuerte';

export function Texto({ variante = 'cuerpo', estilo, children, lineas }: {
  variante?: VarianteTexto; estilo?: StyleProp<TextStyle>; children: ReactNode; lineas?: number;
}) {
  const k = useEscala();
  return <Text style={[escalar(textos[variante], k), estilo]} numberOfLines={lineas}>{children}</Text>;
}

export function Titulo({ children }: { children: ReactNode }) {
  return <Text style={escalar(textos.titulo, useEscala())} accessibilityRole="header">{children}</Text>;
}

// Etiqueta en mayúsculas que abre cada sección, como en la web.
export function Subtitulo({ children }: { children: ReactNode }) {
  return <Text style={[escalar(textos.etiqueta, useEscala()), { marginTop: espacio.l, marginBottom: espacio.s + 2 }]} accessibilityRole="header">{children}</Text>;
}

export function Parrafo({ children, suave }: { children: ReactNode; suave?: boolean }) {
  return <Text style={[escalar(textos.cuerpo, useEscala()), suave && { color: color.apagado }, { marginBottom: espacio.s }]}>{children}</Text>;
}

// ---------- Estructura ----------

export function Pantalla({ children, scroll = true, ancho = 'normal', fondo = color.arena }: {
  children: ReactNode; scroll?: boolean; ancho?: keyof typeof ANCHO; fondo?: string;
}) {
  const columna = { width: '100%' as const, maxWidth: ANCHO[ancho], alignSelf: 'center' as const };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: fondo }} edges={['bottom', 'left', 'right']}>
      {scroll ? (
        <ScrollView contentContainerStyle={estilos.contenido} keyboardShouldPersistTaps="handled">
          <View style={columna}>{children}</View>
        </ScrollView>
      ) : (
        <View style={[columna, { flex: 1 }]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

// Rejilla adaptable: 1 columna en móvil, 2 o 3 en pantallas anchas.
export function Rejilla({ children, max = 3 }: { children: ReactNode[]; max?: number }) {
  const { width } = useWindowDimensions();
  const columnas = Math.min(max, width >= 1000 ? 3 : width >= 640 ? 2 : 1);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -espacio.s / 2 }}>
      {children.map((c, i) => (
        <View key={i} style={{ width: `${100 / columnas}%`, paddingHorizontal: espacio.s / 2, marginBottom: espacio.s }}>{c}</View>
      ))}
    </View>
  );
}

// ---------- Acciones ----------

type VarianteBoton = 'primario' | 'secundario' | 'claro' | 'peligro';

export function Boton({ titulo, onPress, variante = 'primario', deshabilitado, cargando, icono, flecha }: {
  titulo: string; onPress: () => void; variante?: VarianteBoton; deshabilitado?: boolean; cargando?: boolean;
  icono?: NombreIcono; flecha?: boolean;
}) {
  const v = {
    primario: { fondo: color.granate, texto: color.blanco, borde: color.granate },
    secundario: { fondo: 'transparent', texto: color.granate, borde: color.granate },
    claro: { fondo: 'transparent', texto: color.blanco, borde: 'rgba(255,255,255,0.6)' },
    peligro: { fondo: color.peligro, texto: color.blanco, borde: color.peligro },
  }[variante];
  const k = useEscala();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(deshabilitado || cargando), busy: Boolean(cargando) }}
      aria-disabled={Boolean(deshabilitado || cargando)}
      aria-busy={Boolean(cargando)}
      onPress={onPress}
      disabled={deshabilitado || cargando}
      style={({ pressed, hovered, focused }: { pressed: boolean; hovered?: boolean; focused?: boolean }) => [
        estilos.boton,
        { backgroundColor: v.fondo, borderColor: v.borde, opacity: deshabilitado ? 0.45 : pressed ? 0.8 : 1 },
        hovered && variante === 'primario' && { backgroundColor: color.granateOscuro },
        focused && FOCO,
      ]}
    >
      {cargando ? <ActivityIndicator color={v.texto} /> : (
        <View style={estilos.fila}>
          {icono ? <Icono nombre={icono} tam={18} colorIcono={v.texto} /> : null}
          <Text style={[escalar(estilos.botonTexto, k), { color: v.texto }]}>{titulo}{flecha ? '  →' : ''}</Text>
        </View>
      )}
    </Pressable>
  );
}

// Enlace con flecha, el CTA característico de la web ("Saber más →").
export function EnlaceFlecha({ titulo, onPress, colorTexto = color.granate }: { titulo: string; onPress?: () => void; colorTexto?: string }) {
  return (
    <Text onPress={onPress} style={[textos.enlace, { color: colorTexto }]} accessibilityRole="link">{titulo}  →</Text>
  );
}

// ---------- Tarjetas ----------

export function Tarjeta({ children, href, onPress, estilo }: { children: ReactNode; href?: Href; onPress?: () => void; estilo?: object }) {
  // El estilo va en un View interior: si se pone en el Pressable, un Link (asChild) lo pierde en web.
  const contenido = ({ pressed, hovered, focused }: { pressed: boolean; hovered?: boolean; focused?: boolean }) => (
    <View style={[estilos.tarjeta, estilo, hovered && { borderColor: color.rosa, ...sombra }, pressed && { opacity: 0.85 }, focused && FOCO]}>{children}</View>
  );
  const alto = estilo && 'height' in estilo ? { height: (estilo as { height: unknown }).height as '100%' } : undefined;
  if (href) {
    return <Link href={href} asChild><Pressable style={alto} accessibilityRole="link">{contenido}</Pressable></Link>;
  }
  if (onPress) return <Pressable onPress={onPress} style={alto} accessibilityRole="button">{contenido}</Pressable>;
  return <View style={[estilos.tarjeta, estilo]}>{children}</View>;
}

// Tarjeta de servicio de la portada: etiqueta, título serif, frase y "→".
export function TarjetaServicio({ icono, etiqueta, titulo, texto, cta, href, onPress }: {
  icono: NombreIcono; etiqueta: string; titulo: string; texto: string; cta: string; href?: Href; onPress?: () => void;
}) {
  return (
    <Tarjeta href={href} onPress={onPress} estilo={{ height: '100%', padding: espacio.l }}>
      <View style={estilos.iconoCirculo}><Icono nombre={icono} tam={22} /></View>
      <Texto variante="etiqueta" estilo={{ marginTop: espacio.m }}>{etiqueta}</Texto>
      <Texto variante="tituloTarjeta" estilo={{ marginTop: 6 }}>{titulo}</Texto>
      <Texto variante="suave" estilo={{ marginTop: 6, flexGrow: 1 }}>{texto}</Texto>
      <Texto variante="enlace" estilo={{ marginTop: espacio.m }}>{cta}  →</Texto>
    </Tarjeta>
  );
}

// Fila de lista con icono, título, detalle y flecha.
export function FilaNavegable({ icono, titulo, detalle, href, onPress }: {
  icono?: NombreIcono; titulo: string; detalle?: string; href?: Href; onPress?: () => void;
}) {
  return (
    <Tarjeta href={href} onPress={onPress} estilo={{ paddingVertical: 14 }}>
      <View style={estilos.fila}>
        {icono ? <View style={estilos.iconoCirculoPeq}><Icono nombre={icono} tam={20} /></View> : null}
        <View style={{ flex: 1 }}>
          <Texto variante="fuerte">{titulo}</Texto>
          {detalle ? <Texto variante="pequeno" estilo={{ marginTop: 2 }}>{detalle}</Texto> : null}
        </View>
        <Icono nombre="arrow-forward" tam={18} colorIcono={color.granate} />
      </View>
    </Tarjeta>
  );
}

// Bloque numerado para formularios por pasos.
export function Paso({ numero, titulo, children }: { numero: number; titulo: string; children: ReactNode }) {
  return (
    <View style={[estilos.tarjeta, { padding: espacio.l }]}>
      <View style={[estilos.fila, { marginBottom: espacio.m }]}>
        <View style={estilos.numero}><Text style={{ color: color.blanco, fontFamily: fuente.sansFuerte }}>{numero}</Text></View>
        <Texto variante="tituloTarjeta">{titulo}</Texto>
      </View>
      {children}
    </View>
  );
}

// ---------- Formularios ----------

export function Campo({ etiqueta, ayuda, ...props }: TextInputProps & { etiqueta: string; ayuda?: string }) {
  const k = useEscala();
  return (
    <View style={{ marginBottom: espacio.m }}>
      <Text style={escalar(estilos.etiquetaCampo, k)}>{etiqueta}</Text>
      <TextInput placeholderTextColor={color.apagado} accessibilityLabel={etiqueta}
        style={[escalar(estilos.campo, k), props.multiline && { minHeight: 96, textAlignVertical: 'top' }]} {...props} />
      {ayuda ? <Text style={[textos.pequeno, { marginTop: 6 }]}>{ayuda}</Text> : null}
    </View>
  );
}

export function Selector<T extends string>({ etiqueta, opciones, valor, onCambio }: {
  etiqueta?: string; opciones: { valor: T; etiqueta: string }[]; valor: T | null; onCambio: (v: T) => void;
}) {
  const k = useEscala();
  return (
    <View style={{ marginBottom: espacio.m }}>
      {etiqueta ? <Text style={estilos.etiquetaCampo}>{etiqueta}</Text> : null}
      <View style={estilos.opciones}>
        {opciones.map((o) => {
          const activo = o.valor === valor;
          return (
            <Pressable key={o.valor} accessibilityRole="radio" accessibilityState={{ selected: activo, checked: activo }} aria-checked={activo} onPress={() => onCambio(o.valor)}
              style={({ focused }: { pressed: boolean; focused?: boolean }) => [estilos.opcion, activo && estilos.opcionActiva, focused && FOCO]}>
              <Text style={[escalar(estilos.opcionTexto, k), activo && { color: color.blanco }]}>{o.etiqueta}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// Casilla de verificación grande y fácil de pulsar.
export function Casilla({ marcada, onCambio, texto }: { marcada: boolean; onCambio: (v: boolean) => void; texto: string }) {
  return (
    <Pressable onPress={() => onCambio(!marcada)} style={({ focused }: { pressed: boolean; focused?: boolean }) => [estilos.casilla, focused && FOCO]} accessibilityRole="checkbox" accessibilityLabel={texto} accessibilityState={{ checked: marcada }} aria-checked={marcada}>
      <View style={[estilos.caja, marcada && { backgroundColor: color.granate, borderColor: color.granate }]}>
        {marcada ? <Icono nombre="checkmark" tam={22} colorIcono={color.blanco} /> : null}
      </View>
      <Text style={[escalar(textos.cuerpo, useEscala()), { flex: 1, color: color.tinta }]}>{texto}</Text>
    </Pressable>
  );
}

// ---------- Mensajes ----------

export function Aviso({ children, tipo = 'info' }: { children: ReactNode; tipo?: 'info' | 'aviso' | 'peligro' | 'ok' }) {
  const t = {
    info: { fondo: color.granateSuave, texto: color.granateOscuro, icono: 'information-circle-outline' },
    aviso: { fondo: color.avisoSuave, texto: color.aviso, icono: 'alert-circle-outline' },
    peligro: { fondo: color.peligroSuave, texto: color.peligro, icono: 'warning-outline' },
    ok: { fondo: color.okSuave, texto: color.ok, icono: 'checkmark-circle-outline' },
  }[tipo];
  const k = useEscala();
  return (
    <View accessibilityRole={tipo === 'peligro' ? 'alert' : undefined} style={[estilos.aviso, { backgroundColor: t.fondo }]}>
      <Icono nombre={t.icono as NombreIcono} colorIcono={t.texto} tam={20} />
      <Text style={[escalar({ ...textos.cuerpo, fontSize: 16, lineHeight: 23 }, k), { color: t.texto, flex: 1 }]}>{children}</Text>
    </View>
  );
}

export function Cargando() {
  return <ActivityIndicator style={{ marginTop: espacio.xl }} color={color.granate} />;
}

export function MensajeError({ error }: { error: string | null }) {
  return error ? <Aviso tipo="peligro">{error}</Aviso> : null;
}

// ---------- Estilos ----------

export const textos = StyleSheet.create({
  cuerpo: { fontFamily: fuente.sans, fontSize: 18, lineHeight: 26, color: color.texto },
  suave: { fontFamily: fuente.sans, fontSize: 16, lineHeight: 23, color: color.apagado },
  pequeno: { fontFamily: fuente.sans, fontSize: 15, lineHeight: 21, color: color.apagado },
  fuerte: { fontFamily: fuente.sansMedia, fontSize: 18, lineHeight: 24, color: color.tinta },
  etiqueta: { fontFamily: fuente.sansMedia, fontSize: 13, letterSpacing: 1.2, textTransform: 'uppercase', color: color.granateVivo },
  titulo: { fontFamily: fuente.serif, fontSize: 30, lineHeight: 36, color: color.tinta, marginBottom: espacio.s },
  tituloGrande: { fontFamily: fuente.serif, fontSize: 40, lineHeight: 46, color: color.tinta },
  tituloTarjeta: { fontFamily: fuente.serif, fontSize: 22, lineHeight: 28, color: color.tinta },
  enlace: { fontFamily: fuente.sansMedia, fontSize: 17, color: color.granate },
});

const estilos = StyleSheet.create({
  contenido: { padding: espacio.m, paddingBottom: espacio.xxl },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  boton: { borderRadius: 999, borderWidth: 2, paddingVertical: 17, minHeight: 58, justifyContent: 'center', paddingHorizontal: espacio.l, alignItems: 'center', marginVertical: espacio.xs },
  botonTexto: { fontFamily: fuente.sansMedia, fontSize: 18, letterSpacing: 0.2 },
  tarjeta: { backgroundColor: color.blanco, borderRadius: radio, borderWidth: 1, borderColor: color.borde, padding: espacio.m + 4, marginBottom: espacio.s + 2 },
  iconoCirculo: { width: 48, height: 48, borderRadius: 24, backgroundColor: color.granateSuave, alignItems: 'center', justifyContent: 'center' },
  iconoCirculoPeq: { width: 40, height: 40, borderRadius: 20, backgroundColor: color.granateSuave, alignItems: 'center', justifyContent: 'center' },
  numero: { width: 30, height: 30, borderRadius: 15, backgroundColor: color.granate, alignItems: 'center', justifyContent: 'center' },
  etiquetaCampo: { fontFamily: fuente.sansMedia, fontSize: 17, color: color.tinta, marginBottom: 6 },
  campo: { backgroundColor: color.blanco, borderWidth: 1, borderColor: color.borde, borderRadius: 10, paddingVertical: 15, paddingHorizontal: 16,
    fontSize: 18, fontFamily: fuente.sans, color: color.tinta },
  opciones: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s },
  opcion: { borderWidth: 1.5, borderColor: color.borde, backgroundColor: color.blanco, borderRadius: 999, paddingVertical: 13, paddingHorizontal: 20 },
  opcionActiva: { backgroundColor: color.granate, borderColor: color.granate },
  opcionTexto: { fontFamily: fuente.sans, color: color.tinta, fontSize: 17 },
  aviso: { flexDirection: 'row', gap: 10, borderRadius: radio, padding: espacio.m, marginVertical: espacio.s, alignItems: 'flex-start' },
  casilla: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingVertical: 6 },
  caja: { width: 30, height: 30, borderRadius: 8, borderWidth: 2, borderColor: color.apagado, backgroundColor: color.blanco,
    alignItems: 'center', justifyContent: 'center', marginTop: 1 },
});
