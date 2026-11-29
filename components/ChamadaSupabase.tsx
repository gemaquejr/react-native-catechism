import { supabase } from '@/lib/supabase';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

type Turma = { id: string; nome: string };
type Aluno = { id: string; nome: string };

type Encontro = {
    id: string;
    data: string;
    inicio_em_minutos: number;
    fim_em_minutos: number;
};

type DadosDaTurma = {
    turmaId: string;
    encontros: Encontro[];
    alunos: Aluno[];
};

function formatarHorario(minutos: number) {
    const hora = String(Math.floor(minutos / 60)).padStart(2, '0');
    const minuto = String(minutos % 60).padStart(2, '0');
    return `${hora}:${minuto}`;
}

export function ChamadaSupabase({ usuario }: { usuario: string }) {
    const [escolhendoTurma, setEscolhendoTurma] = useState(false);
    const [mostrandoChamada, setMostrandoChamada] = useState(false);
    const [turmas, setTurmas] = useState<Turma[] | null>(null);
    const [turmaId, setTurmaId] = useState<string | null>(null);
    const [dados, setDados] = useState<DadosDaTurma | null>(null);
    const [erroTurmas, setErroTurmas] = useState('');
    const [erroDados, setErroDados] = useState('');
    const [encontroId, setEncontroId] = useState<string | null>(null);
    const [presencas, setPresencas] = useState<{
        encontroId: string;
        revisao: number;
        alunosIds: string[];
        finalizada: { total_presentes: number; total_matriculados: number } | null;
    } | null>(null);
    const [erroPresencas, setErroPresencas] = useState('');
    const [mensagemPresenca, setMensagemPresenca] = useState('');
    const [salvandoPresenca, setSalvandoPresenca] = useState(false);
    const [revisaoPresencas, setRevisaoPresencas] = useState(0);
    const gravandoPresenca = useRef(false);
    const [confirmarEncontroId, setConfirmarEncontroId] = useState<string | null>(null);

    useFocusEffect(
        useCallback(() => {
            let ativo = true;
            setErroTurmas('');

            async function carregarTurmas() {
                const { data, error } = await supabase
                    .from('turmas')
                    .select('id, nome')
                    .order('nome');

                if (!ativo) return;
                if (error) throw error;

                const lista = data ?? [];
                setTurmas(lista);
                setTurmaId((atual) =>
                    lista.some((turma) => turma.id === atual) ? atual : null,
                );
            }

            void carregarTurmas().catch(() => {
                if (ativo) {
                    setTurmas(null);
                    setTurmaId(null);
                    setErroTurmas('Não foi possível carregar as turmas.');
                }
            });

            return () => {
                ativo = false;
            };
        }, []),
    );

    useFocusEffect(
        useCallback(() => {
            if (!turmaId) return;

            const id = turmaId;
            let ativo = true;
            setDados(null);
            setErroDados('');

            async function carregarDadosDaTurma() {
                const [encontros, matriculas] = await Promise.all([
                    supabase
                        .from('encontros')
                        .select('id, data, inicio_em_minutos, fim_em_minutos')
                        .eq('turma_id', id)
                        .order('data')
                        .order('inicio_em_minutos'),
                    supabase.from('matriculas').select('aluno_id').eq('turma_id', id),
                ]);

                if (encontros.error) throw encontros.error;
                if (matriculas.error) throw matriculas.error;
                if (!ativo) return;

                const ids = (matriculas.data ?? []).map((item) => item.aluno_id);
                let alunos: Aluno[] = [];

                if (ids.length > 0) {
                    const { data, error } = await supabase
                        .from('alunos')
                        .select('id, nome')
                        .in('id', ids)
                        .order('nome');

                    if (error) throw error;
                    alunos = data ?? [];
                }

                if (ativo) {
                    setDados({ turmaId: id, encontros: encontros.data ?? [], alunos });
                }
            }

            void carregarDadosDaTurma().catch(() => {
                if (ativo) {
                    setErroDados('Não foi possível carregar os encontros e os alunos.');
                }
            });

            return () => {
                ativo = false;
            };
        }, [turmaId]),
    );

    const dadosDaTurma = dados?.turmaId === turmaId ? dados : null;

    const encontroSelecionado = dadosDaTurma?.encontros.find(
        (encontro) => encontro.id === encontroId,
    );
    const encontroSelecionadoId = encontroSelecionado?.id;
    const presencasDoEncontro =
        presencas &&
            presencas.encontroId === encontroSelecionadoId &&
            presencas.revisao === revisaoPresencas
            ? presencas
            : null;

    useFocusEffect(
        useCallback(() => {
            if (!encontroSelecionadoId) return;

            const id = encontroSelecionadoId;
            let ativo = true;
            setPresencas(null);
            setErroPresencas('');

            async function carregarPresencas() {
                try {
                    const { data: finalizada, error: erroFinalizacao } = await supabase
                        .from('chamadas_finalizadas')
                        .select('total_presentes, total_matriculados')
                        .eq('encontro_id', id)
                        .maybeSingle();
                    if (erroFinalizacao) throw erroFinalizacao;

                    const { data, error } = finalizada
                        ? { data: [], error: null }
                        : await supabase.from('presencas').select('aluno_id').eq('encontro_id', id);
                    if (error) throw error;

                    if (ativo) {
                        setPresencas({
                            encontroId: id,
                            revisao: revisaoPresencas,
                            finalizada,
                            alunosIds: (data ?? []).map((item) => item.aluno_id),
                        });
                    }
                } catch {
                    if (ativo) setErroPresencas('Não foi possível carregar as presenças.');
                }
            }

            void carregarPresencas();

            return () => {
                ativo = false;
            };
        }, [encontroSelecionadoId, revisaoPresencas]),
    );

    async function alternarPresenca(alunoId: string) {
        if (!encontroSelecionadoId || !presencasDoEncontro || presencasDoEncontro.finalizada || gravandoPresenca.current) {
            return;
        }

        const id = encontroSelecionadoId;
        const presente = !presencasDoEncontro.alunosIds.includes(alunoId);

        gravandoPresenca.current = true;
        setSalvandoPresenca(true);
        setMensagemPresenca('');

        try {
            const { error } = await supabase.rpc('definir_presenca', {
                p_encontro_id: id,
                p_aluno_id: alunoId,
                p_presente: presente,
            });

            if (error?.code === '55000') {
                setRevisaoPresencas((atual) => atual + 1);
                setMensagemPresenca('Esta chamada já foi finalizada.');
                return;
            }

            if (error) {
                setMensagemPresenca(
                    error.code === '23P01'
                        ? 'O aluno já tem presença em outra turma em um horário sobreposto.'
                        : error.code === '42501'
                            ? 'Sua conta não pode registrar esta presença.'
                            : 'Não foi possível salvar a presença. Tente novamente.',
                );
                return;
            }

            setRevisaoPresencas((atual) => atual + 1);
        } catch {
            setMensagemPresenca('Não foi possível salvar a presença. Tente novamente.');
        } finally {
            gravandoPresenca.current = false;
            setSalvandoPresenca(false);
        }
    }

    async function finalizarChamada() {
        if (!encontroSelecionadoId || !presencasDoEncontro || presencasDoEncontro.finalizada || gravandoPresenca.current) return;

        gravandoPresenca.current = true;
        setSalvandoPresenca(true);
        setMensagemPresenca('');

        try {
            const { error } = await supabase.rpc('finalizar_chamada', {
                p_encontro_id: encontroSelecionadoId,
            });
            if (error) throw error;

            setConfirmarEncontroId(null);
            setRevisaoPresencas((atual) => atual + 1);
        } catch {
            setMensagemPresenca('Não foi possível finalizar a chamada. Tente novamente.');
        } finally {
            gravandoPresenca.current = false;
            setSalvandoPresenca(false);
        }
    }

    const turmaSelecionada = turmas?.find((turma) => turma.id === turmaId);
    const agora = new Date();
    const mes = String(agora.getMonth() + 1).padStart(2, '0');
    const dia = String(agora.getDate()).padStart(2, '0');
    const hoje = `${agora.getFullYear()}-${mes}-${dia}`;
    const encontrosDeHoje = dadosDaTurma?.encontros.filter((encontro) => encontro.data === hoje) ?? [];
    const proximoEncontro = dadosDaTurma?.encontros.find((encontro) => encontro.data > hoje);

    function abrirChamada(id: string | null) {
        setConfirmarEncontroId(null);
        setEncontroId(id);
        setMensagemPresenca('');
        setMostrandoChamada(true);
    }

    return (
        <View style={styles.paineis}>
            <View style={styles.capa}>
                {usuario ? <Text style={styles.textoCapa}>{usuario}</Text> : null}
                <Text accessibilityRole="header" style={styles.tituloCapa}>
                    {turmaSelecionada?.nome ?? 'Minhas turmas'}
                </Text>
                {turmaSelecionada ? (
                    <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ expanded: escolhendoTurma }}
                        disabled={salvandoPresenca}
                        onPress={() => setEscolhendoTurma((atual) => !atual)}
                        style={styles.acaoCapa}
                    >
                        <Text style={styles.textoCapa}>{escolhendoTurma ? 'Fechar seleção' : 'Trocar turma'}</Text>
                    </Pressable>
                ) : null}
            </View>

            {(!turmaSelecionada || escolhendoTurma) ? (
                <View style={styles.cartao}>
                    <Text accessibilityRole="header" style={styles.titulo}>Turma</Text>

                    {erroTurmas ? (
                        <Text style={styles.erro}>{erroTurmas}</Text>
                    ) : turmas === null ? (
                        <Text style={styles.auxiliar}>Carregando turmas…</Text>
                    ) : turmas.length === 0 ? (
                        <Text style={styles.auxiliar}>Nenhuma turma disponível.</Text>
                    ) : (
                        <View style={styles.opcoes}>
                            {turmas.map((turma) => {
                                const selecionada = turma.id === turmaId;

                                return (
                                    <Pressable
                                        key={turma.id}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: selecionada, disabled: salvandoPresenca }}
                                        disabled={salvandoPresenca}
                                        onPress={() => {
                                            setEscolhendoTurma(false);
                                            if (selecionada) return;
                                            setMostrandoChamada(false);
                                            setErroDados('');
                                            setTurmaId(turma.id);
                                            setEncontroId(null);
                                            setMensagemPresenca('');
                                        }}
                                        style={({ pressed }) => [
                                            styles.opcao,
                                            selecionada && styles.selecionada,
                                            pressed && styles.pressionado,
                                        ]}
                                    >
                                        <Text style={styles.rotulo}>{turma.nome}</Text>
                                    </Pressable>
                                );
                            })}
                        </View>
                    )}

                </View>
            ) : null}

            {turmaId && erroDados ? <Text style={styles.erro}>{erroDados}</Text> : null}
            {turmaId && !erroDados && !dadosDaTurma ? (
                <Text style={styles.auxiliar}>Carregando dados da turma…</Text>
            ) : null}

            {dadosDaTurma && !mostrandoChamada ? (
                <>
                    <View style={styles.cartao}>
                        <Text accessibilityRole="header" style={styles.titulo}>Resumo da turma</Text>
                        <View style={styles.opcoes}>
                            <Text style={styles.contador}>{dadosDaTurma.alunos.length} alunos matriculados</Text>
                            <Text style={styles.contador}>{dadosDaTurma.encontros.length} encontros cadastrados</Text>
                        </View>
                    </View>
                    <View style={styles.cartao}>
                        <Text accessibilityRole="header" style={styles.titulo}>Encontros de hoje</Text>
                        {encontrosDeHoje.length ? encontrosDeHoje.map((encontro) => (
                            <Pressable
                                key={encontro.id}
                                accessibilityRole="button"
                                onPress={() => abrirChamada(encontro.id)}
                                style={styles.opcao}
                            >
                                <Text style={styles.rotulo}>
                                    Fazer chamada · {formatarHorario(encontro.inicio_em_minutos)}–{formatarHorario(encontro.fim_em_minutos)}
                                </Text>
                            </Pressable>
                        )) : <Text style={styles.auxiliar}>Nenhum encontro marcado para hoje.</Text>}
                        {proximoEncontro ? (
                            <Text style={styles.auxiliar}>
                                Próximo encontro: {proximoEncontro.data.split('-').reverse().join('/')} às {formatarHorario(proximoEncontro.inicio_em_minutos)}
                            </Text>
                        ) : null}
                        {dadosDaTurma.encontros.length ? (
                            <Pressable
                                accessibilityRole="button"
                                onPress={() => abrirChamada(null)}
                                style={styles.atualizar}
                            >
                                <Text style={styles.link}>Ver todos os encontros</Text>
                            </Pressable>
                        ) : null}
                    </View>
                </>
            ) : null}

            {dadosDaTurma && mostrandoChamada ? (
                <>
                    <Pressable
                        accessibilityRole="button"
                        disabled={salvandoPresenca}
                        onPress={() => {
                            setMostrandoChamada(false);
                            setEncontroId(null);
                        }}
                        style={styles.atualizar}
                    >
                        <Text style={styles.link}>Voltar ao início da turma</Text>
                    </Pressable>
                    <View style={styles.cartao}>
                        <Text accessibilityRole="header" style={styles.titulo}>Encontros</Text>

                        {dadosDaTurma.encontros.length === 0 ? (
                            <Text style={styles.auxiliar}>Nenhum encontro cadastrado.</Text>
                        ) : (
                            <View style={styles.opcoes}>
                                {dadosDaTurma.encontros.map((encontro) => {
                                    const selecionado = encontro.id === encontroId;

                                    return (
                                        <Pressable
                                            key={encontro.id}
                                            accessibilityRole="button"
                                            accessibilityState={{ selected: selecionado, disabled: salvandoPresenca }}
                                            disabled={salvandoPresenca}
                                            onPress={() => {
                                                setConfirmarEncontroId(null);
                                                setEncontroId(encontro.id);
                                                setMensagemPresenca('');
                                            }}
                                            style={({ pressed }) => [
                                                styles.opcao,
                                                selecionado && styles.selecionada,
                                                pressed && styles.pressionado,
                                            ]}
                                        >
                                            <Text style={styles.rotulo}>
                                                {encontro.data.split('-').reverse().join('/')}
                                            </Text>
                                            <Text style={styles.auxiliar}>
                                                {formatarHorario(encontro.inicio_em_minutos)}–{formatarHorario(encontro.fim_em_minutos)}
                                            </Text>
                                        </Pressable>
                                    );
                                })}
                            </View>
                        )}
                    </View>

                    <View style={styles.cartao}>
                        <View style={styles.resumo}>
                            <Text accessibilityRole="header" style={styles.titulo}>
                                Alunos matriculados
                            </Text>
                            {presencasDoEncontro ? (
                                <Text accessibilityLiveRegion="polite" style={styles.contador}>
                                    Presentes: {presencasDoEncontro.finalizada?.total_presentes ?? presencasDoEncontro.alunosIds.length}
                                </Text>
                            ) : null}
                        </View>

                        {mensagemPresenca ? (
                            <Text accessibilityLiveRegion="polite" style={styles.erro}>
                                {mensagemPresenca}
                            </Text>
                        ) : null}

                        {encontroSelecionado ? (
                            <>
                                <Pressable
                                    accessibilityRole="button"
                                    disabled={salvandoPresenca}
                                    onPress={() => {
                                        setMensagemPresenca('');
                                        setRevisaoPresencas((atual) => atual + 1);
                                    }}
                                    style={({ pressed }) => [
                                        styles.atualizar,
                                        pressed && styles.pressionado,
                                    ]}
                                >
                                    <Text style={styles.link}>Atualizar presenças</Text>
                                </Pressable>
                                {erroPresencas ? <Text style={styles.erro}>{erroPresencas}</Text> : null}
                                {!erroPresencas && !presencasDoEncontro ? (
                                    <Text style={styles.auxiliar}>Carregando presenças…</Text>
                                ) : null}
                            </>
                        ) : (
                            <Text style={styles.auxiliar}>Selecione um encontro para fazer a chamada.</Text>
                        )}

                        {presencasDoEncontro?.finalizada ? (
                            <Text accessibilityLiveRegion="polite" style={styles.auxiliar}>
                                Chamada finalizada · Faltas: {presencasDoEncontro.finalizada.total_matriculados - presencasDoEncontro.finalizada.total_presentes}
                            </Text>
                        ) : dadosDaTurma.alunos.length === 0 ? (
                            <Text style={styles.auxiliar}>Nenhum aluno matriculado.</Text>
                        ) : (
                            dadosDaTurma.alunos.map((aluno) => {
                                const presente = presencasDoEncontro?.alunosIds.includes(aluno.id) ?? false;
                                const desabilitado = !presencasDoEncontro || salvandoPresenca;

                                return (
                                    <Pressable
                                        key={aluno.id}
                                        accessibilityRole="checkbox"
                                        accessibilityLabel={'Presença de ' + aluno.nome}
                                        accessibilityState={{
                                            checked: presencasDoEncontro ? presente : undefined,
                                            disabled: desabilitado,
                                        }}
                                        disabled={desabilitado}
                                        onPress={() => void alternarPresenca(aluno.id)}
                                        style={({ pressed }) => [
                                            styles.aluno,
                                            presente && styles.alunoPresente,
                                            pressed && styles.pressionado,
                                        ]}
                                    >
                                        <Text style={styles.nomeAluno}>{aluno.nome}</Text>
                                        {presencasDoEncontro ? (
                                            <Text style={presente ? styles.presente : styles.auxiliar}>
                                                {presente ? 'Presente' : 'Não marcado'}
                                            </Text>
                                        ) : null}
                                    </Pressable>
                                );
                            })
                        )}
                        {presencasDoEncontro && !presencasDoEncontro.finalizada ? (
                            confirmarEncontroId === encontroSelecionadoId ? (
                                <>
                                    <Text style={styles.auxiliar}>
                                        Os alunos sem presença marcada contarão como faltas. Após confirmar, a chamada ficará fechada para edição.
                                    </Text>
                                    <Pressable accessibilityRole="button" disabled={salvandoPresenca} onPress={() => void finalizarChamada()} style={styles.opcao}>
                                        <Text style={styles.rotulo}>Confirmar finalização</Text>
                                    </Pressable>
                                    <Pressable accessibilityRole="button" disabled={salvandoPresenca} onPress={() => setConfirmarEncontroId(null)} style={styles.atualizar}>
                                        <Text style={styles.link}>Cancelar</Text>
                                    </Pressable>
                                </>
                            ) : (
                                <Pressable accessibilityRole="button" disabled={salvandoPresenca} onPress={() => setConfirmarEncontroId(presencasDoEncontro.encontroId)} style={styles.opcao}>
                                    <Text style={styles.rotulo}>Finalizar chamada</Text>
                                </Pressable>
                            )
                        ) : null}
                    </View>
                </>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    paineis: { gap: 14 },
    capa: { backgroundColor: '#146283', borderRadius: 20, padding: 20, gap: 8 },
    tituloCapa: { color: '#fff', fontSize: 28, fontWeight: '700' },
    textoCapa: { color: '#fff', fontSize: 15, fontWeight: '600' },
    acaoCapa: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: 48 },
    cartao: {
        backgroundColor: '#fff',
        borderWidth: 1,
        borderColor: '#dbe5f2',
        borderRadius: 18,
        padding: 16,
        gap: 12,
    },
    titulo: { color: '#172f4e', fontSize: 20, fontWeight: '700' },
    auxiliar: { color: '#486078', fontSize: 14 },
    erro: {
        color: '#a02231',
        backgroundColor: '#fff1f2',
        padding: 12,
        borderRadius: 10,
    },
    opcoes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    opcao: {
        minHeight: 48,
        maxWidth: '100%',
        justifyContent: 'center',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderWidth: 1,
        borderColor: '#d3dfed',
        borderRadius: 12,
        backgroundColor: '#f7faff',
        gap: 3,
    },
    selecionada: { borderColor: '#275dab', backgroundColor: '#e4efff' },
    rotulo: { color: '#183d6f', fontWeight: '700' },
    resumo: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    contador: {
        color: '#15543c',
        backgroundColor: '#e3f6ec',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 12,
        fontWeight: '700',
    },
    atualizar: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' },
    link: { color: '#2455a0', fontWeight: '700' },
    aluno: {
        minHeight: 52,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#dbe5f2',
    },
    alunoPresente: { backgroundColor: '#ecf9f1', borderColor: '#aedbc3' },
    nomeAluno: { flex: 1, color: '#172f4e', fontWeight: '600' },
    presente: { color: '#15543c', fontWeight: '700' },
    pressionado: { opacity: 0.75 },
});