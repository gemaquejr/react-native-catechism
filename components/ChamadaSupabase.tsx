import { supabase } from '@/lib/supabase';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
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
                    onPress={() => {
                        if (turma.id === turmaId) return;
                        setErroDados('');
                        setTurmaId(turma.id);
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
                        <Text key={encontro.id}>
                            {encontro.data} · {formatarHorario(encontro.inicio_em_minutos)}–{formatarHorario(encontro.fim_em_minutos)}
                        </Text>
                    ))}

                    <Text style={{ fontWeight: 'bold' }}>Alunos matriculados</Text>
                    {dadosDaTurma.alunos.length === 0 ? <Text>Nenhum aluno matriculado.</Text> : null}
                    {dadosDaTurma.alunos.map((aluno) => (
                        <Text key={aluno.id}>{aluno.nome}</Text>
                    ))}
                </>
            ) : null}
        </View>
    );
}