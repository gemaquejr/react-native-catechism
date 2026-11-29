import { AcessoAdminContext } from '@/lib/acessoContext';
import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { Link, Tabs } from 'expo-router';
import { useContext, useEffect, useState } from 'react';
import { Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';

export default function TabLayout() {
  const [erroSaida, setErroSaida] = useState('');
  const [primeiroNome, setPrimeiroNome] = useState('');
  const { width } = useWindowDimensions();
  const compacto = width < 480;
  const podeAdministrar = useContext(AcessoAdminContext);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_evento, sessao) => {
      const nome: unknown = sessao?.user.user_metadata?.nome;
      setPrimeiroNome(typeof nome === 'string' ? nome.trim().split(/\s+/)[0] : '');
    });

    return () => data.subscription.unsubscribe();
  }, []);

  async function logout() {
    setErroSaida('');

    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' });

      if (error) throw error;
    } catch {
      setErroSaida('Não foi possível sair. Tente novamente.');
    }
  }

  return (
    <Tabs
      screenOptions={{
        headerRight: () => (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginRight: 15 }}>
            {podeAdministrar ? (
              <Link href="/solicitacoes-acesso" accessibilityLabel="Solicitações de acesso" style={{ color: '#fff', fontWeight: 'bold' }}>
                {compacto ? <Ionicons name="people-outline" size={21} /> : 'Solicitações'}
              </Link>
            ) : null}

            {primeiroNome ? (
              <Text numberOfLines={1} style={{ color: '#fff', maxWidth: compacto ? 75 : 150 }}>
                Olá, {primeiroNome}
              </Text>
            ) : null}
            <TouchableOpacity onPress={logout} accessibilityRole="button" accessibilityLabel="Sair">
              <Text style={{ color: '#fff', fontWeight: 'bold' }}>
                Sair
              </Text>
            </TouchableOpacity>
            {erroSaida ? (
              <Text accessibilityLiveRegion="polite" style={{ position: 'absolute', top: 34, right: 0, width: 210, padding: 8, backgroundColor: '#fff1f2', color: '#a02231', zIndex: 1 }}>
                {erroSaida}
              </Text>
            ) : null}
          </View>
        ),
        headerStyle: { backgroundColor: '#007bff' },
        headerTintColor: '#fff',
        headerTitleStyle: { fontWeight: 'bold' },
        tabBarActiveTintColor: '#007bff',
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Início',
          tabBarLabel: 'Início',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home-outline" color={color} size={size} />
          ),
        }}
      />

      <Tabs.Screen
        name="frequencia"
        options={{
          title: 'Frequência',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="calendar-outline" color={color} size={size} />
          ),
        }}
      />

      <Tabs.Screen
        name="cadastro"
        options={{
          title: 'Cadastro',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person-add" color={color} size={size} />
          ),
        }}
      />

      <Tabs.Screen name="turmas" options={{ title: 'Turmas' }} />
    </Tabs>
  );
}