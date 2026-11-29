import { AcessoAdminContext } from '@/lib/acessoContext';
import { UsuarioLocalContext } from '@/lib/armazenamentoLocal';
import { supabase } from '@/lib/supabase';
import { useFocusEffect } from 'expo-router';
import { useCallback, useContext, useRef, useState } from 'react';
import { Button, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

type Turma = { id: string; nome: string; dono_id: string | null };
type Aluno = { id: string; nome: string };
type Acao = 'matricular' | 'compartilhar' | 'retirar' | 'encontro';

function horarioEmMinutos(valor: string): number | null {
    const horario = valor.trim();

    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(horario)) return null;

    const [hora, minuto] = horario.split(':').map(Number);
    return hora * 60 + minuto;
}

export default function TurmasScreen() {
    const podeAdministrar = useContext(AcessoAdminContext);
    const usuarioId = useContext(UsuarioLocalContext);
    const [turmas, setTurmas] = useState<Turma[] | null>(null);
    const [turmaId, setTurmaId] = useState<string | null>(null);
    const [erroTurmas, setErroTurmas] = useState('');
    const [nome, setNome] = useState('');
    const [criando, setCriando] = useState(false);
    const [mensagemCriacao, setMensagemCriacao] = useState('');
    const criacaoEmAndamento = useRef(false);

    const [listaAlunos, setListaAlunos] = useState<{ turmaId: string; alunos: Aluno[] } | null>(null);
    const [erroAlunos, setErroAlunos] = useState('');
    const [alunoId, setAlunoId] = useState<string | null>(null);
    const [emailConvidado, setEmailConvidado] = useState('');
    const [dataEncontro, setDataEncontro] = useState('');
    const [inicioEncontro, setInicioEncontro] = useState('');
    const [fimEncontro, setFimEncontro] = useState('');
    const [mensagemMatricula, setMensagemMatricula] = useState('');
    const [mensagemAcesso, setMensagemAcesso] = useState('');
    const [mensagemEncontro, setMensagemEncontro] = useState('');
    const [acao, setAcao] = useState<Acao | null>(null);
    const acaoEmAndamento = useRef(false);

    const turmaSelecionada = turmas?.find((turma) => turma.id === turmaId);
    const podeGerenciar = Boolean(
        turmaSelecionada &&
        (podeAdministrar || (usuarioId !== null && turmaSelecionada.dono_id === usuarioId)),
    );
    const alunos = listaAlunos && listaAlunos.turmaId === turmaId ? listaAlunos.alunos : null;
    const turmasDestino = (turmas ?? []).filter(
        (turma) => turma.id !== turmaId &&
            (podeAdministrar || (usuarioId !== null && turma.dono_id === usuarioId)),
    );

    useFocusEffect(useCallback(() => {
        let ativo = true;
        setErroTurmas('');

        async function carregarTurmas() {
            try {
                const { data, error } = await supabase
                    .from('turmas')
                    .select('id, nome, dono_id')
                    .order('nome');

                if (error) throw error;
                if (!ativo) return;

                const lista = data ?? [];
                setTurmas(lista);
                setTurmaId((atual) => lista.some((turma) => turma.id === atual) ? atual : null);
            } catch {
                if (ativo) {
                    setTurmas(null);
                    setErroTurmas('Não foi possível carregar as turmas.');
                }
            }
        }

        void carregarTurmas();
        return () => { ativo = false; };
    }, []));

    useFocusEffect(useCallback(() => {
        if (turmaId === null) return;

        const id = turmaId;
        let ativo = true;
        setListaAlunos(null);
        setErroAlunos('');
        setAlunoId(null);

        async function carregarAlunos() {
            try {
                const { data: matriculas, error: erroMatriculas } = await supabase
                    .from('matriculas')
                    .select('aluno_id')
                    .eq('turma_id', id);

                if (erroMatriculas) throw erroMatriculas;
                if (!ativo) return;

                const ids = (matriculas ?? []).map((matricula) => matricula.aluno_id);

                if (ids.length === 0) {
                    setListaAlunos({ turmaId: id, alunos: [] });
                    return;
                }

                const { data, error } = await supabase
                    .from('alunos')
                    .select('id, nome')
                    .in('id', ids)
                    .order('nome');

                if (error) throw error;
                if (ativo) setListaAlunos({ turmaId: id, alunos: data ?? [] });
            } catch {
                if (ativo) setErroAlunos('Não foi possível carregar os alunos da turma.');
            }
        }

        void carregarAlunos();
        return () => { ativo = false; };
    }, [turmaId]));

    async function criarTurma() {
        if (criacaoEmAndamento.current) return;

        const nomeLimpo = nome.trim();
        if (!nomeLimpo) {
            setMensagemCriacao('Informe o nome da turma.');
            return;
        }

        criacaoEmAndamento.current = true;
        setCriando(true);
        setMensagemCriacao('');

        try {
            const { data, error } = await supabase
                .from('turmas')
                .insert({ nome: nomeLimpo })
                .select('id, nome, dono_id')
                .single();

            if (error) {
                setMensagemCriacao(error.code === '42501'
                    ? 'Sua conta não tem permissão para criar turmas.'
                    : 'Não foi possível criar a turma. Tente novamente.');
                return;
            }

            setTurmas((atuais) =>
                [...(atuais ?? []).filter((turma) => turma.id !== data.id), data]
                    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
            );
            setNome('');
            setMensagemCriacao('Turma criada.');
        } catch {
            setMensagemCriacao('Não foi possível criar a turma. Tente novamente.');
        } finally {
            criacaoEmAndamento.current = false;
            setCriando(false);
        }
    }

    async function matricular(turmaDestinoId: string) {
        if (!podeGerenciar || !alunoId || acaoEmAndamento.current) return;

        acaoEmAndamento.current = true;
        setAcao('matricular');
        setMensagemMatricula('Verificando matrícula…');

        try {
            const { data, error } = await supabase.rpc('matricular_aluno_existente', {
                p_turma_id: turmaDestinoId,
                p_aluno_id: alunoId,
            });

            if (error) throw error;

            setMensagemMatricula(
                data === true ? 'Matrícula realizada.' : 'O aluno já está matriculado nesta turma.',
            );
        } catch {
            setMensagemMatricula('Não foi possível realizar a matrícula nesta turma.');
        } finally {
            acaoEmAndamento.current = false;
            setAcao(null);
        }
    }

    async function alterarAcesso(operacao: 'compartilhar' | 'retirar') {
        if (!turmaSelecionada || !podeGerenciar || acaoEmAndamento.current) return;

        const email = emailConvidado.trim();
        if (!email) {
            setMensagemAcesso('Informe o e-mail do catequista.');
            return;
        }

        acaoEmAndamento.current = true;
        setAcao(operacao);
        setMensagemAcesso('');

        const concedendo = operacao === 'compartilhar';
        const mensagemErro = concedendo
            ? 'Não foi possível compartilhar a turma. Tente novamente.'
            : 'Não foi possível retirar o acesso. Tente novamente.';

        try {
            const { data, error } = await supabase.rpc(
                concedendo ? 'compartilhar_turma' : 'retirar_acesso_turma',
                { p_turma_id: turmaSelecionada.id, p_email: email },
            );

            if (error) {
                setMensagemAcesso(
                    error.code === '22023' || error.code === '42501' ? error.message : mensagemErro,
                );
                return;
            }

            if (concedendo) {
                setMensagemAcesso(data === true ? 'Acesso concedido.' : 'Este catequista já tem acesso à turma.');
            } else {
                setMensagemAcesso(data === true ? 'Acesso retirado.' : 'Este catequista não tem vínculo com a turma.');
            }

            if (data === true) setEmailConvidado('');
        } catch {
            setMensagemAcesso(mensagemErro);
        } finally {
            acaoEmAndamento.current = false;
            setAcao(null);
        }
    }

    async function salvarEncontro() {
        if (!turmaSelecionada || !podeGerenciar || acaoEmAndamento.current) return;

        const data = dataEncontro.trim();
        const inicio = horarioEmMinutos(inicioEncontro);
        const fim = horarioEmMinutos(fimEncontro);

        if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) {
            setMensagemEncontro('Informe uma data válida no formato AAAA-MM-DD.');
            return;
        }

        if (inicio === null || fim === null) {
            setMensagemEncontro('Informe o início e o fim no formato HH:mm.');
            return;
        }

        if (fim <= inicio) {
            setMensagemEncontro('O horário de fim deve ser posterior ao início.');
            return;
        }

        acaoEmAndamento.current = true;
        setAcao('encontro');
        setMensagemEncontro('');

        try {
            const { error } = await supabase.from('encontros').insert({
                turma_id: turmaSelecionada.id,
                data,
                inicio_em_minutos: inicio,
                fim_em_minutos: fim,
            });

            if (error) {
                const mensagens: Record<string, string> = {
                    '23505': 'Este encontro já está cadastrado.',
                    '42501': 'Sua conta não pode criar encontros nesta turma.',
                    '23514': 'O horário de fim deve ser posterior ao início.',
                    '22007': 'Informe uma data válida no formato AAAA-MM-DD.',
                    '22008': 'Informe uma data válida no formato AAAA-MM-DD.',
                };
                setMensagemEncontro(mensagens[error.code] ?? 'Não foi possível salvar o encontro. Tente novamente.');
                return;
            }

            setMensagemEncontro(`Encontro registrado em ${turmaSelecionada.nome}.`);
            setDataEncontro('');
            setInicioEncontro('');
            setFimEncontro('');
        } catch {
            setMensagemEncontro('Não foi possível salvar o encontro. Tente novamente.');
        } finally {
            acaoEmAndamento.current = false;
            setAcao(null);
        }
    }

    function selecionarTurma(id: string) {
        if (id === turmaId || acaoEmAndamento.current) return;

        setTurmaId(id);
        setAlunoId(null);
        setErroAlunos('');
        setMensagemMatricula('');
        setEmailConvidado('');
        setMensagemAcesso('');
        setDataEncontro('');
        setInicioEncontro('');
        setFimEncontro('');
        setMensagemEncontro('');
    }

    const ocupado = acao !== null;

    return (
        <ScrollView style={styles.tela} contentContainerStyle={styles.conteudo} keyboardShouldPersistTaps="handled">
            <View style={styles.cartao}>
                <Text style={styles.titulo}>Turmas no Supabase</Text>
                <TextInput
                    accessibilityLabel="Nome da turma"
                    placeholder="Nome da turma"
                    value={nome}
                    onChangeText={setNome}
                    editable={!criando}
                    style={styles.campo}
                />
                <Button
                    title={criando ? 'Salvando…' : 'Criar turma'}
                    disabled={turmas === null || criando}
                    onPress={criarTurma}
                />
                {mensagemCriacao ? <Text accessibilityLiveRegion="polite">{mensagemCriacao}</Text> : null}

                {erroTurmas ? (
                    <Text>{erroTurmas}</Text>
                ) : turmas === null ? (
                    <Text>Carregando turmas…</Text>
                ) : turmas.length === 0 ? (
                    <Text>Nenhuma turma disponível.</Text>
                ) : (
                    turmas.map((turma) => (
                        <Button
                            key={turma.id}
                            title={turma.id === turmaId ? `Selecionada: ${turma.nome}` : turma.nome}
                            disabled={ocupado}
                            onPress={() => selecionarTurma(turma.id)}
                        />
                    ))
                )}
            </View>

            {turmaSelecionada ? (
                <View style={styles.cartao}>
                    <Text style={styles.titulo}>Alunos de {turmaSelecionada.nome}</Text>

                    {erroAlunos ? (
                        <Text>{erroAlunos}</Text>
                    ) : alunos === null ? (
                        <Text>Carregando alunos…</Text>
                    ) : alunos.length === 0 ? (
                        <Text>Nenhum aluno matriculado nesta turma.</Text>
                    ) : (
                        alunos.map((aluno) => podeGerenciar ? (
                            <Button
                                key={aluno.id}
                                title={aluno.id === alunoId ? `Selecionado: ${aluno.nome}` : aluno.nome}
                                disabled={ocupado}
                                onPress={() => {
                                    setAlunoId(aluno.id);
                                    setMensagemMatricula('');
                                }}
                            />
                        ) : (
                            <Text key={aluno.id}>{aluno.nome}</Text>
                        ))
                    )}

                    {podeGerenciar && alunos?.some((aluno) => aluno.id === alunoId) ? (
                        <View style={styles.secao}>
                            <Text>Matricular também em</Text>
                            {turmasDestino.length === 0 ? (
                                <Text>Crie outra turma para matricular este aluno.</Text>
                            ) : (
                                turmasDestino.map((turma) => (
                                    <Button
                                        key={turma.id}
                                        title={turma.nome}
                                        disabled={ocupado}
                                        onPress={() => void matricular(turma.id)}
                                    />
                                ))
                            )}
                            <Text accessibilityLiveRegion="polite" style={styles.mensagemMatricula}>
                                {mensagemMatricula}
                            </Text>
                        </View>
                    ) : null}
                </View>
            ) : null}

            {turmaSelecionada && podeGerenciar ? (
                <>
                    <View style={styles.cartao}>
                        <Text style={styles.titulo}>Compartilhar {turmaSelecionada.nome}</Text>
                        <TextInput
                            accessibilityLabel="E-mail do catequista"
                            placeholder="E-mail do catequista"
                            autoCapitalize="none"
                            keyboardType="email-address"
                            value={emailConvidado}
                            onChangeText={setEmailConvidado}
                            editable={!ocupado}
                            style={styles.campo}
                        />
                        <Button title="Compartilhar turma" disabled={ocupado} onPress={() => void alterarAcesso('compartilhar')} />
                        <Button title="Retirar acesso" disabled={ocupado} onPress={() => void alterarAcesso('retirar')} />
                        {mensagemAcesso ? <Text accessibilityLiveRegion="polite">{mensagemAcesso}</Text> : null}
                    </View>

                    <View style={styles.cartao}>
                        <Text style={styles.titulo}>Novo encontro em {turmaSelecionada.nome}</Text>
                        <TextInput
                            accessibilityLabel="Data do encontro"
                            placeholder="Data (AAAA-MM-DD)"
                            value={dataEncontro}
                            onChangeText={setDataEncontro}
                            editable={!ocupado}
                            style={styles.campo}
                        />
                        <TextInput
                            accessibilityLabel="Horário de início"
                            placeholder="Início (HH:mm)"
                            value={inicioEncontro}
                            onChangeText={setInicioEncontro}
                            editable={!ocupado}
                            style={styles.campo}
                        />
                        <TextInput
                            accessibilityLabel="Horário de fim"
                            placeholder="Fim (HH:mm)"
                            value={fimEncontro}
                            onChangeText={setFimEncontro}
                            editable={!ocupado}
                            style={styles.campo}
                        />
                        <Button title={acao === 'encontro' ? 'Salvando…' : 'Salvar encontro'} disabled={ocupado} onPress={salvarEncontro} />
                        {mensagemEncontro ? <Text accessibilityLiveRegion="polite">{mensagemEncontro}</Text> : null}
                    </View>
                </>
            ) : null}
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
        gap: 14,
    },
    cartao: {
        width: '100%',
        maxWidth: 880,
        alignSelf: 'center',
        backgroundColor: '#fff',
        borderWidth: 1,
        borderColor: '#dbe5f2',
        borderRadius: 18,
        padding: 16,
        gap: 12,
    },
    secao: {
        gap: 8,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: '#dbe5f2',
    },
    titulo: {
        color: '#172f4e',
        fontSize: 20,
        fontWeight: '700',
    },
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
    mensagemMatricula: {
        minHeight: 22,
        color: '#486078',
    },
});