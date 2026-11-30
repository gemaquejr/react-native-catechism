import { ChamadaSupabase } from '@/components/ChamadaSupabase';
import { AcessoAdminContext } from '@/lib/acessoContext';
import { UsuarioLocalContext } from '@/lib/armazenamentoLocal';
import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useContext, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

export default function HomeScreen() {
  const router = useRouter();
  const usuarioId = useContext(UsuarioLocalContext);
  const podeAdministrar = useContext(AcessoAdminContext);
  const [destino, setDestino] = useState<'/cadastro' | '/turmas' | null>(null);

  useFocusEffect(useCallback(() => {
    let ativo = true;
    setDestino(null);

    async function carregarDestino() {
      if (!usuarioId) return;

      const consulta = supabase.from('turmas').select('id').limit(1);
      if (!podeAdministrar) consulta.eq('dono_id', usuarioId);

      const { data, error } = await consulta;
      if (!error && ativo) setDestino(data?.length ? '/cadastro' : '/turmas');
    }

    void carregarDestino().catch(() => { });
    return () => { ativo = false; };
  }, [podeAdministrar, usuarioId]));

  const textoAcao = destino === '/cadastro' ? 'Cadastrar aluno' : 'Criar turma';
  return (
    <ScrollView style={styles.tela} contentContainerStyle={styles.conteudo}>
      <View style={styles.painel}>
        {destino ? <View style={styles.cabecalho}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={textoAcao}
            onPress={() => router.push(destino)}
            style={({ pressed }) => [
              styles.cadastro,
              pressed && styles.pressionado,
            ]}
          >
            <Ionicons name={destino === '/cadastro' ? 'person-add-outline' : 'add-circle-outline'} size={19} color="#fff" />
            <Text style={styles.textoCadastro}>{textoAcao}</Text>
          </Pressable>
        </View> : null}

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