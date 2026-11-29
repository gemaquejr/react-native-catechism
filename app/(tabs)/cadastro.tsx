import { AcessoAdminContext } from '@/lib/acessoContext';
import { supabase } from '@/lib/supabase';
import { useFocusEffect } from 'expo-router';
import { useCallback, useContext, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

export default function CadastroScreen() {
    const [nome, setNome] = useState('');
    const [pai, setPai] = useState('');
    const [mae, setMae] = useState('');
    const [salvando, setSalvando] = useState(false);
    const gravacaoEmAndamento = useRef(false);

    const podeAdministrar = useContext(AcessoAdminContext);
    const [turmasCompartilhadas, setTurmasCompartilhadas] = useState<
        { id: string; nome: string }[] | null
    >(null);
    const [turmaCompartilhadaId, setTurmaCompartilhadaId] = useState<string | null>(null);
    const [erroTurmasCompartilhadas, setErroTurmasCompartilhadas] = useState('');
    const [mensagemCadastroCompartilhado, setMensagemCadastroCompartilhado] = useState('');

    useFocusEffect(useCallback(() => {
        let ativo = true;

        async function carregarTurmasCompartilhadas() {
            try {
                const { data: sessao, error: erroSessao } = await supabase.auth.getSession();
                if (erroSessao || !sessao.session) {
                    throw erroSessao ?? new Error('Sessão indisponível.');
                }

                const consulta = supabase.from('turmas').select('id, nome').order('nome');

                if (!podeAdministrar) {
                    consulta.eq('dono_id', sessao.session.user.id);
                }

                const { data, error } = await consulta;
                if (error) throw error;

                if (ativo) setTurmasCompartilhadas(data ?? []);
            } catch {
                if (ativo) setErroTurmasCompartilhadas('Não foi possível carregar as turmas.');
            }
        }

        void carregarTurmasCompartilhadas();

        return () => {
            ativo = false;
        };
    }, [podeAdministrar]));

    async function cadastrarNaTurmaCompartilhada() {
        if (!turmaCompartilhadaId || gravacaoEmAndamento.current) return;

        const nomeLimpo = nome.trim();
        setMensagemCadastroCompartilhado('');

        if (!nomeLimpo) {
            setMensagemCadastroCompartilhado('Informe o nome do aluno.');
            return;
        }

        gravacaoEmAndamento.current = true;
        setSalvando(true);

        try {
            const { error } = await supabase.rpc('cadastrar_aluno_na_turma', {
                p_turma_id: turmaCompartilhadaId,
                p_nome: nomeLimpo,
                p_pai: pai,
                p_mae: mae,
            });

            if (error) {
                setMensagemCadastroCompartilhado(
                    error.code === '42501'
                        ? 'Sua conta não pode cadastrar alunos nesta turma.'
                        : 'Não foi possível salvar o cadastro. Tente novamente.',
                );
                return;
            }

            setNome('');
            setPai('');
            setMae('');
            setMensagemCadastroCompartilhado('Aluno cadastrado e matriculado.');
        } catch {
            setMensagemCadastroCompartilhado('Não foi possível salvar o cadastro. Tente novamente.');
        } finally {
            gravacaoEmAndamento.current = false;
            setSalvando(false);
        }
    }

    const turmaSelecionada = turmasCompartilhadas?.find(
        (turma) => turma.id === turmaCompartilhadaId,
    );
    const cadastroDesabilitado =
        salvando || Boolean(erroTurmasCompartilhadas) || !turmaSelecionada;

    return (
        <ScrollView
            style={styles.tela}
            contentContainerStyle={styles.conteudo}
            keyboardShouldPersistTaps="handled"
        >
            <View style={styles.cartao}>
                <Text accessibilityRole="header" style={styles.titulo}>
                    Cadastro de aluno
                </Text>

                <View style={styles.grupo}>
                    <Text style={styles.rotulo}>Nome do aluno</Text>
                    <TextInput
                        accessibilityLabel="Nome do aluno"
                        placeholder="Nome completo"
                        placeholderTextColor="#687d92"
                        autoCapitalize="words"
                        value={nome}
                        onChangeText={setNome}
                        editable={!salvando}
                        style={styles.campo}
                    />
                </View>

                <View style={styles.grupo}>
                    <Text style={styles.rotulo}>Nome do pai</Text>
                    <TextInput
                        accessibilityLabel="Nome do pai, opcional"
                        placeholder="Opcional"
                        placeholderTextColor="#687d92"
                        autoCapitalize="words"
                        value={pai}
                        onChangeText={setPai}
                        editable={!salvando}
                        style={styles.campo}
                    />
                </View>

                <View style={styles.grupo}>
                    <Text style={styles.rotulo}>Nome da mãe</Text>
                    <TextInput
                        accessibilityLabel="Nome da mãe, opcional"
                        placeholder="Opcional"
                        placeholderTextColor="#687d92"
                        autoCapitalize="words"
                        value={mae}
                        onChangeText={setMae}
                        editable={!salvando}
                        style={styles.campo}
                    />
                </View>

                <View style={styles.grupo}>
                    <Text accessibilityRole="header" style={styles.rotulo}>
                        Turma do aluno
                    </Text>

                    {erroTurmasCompartilhadas ? (
                        <Text style={styles.aviso}>{erroTurmasCompartilhadas}</Text>
                    ) : turmasCompartilhadas === null ? (
                        <Text style={styles.auxiliar}>Carregando turmas…</Text>
                    ) : turmasCompartilhadas.length === 0 ? (
                        <Text style={styles.auxiliar}>
                            Você ainda não tem turmas disponíveis para cadastro.
                        </Text>
                    ) : (
                        <View style={styles.turmas}>
                            {turmasCompartilhadas.map((turma) => {
                                const selecionada = turma.id === turmaCompartilhadaId;

                                return (
                                    <Pressable
                                        key={turma.id}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: selecionada, disabled: salvando }}
                                        disabled={salvando}
                                        onPress={() => {
                                            setTurmaCompartilhadaId(turma.id);
                                            setMensagemCadastroCompartilhado('');
                                        }}
                                        style={({ pressed }) => [
                                            styles.turma,
                                            selecionada && styles.turmaSelecionada,
                                            pressed && styles.pressionado,
                                        ]}
                                    >
                                        <Text style={styles.rotulo}>
                                            {selecionada ? `Selecionada: ${turma.nome}` : turma.nome}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </View>
                    )}
                </View>

                <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: cadastroDesabilitado, busy: salvando }}
                    disabled={cadastroDesabilitado}
                    onPress={() => void cadastrarNaTurmaCompartilhada()}
                    style={({ pressed }) => [
                        styles.botao,
                        cadastroDesabilitado && styles.botaoDesabilitado,
                        pressed && styles.pressionado,
                    ]}
                >
                    <Text style={styles.textoBotao}>
                        {salvando ? 'Salvando…' : 'Cadastrar na turma selecionada'}
                    </Text>
                </Pressable>

                {mensagemCadastroCompartilhado ? (
                    <Text accessibilityLiveRegion="polite" style={styles.aviso}>
                        {mensagemCadastroCompartilhado}
                    </Text>
                ) : null}
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    tela: { flex: 1, backgroundColor: '#edf3fa' },
    conteudo: { paddingHorizontal: 16, paddingVertical: 24 },
    cartao: {
        width: '100%',
        maxWidth: 640,
        alignSelf: 'center',
        backgroundColor: '#fff',
        borderWidth: 1,
        borderColor: '#dbe5f2',
        borderRadius: 18,
        padding: 20,
        gap: 18,
    },
    titulo: { color: '#172f4e', fontSize: 24, fontWeight: '700' },
    grupo: { gap: 8 },
    rotulo: { color: '#183d6f', fontWeight: '700' },
    campo: {
        minHeight: 48,
        backgroundColor: '#f7faff',
        borderWidth: 1,
        borderColor: '#d3dfed',
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 10,
        color: '#172f4e',
        fontSize: 16,
    },
    auxiliar: { color: '#486078' },
    turmas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    turma: {
        minHeight: 48,
        maxWidth: '100%',
        justifyContent: 'center',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderWidth: 1,
        borderColor: '#d3dfed',
        borderRadius: 12,
        backgroundColor: '#f7faff',
    },
    turmaSelecionada: { borderColor: '#275dab', backgroundColor: '#e4efff' },
    botao: {
        minHeight: 48,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingVertical: 10,
        backgroundColor: '#245cb8',
        borderRadius: 12,
    },
    botaoDesabilitado: { backgroundColor: '#536a84' },
    textoBotao: { color: '#fff', fontWeight: '700', textAlign: 'center' },
    aviso: {
        color: '#172f4e',
        backgroundColor: '#edf3fa',
        padding: 12,
        borderRadius: 10,
    },
    pressionado: { opacity: 0.8 },
});