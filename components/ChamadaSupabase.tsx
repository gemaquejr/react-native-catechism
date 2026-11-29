import { supabase } from '@/lib/supabase';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Button, Text, View } from 'react-native';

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

export function ChamadaSupabase() {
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
    } | null>(null);
    const [erroPresencas, setErroPresencas] = useState('');
    const [mensagemPresenca, setMensagemPresenca] = useState('');
    const [salvandoPresenca, setSalvandoPresenca] = useState(false);
    const [revisaoPresencas, setRevisaoPresencas] = useState(0);
    const gravandoPresenca = useRef(false);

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
                    const { data, error } = await supabase
                        .from('presencas')
                        .select('aluno_id')
                        .eq('encontro_id', id);

                    if (error) throw error;

                    if (ativo) {
                        setPresencas({
                            encontroId: id,
                            revisao: revisaoPresencas,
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
        if (!encontroSelecionadoId || !presencasDoEncontro || gravandoPresenca.current) {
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

    return (
        <View style={{ gap: 8, marginBottom: 16 }}>
            <Text style={{ fontWeight: 'bold' }}>Chamada no Supabase</Text>

            {erroTurmas ? <Text>{erroTurmas}</Text> : null}
            {!erroTurmas && turmas === null ? <Text>Carregando turmas…</Text> : null}
            {turmas?.length === 0 ? <Text>Nenhuma turma disponível.</Text> : null}

            {turmas?.map((turma) => (
                <Button
                    key={turma.id}
                    title={turma.id === turmaId ? `Selecionada: ${turma.nome}` : turma.nome}
                    disabled={salvandoPresenca}
                    onPress={() => {
                        if (turma.id === turmaId) return;
                        setErroDados('');
                        setTurmaId(turma.id);
                        setEncontroId(null);
                        setMensagemPresenca('')
                    }}
                />
            ))}

            {turmaId && erroDados ? <Text>{erroDados}</Text> : null}
            {turmaId && !erroDados && !dadosDaTurma ? <Text>Carregando chamada…</Text> : null}

            {dadosDaTurma ? (
                <>
                    <Text style={{ fontWeight: 'bold' }}>Encontros</Text>
                    {dadosDaTurma.encontros.length === 0 ? <Text>Nenhum encontro cadastrado.</Text> : null}
                    {dadosDaTurma.encontros.map((encontro) => (
                        <Button
                            key={encontro.id}
                            title={`${encontro.id === encontroId ? 'Selecionado: ' : ''}${encontro.data} · ${formatarHorario(encontro.inicio_em_minutos)}–${formatarHorario(encontro.fim_em_minutos)}`}
                            disabled={salvandoPresenca}
                            onPress={() => {
                                setEncontroId(encontro.id);
                                setMensagemPresenca('');
                            }}
                        />
                    ))}

                    <Text style={{ fontWeight: 'bold' }}>Alunos matriculados</Text>

                    {mensagemPresenca ? (
                        <Text accessibilityLiveRegion="polite">{mensagemPresenca}</Text>
                    ) : null}

                    {encontroSelecionado ? (
                        <>
                            <Button
                                title="Atualizar presenças"
                                disabled={salvandoPresenca}
                                onPress={() => {
                                    setMensagemPresenca('');
                                    setRevisaoPresencas((atual) => atual + 1);
                                }}
                            />

                            {erroPresencas ? (
                                <Text>{erroPresencas}</Text>
                            ) : presencasDoEncontro ? (
                                <Text>👥 Presentes: {presencasDoEncontro.alunosIds.length}</Text>
                            ) : (
                                <Text>Carregando presenças…</Text>
                            )}
                        </>
                    ) : (
                        <Text>Selecione um encontro para fazer a chamada.</Text>
                    )}

                    {dadosDaTurma.alunos.length === 0 ? (
                        <Text>Nenhum aluno matriculado.</Text>
                    ) : (
                        dadosDaTurma.alunos.map((aluno) => {
                            const presente = presencasDoEncontro?.alunosIds.includes(aluno.id) ?? false;

                            return (
                                <Button
                                    key={aluno.id}
                                    title={
                                        presencasDoEncontro
                                            ? `${aluno.nome} · ${presente ? 'Presente' : 'Ausente'}`
                                            : aluno.nome
                                    }
                                    disabled={!presencasDoEncontro || salvandoPresenca}
                                    onPress={() => void alternarPresenca(aluno.id)}
                                />
                            );
                        })
                    )}
                </>
            ) : null}
        </View>
    );
}