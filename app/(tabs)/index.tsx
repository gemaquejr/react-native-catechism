import { ChamadaSupabase } from '@/components/ChamadaSupabase';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

export default function HomeScreen() {
  const router = useRouter();
  return (
    <ScrollView style={styles.tela} contentContainerStyle={styles.conteudo}>
      <View style={styles.painel}>
        <View style={styles.cabecalho}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ir para Cadastro"
            onPress={() => router.push('/cadastro')}
            style={({ pressed }) => [
              styles.cadastro,
              pressed && styles.pressionado,
            ]}
          >
            <Ionicons name="person-add-outline" size={19} color="#fff" />
            <Text style={styles.textoCadastro}>Cadastro</Text>
          </Pressable>
        </View>

        <ChamadaSupabase />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tela: {
    flex: 1,
    backgroundColor: '#edf3fa',
  },
  conteudo: {
    paddingHorizontal: 16,
    paddingVertical: 24,
  },
  painel: {
    width: '100%',
    maxWidth: 880,
    alignSelf: 'center',
    gap: 16,
  },
  cabecalho: { alignItems: 'flex-end' },
  cadastro: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: '#245cb8',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  textoCadastro: {
    color: '#fff',
    fontWeight: '700',
  },
  pressionado: {
    opacity: 0.8,
  },
});