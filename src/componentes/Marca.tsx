// Marca tipográfica del hospital (sin reproducir el logotipo): "Memorial" + "Publio Cordón · Hospital".
import { Text, View } from 'react-native';
import { color, fuente } from '../tema';

export function Marca({ claro = false, tam = 1 }: { claro?: boolean; tam?: number }) {
  return (
    <View>
      <Text style={{ fontFamily: fuente.serifFuerte, fontSize: 22 * tam, lineHeight: 24 * tam, color: claro ? color.blanco : color.granate }}>
        Memorial
      </Text>
      <Text style={{ fontFamily: fuente.sans, fontSize: 10.5 * tam, letterSpacing: 1.6, textTransform: 'uppercase',
        color: claro ? color.dorado : color.apagado }}>
        Publio Cordón · Hospital
      </Text>
    </View>
  );
}
