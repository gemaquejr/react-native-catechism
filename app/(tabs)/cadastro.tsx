import { AcessoAdminContext } from '@/lib/acessoContext';
import { supabase } from '@/lib/supabase';
import { useFocusEffect } from 'expo-router';
import { useCallback, useContext, useRef, useState } from 'react';
import { Button, Text, TextInput, View } from 'react-native';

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

    return (
        <View style={{ flex: 1, padding: 20, backgroundColor: '#fff' }}>

            <Text style={{ fontSize: 20, marginBottom: 10 }}>
                Cadastro de Aluno
            </Text>

            <TextInput placeholder="Nome do aluno" value={nome} onChangeText={setNome} style={input} />
            <TextInput placeholder="Nome do pai" value={pai} onChangeText={setPai} style={input} />
            <TextInput placeholder="Nome da mãe" value={mae} onChangeText={setMae} style={input} />

            <Text style={{ fontWeight: 'bold', marginVertical: 8 }}>
                Turma do aluno
            </Text>

            {erroTurmasCompartilhadas ? (
                <Text>{erroTurmasCompartilhadas}</Text>
            ) : turmasCompartilhadas === null ? (
                <Text>Carregando turmas…</Text>
            ) : turmasCompartilhadas.length === 0 ? (
                <Text>Você ainda não tem turmas disponíveis para cadastro.</Text>
            ) : (
                turmasCompartilhadas.map((turma) => (
                    <Button
                        key={turma.id}
                        title={turma.id === turmaCompartilhadaId ? `Selecionada: ${turma.nome}` : turma.nome}
                        disabled={salvando}
                        onPress={() => {
                            setTurmaCompartilhadaId(turma.id);
                            setMensagemCadastroCompartilhado('');
                        }}
                    />
                ))
            )}

            <Button
                title={salvando ? 'Salvando…' : 'Cadastrar na turma selecionada'}
                disabled={
                    salvando ||
                    Boolean(erroTurmasCompartilhadas) ||
                    !turmasCompartilhadas?.some((turma) => turma.id === turmaCompartilhadaId)
                }
                onPress={() => void cadastrarNaTurmaCompartilhada()}
            />

            {mensagemCadastroCompartilhado ? (
                <Text accessibilityLiveRegion="polite">
                    {mensagemCadastroCompartilhado}
                </Text>
            ) : null}
        </View>
    );
}

const input = {
    borderWidth: 1,
    borderColor: '#ddd',
    marginBottom: 10,
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#f9f9f9'
};