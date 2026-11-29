import { ChamadaSupabase } from '@/components/ChamadaSupabase';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Button, ScrollView, Text } from 'react-native';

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
    <ScrollView
      style={{ flex: 1, backgroundColor: '#fff' }}
      contentContainerStyle={{ padding: 20, gap: 12 }}
    >
      {usuario ? (
        <Text style={{ fontSize: 14, color: '#666' }}>👤 {usuario}</Text>
      ) : null}

      <Button title="Ir para Cadastro" onPress={() => router.push('/cadastro')} />

      <ChamadaSupabase />
    </ScrollView>
  );
}