import { ChamadaSupabase } from '@/components/ChamadaSupabase';
import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

export default function HomeScreen() {
  const router = useRouter();
  const [usuario, setUsuario] = useState('');

  useEffect(() => {
    let ativo = true;

    async function carregarUsuario() {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;

        const conta = data.session?.user;
        const nome = conta?.user_metadata?.nome;

        if (ativo) {
          setUsuario(
            typeof nome === 'string' && nome.trim()
              ? nome.trim()
              : conta?.email ?? '',
          );
        }
      } catch (error) {
        console.error(error);
      }
    }

    void carregarUsuario();

    return () => {
      ativo = false;
    };
  }, []);

  return (
    <ScrollView style={styles.tela} contentContainerStyle={styles.conteudo}>
      <View style={styles.painel}>
        <View style={styles.cabecalho}>
          <View style={styles.identificacao}>
            {usuario ? (
              <Text style={styles.usuario}>{usuario}</Text>
            ) : null}
          </View>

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
  cabecalho: {
    backgroundColor: '#142f51',
    borderRadius: 20,
    padding: 20,
    gap: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  identificacao: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 160,
  },
  usuario: {
    color: '#d5e3f7',
    fontSize: 14,
  },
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