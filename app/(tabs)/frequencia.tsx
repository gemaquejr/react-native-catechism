import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

type Turma = { id: string; nome: string };
type Aluno = { id: string; nome: string };
type RegistroAluno = Aluno & { presente: boolean };
type TotalEncontro = {
    presentes: number;
    matriculados: number | null;
    alunos: RegistroAluno[] | null;
};

type Encontro = { id: string; data: string; inicio_em_minutos: number; fim_em_minutos: number; ultimo_do_ano: boolean };

const diasDaSemana = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const formatoMes = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
const formatoDia = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long' });

function dataIso(data: Date) {
    const mes = String(data.getMonth() + 1).padStart(2, '0');
    const dia = String(data.getDate()).padStart(2, '0');
    return `${data.getFullYear()}-${mes}-${dia}`;
}

function horario(minutos: number) {
    return `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;
}

export default function FrequenciaScreen() {
    const [turmas, setTurmas] = useState<Turma[] | null>(null);
    const [turmaId, setTurmaId] = useState<string | null>(null);
    const [mes, setMes] = useState(() => new Date());
    const [diaSelecionado, setDiaSelecionado] = useState(() => new Date().getDate());
    const [erroTurmas, setErroTurmas] = useState(false);
    const [mesCarregado, setMesCarregado] = useState<{
        chave: string;
        encontros: Encontro[];
        erro?: boolean;
    } | null>(null);
    const [resumo, setResumo] = useState<{
        chave: string;
        totais: Record<string, TotalEncontro>;
        erro?: boolean;
    } | null>(null);

    const ano = mes.getFullYear();
    const indiceMes = mes.getMonth();
    const primeiroDia = new Date(ano, indiceMes, 1);
    const inicio = dataIso(primeiroDia);
    const limite = dataIso(new Date(ano, indiceMes + 1, 1));
    const diasNoMes = new Date(ano, indiceMes + 1, 0).getDate();
    const dataSelecionada = new Date(ano, indiceMes, diaSelecionado);
    const diaIso = dataIso(dataSelecionada);
    const chaveMes = `${turmaId}/${inicio}`;
    const calendario = mesCarregado?.chave === chaveMes ? mesCarregado : null;
    const encontrosDoDia = calendario?.encontros.filter((encontro) => encontro.data === diaIso);
    const idsDoDia = encontrosDoDia?.map((encontro) => encontro.id).join(',') ?? '';
    const chaveDia = `${chaveMes}/${diaIso}/${idsDoDia}`;

    useFocusEffect(useCallback(() => {
        let ativo = true;
        setErroTurmas(false);
        setTurmas(null);

        async function carregarTurmas() {
            const { data, error } = await supabase.from('turmas').select('id, nome').order('nome');
            if (error) throw error;
            if (!ativo) return;

            const lista = data ?? [];
            setTurmas(lista);
            setTurmaId((atual) => lista.some((turma) => turma.id === atual) ? atual : lista[0]?.id ?? null);
        }

        void carregarTurmas().catch(() => {
            if (ativo) setErroTurmas(true);
        });

        return () => { ativo = false; };
    }, []));

    useFocusEffect(useCallback(() => {
        if (!turmaId) return;
        let ativo = true;
        setMesCarregado(null);

        async function carregarMes(id: string) {
            const { data, error } = await supabase
                .from('encontros')
                .select('id, data, inicio_em_minutos, fim_em_minutos, ultimo_do_ano')
                .eq('turma_id', id)
                .gte('data', inicio)
                .lt('data', limite)
                .order('data')
                .order('inicio_em_minutos');

            if (error) throw error;
            if (ativo) setMesCarregado({ chave: chaveMes, encontros: data ?? [] });
        }

        void carregarMes(turmaId).catch(() => {
            if (ativo) setMesCarregado({ chave: chaveMes, encontros: [], erro: true });
        });

        return () => { ativo = false; };
    }, [chaveMes, inicio, limite, turmaId]));

    useFocusEffect(useCallback(() => {
        if (!idsDoDia) return;
        let ativo = true;
        setResumo(null);

        async function carregarPresencas() {
            const totais = await Promise.all(idsDoDia.split(',').map(async (id) => {
                const { data: finalizada, error: erroFinalizacao } = await supabase
                    .from('chamadas_finalizadas')
                    .select('total_presentes, total_matriculados, lista_alunos')
                    .eq('encontro_id', id)
                    .maybeSingle();

                if (erroFinalizacao) throw erroFinalizacao;
                if (finalizada) {
                    return [id, { presentes: finalizada.total_presentes, matriculados: finalizada.total_matriculados, alunos: finalizada.lista_alunos }] as const;
                }

                const { count, error } = await supabase
                    .from('presencas')
                    .select('aluno_id', { count: 'exact', head: true })
                    .eq('encontro_id', id);

                if (error) throw error;
                if (count === null) throw new Error('Contagem indisponível.');
                return [id, { presentes: count, matriculados: null, alunos: null }] as const;
            }));

            if (ativo) setResumo({ chave: chaveDia, totais: Object.fromEntries(totais) });
        }

        void carregarPresencas().catch(() => {
            if (ativo) setResumo({ chave: chaveDia, totais: {}, erro: true });
        });

        return () => { ativo = false; };
    }, [chaveDia, idsDoDia]));

    function mudarMes(delta: number) {
        setMes((atual) => new Date(atual.getFullYear(), atual.getMonth() + delta, 1));
        setDiaSelecionado(1);
    }

    const resumoDoDia = resumo?.chave === chaveDia ? resumo : null;
    const diasComEncontro = new Set(calendario?.encontros.map((encontro) => encontro.data));

    return (
        <ScrollView style={styles.tela} contentContainerStyle={styles.conteudo}>
            <View style={styles.painel}>
                <View style={styles.capa}>
                    <Text accessibilityRole="header" style={styles.tituloCapa}>Frequência</Text>
                </View>

                <View style={styles.cartao}>
                    <Text accessibilityRole="header" style={styles.titulo}>Turma</Text>
                    {erroTurmas ? <Text style={styles.erro}>Não foi possível carregar as turmas.</Text> : null}
                    {!erroTurmas && turmas === null ? <Text style={styles.texto}>Carregando turmas…</Text> : null}
                    {turmas?.length === 0 ? <Text style={styles.texto}>Nenhuma turma disponível.</Text> : null}
                    <View style={styles.opcoes}>
                        {turmas?.map((turma) => (
                            <Pressable
                                key={turma.id}
                                accessibilityRole="button"
                                accessibilityState={{ selected: turmaId === turma.id }}
                                onPress={() => setTurmaId(turma.id)}
                                style={[styles.turma, turmaId === turma.id && styles.selecionado]}
                            >
                                <Text style={styles.tituloCurto}>{turma.nome}</Text>
                            </Pressable>
                        ))}
                    </View>
                </View>

                {turmas?.some((turma) => turma.id === turmaId) ? (
                    <>
                        <View style={styles.calendario}>
                            <View style={styles.navegacao}>
                                <Pressable accessibilityRole="button" accessibilityLabel="Mês anterior" onPress={() => mudarMes(-1)} style={styles.seta}>
                                    <Ionicons name="chevron-back" color="#fff" size={24} />
                                </Pressable>
                                <Text accessibilityRole="header" style={styles.mes}>{formatoMes.format(primeiroDia)}</Text>
                                <Pressable accessibilityRole="button" accessibilityLabel="Próximo mês" onPress={() => mudarMes(1)} style={styles.seta}>
                                    <Ionicons name="chevron-forward" color="#fff" size={24} />
                                </Pressable>
                            </View>
                            <View style={styles.grade}>
                                {diasDaSemana.map((dia) => (
                                    <View key={dia} style={styles.celula}>
                                        <Text style={styles.tituloCurto}>{dia}</Text>
                                    </View>
                                ))}
                                {Array.from({ length: primeiroDia.getDay() }, (_, indice) => (
                                    <View key={`vazio-${indice}`} style={styles.celula} />
                                ))}
                                {Array.from({ length: diasNoMes }, (_, indice) => {
                                    const dia = indice + 1;
                                    const data = new Date(ano, indiceMes, dia);
                                    const temEncontro = diasComEncontro.has(dataIso(data));

                                    return (
                                        <Pressable
                                            key={dia}
                                            accessibilityRole="button"
                                            accessibilityLabel={`${formatoDia.format(data)}${temEncontro ? ', com encontro' : ''}`}
                                            accessibilityState={{ selected: dia === diaSelecionado }}
                                            onPress={() => setDiaSelecionado(dia)}
                                            style={styles.celula}
                                        >
                                            <View style={[styles.numero, dia === diaSelecionado && styles.selecionado]}>
                                                <Text style={styles.tituloCurto}>{dia}</Text>
                                                {temEncontro ? <View style={styles.marcador} /> : null}
                                            </View>
                                        </Pressable>
                                    );
                                })}
                            </View>
                            <Text style={styles.legenda}>● Dia com encontro</Text>
                        </View>

                        <View style={styles.cartao}>
                            <Text accessibilityRole="header" style={styles.titulo}>{formatoDia.format(dataSelecionada)}</Text>
                            {calendario?.erro ? (
                                <Text style={styles.erro}>Não foi possível carregar os encontros.</Text>
                            ) : !encontrosDoDia ? (
                                <Text style={styles.texto}>Carregando encontros…</Text>
                            ) : encontrosDoDia.length === 0 ? (
                                <Text style={styles.texto}>Nenhum encontro nesta data.</Text>
                            ) : (
                                <>
                                    {encontrosDoDia.map((encontro) => {
                                        const total = resumoDoDia?.totais[encontro.id];

                                        return (
                                            <View key={encontro.id} style={styles.encontro}>
                                                <Text style={styles.tituloCurto}>
                                                    {horario(encontro.inicio_em_minutos)}–{horario(encontro.fim_em_minutos)}
                                                </Text>
                                                {encontro.ultimo_do_ano ? (
                                                    <Text style={styles.tituloCurto}>
                                                        {total && total.matriculados !== null
                                                            ? `Último encontro de ${ano} · Chamada finalizada`
                                                            : `Último encontro de ${ano} · Programado`}
                                                    </Text>
                                                ) : null}
                                                {total ? (
                                                    <>
                                                        <Text style={styles.texto}>Presenças registradas: {total.presentes}</Text>
                                                        {total.matriculados === null ? (
                                                            <Text style={styles.texto}>Chamada em aberto</Text>
                                                        ) : (
                                                            <Text style={styles.texto}>
                                                                Faltas: {total.matriculados - total.presentes}
                                                                {total.matriculados > 0
                                                                    ? ` · Frequência: ${Math.round(total.presentes / total.matriculados * 100)}%`
                                                                    : ' · Sem alunos matriculados'}
                                                            </Text>
                                                        )}
                                                        {total.alunos ? <ListaChamada alunos={total.alunos} /> : null}
                                                        {total.matriculados !== null && total.alunos === null ? (
                                                            <Text style={styles.texto}>
                                                                Esta chamada foi finalizada antes do registro dos nomes.
                                                            </Text>
                                                        ) : null}
                                                    </>
                                                ) : null}
                                            </View>
                                        );
                                    })}
                                    {resumoDoDia?.erro ? (
                                        <Text style={styles.erro}>Não foi possível carregar as presenças.</Text>
                                    ) : !resumoDoDia ? (
                                        <Text style={styles.texto}>Carregando presenças…</Text>
                                    ) : null}
                                </>
                            )}
                        </View>
                        {turmaId ? <SelecaoHistorico key={turmaId + '/' + ano} turmaId={turmaId} ano={ano} /> : null}
                    </>
                ) : null}
            </View>
        </ScrollView>
    );
}

function ListaChamada({ alunos }: { alunos: RegistroAluno[] }) {
    return (
        <>
            {[true, false].map((presente) => {
                const lista = alunos.filter((aluno) => aluno.presente === presente);
                return (
                    <View key={String(presente)} style={styles.grupoChamada}>
                        <Text accessibilityRole="header" style={styles.tituloCurto}>
                            {presente ? 'Presentes' : 'Faltaram'} ({lista.length})
                        </Text>
                        {lista.length === 0 ? <Text style={styles.texto}>Nenhum aluno.</Text> : (
                            lista.map((aluno) => <Text key={aluno.id} style={styles.texto}>{aluno.nome}</Text>)
                        )}
                    </View>
                );
            })}
        </>
    );
}

function SelecaoHistorico({ turmaId, ano }: { turmaId: string; ano: number }) {
    const [aberto, setAberto] = useState(false);
    const [alunos, setAlunos] = useState<Aluno[] | null>(null);
    const [erro, setErro] = useState(false);
    const [selecionado, setSelecionado] = useState<Aluno | null>(null);

    useFocusEffect(useCallback(() => {
        if (!aberto) return;
        let ativo = true;
        setAlunos(null);
        setErro(false);

        async function carregar() {
            const { data, error } = await supabase.rpc('listar_alunos_frequencia', {
                p_turma_id: turmaId,
                p_inicio: dataIso(new Date(ano, 0, 1)),
                p_fim_exclusivo: dataIso(new Date(ano + 1, 0, 1)),
            });

            if (error) throw error;
            if (ativo) setAlunos(data ?? []);
        }

        void carregar().catch(() => {
            if (ativo) setErro(true);
        });

        return () => { ativo = false; };
    }, [aberto, ano, turmaId]));

    return (
        <View style={styles.cartao}>
            <Text accessibilityRole="header" style={styles.titulo}>Histórico anual · {ano}</Text>
            <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: aberto }}
                onPress={() => setAberto((atual) => !atual)}
                style={styles.linhaHistorico}
            >
                <Text style={styles.tituloCurto}>{aberto ? 'Fechar lista de alunos' : 'Selecionar aluno'}</Text>
                <Ionicons name={aberto ? 'chevron-up' : 'chevron-down'} size={18} color="#146283" accessible={false} />
            </Pressable>
            {aberto ? (
                erro ? <Text style={styles.erro}>Não foi possível carregar os alunos.</Text>
                    : alunos === null ? <Text style={styles.texto}>Carregando alunos…</Text>
                        : alunos.length === 0 ? <Text style={styles.texto}>Nenhum registro nominal neste ano.</Text>
                            : alunos.map((aluno) => (
                                <Pressable key={aluno.id} accessibilityRole="button" onPress={() => setSelecionado(aluno)} style={styles.linhaHistorico}>
                                    <Text style={[styles.tituloCurto, styles.nomeHistorico]}>{aluno.nome}</Text>
                                    <Ionicons name="chevron-forward" size={18} color="#146283" accessible={false} />
                                </Pressable>
                            ))
            ) : null}
            {selecionado ? (
                <HistoricoAluno aluno={selecionado} turmaId={turmaId} ano={ano} fechar={() => setSelecionado(null)} />
            ) : null}
        </View>
    );
}

type RegistroHistorico = Omit<Encontro, 'id' | 'ultimo_do_ano'> & { encontro_id: string; presente: boolean };

function HistoricoAluno({ aluno, turmaId, ano, fechar }: {
    aluno: Aluno;
    turmaId: string;
    ano: number;
    fechar: () => void;
}) {
    const [registros, setRegistros] = useState<RegistroHistorico[] | null>(null);
    const [erro, setErro] = useState(false);

    useEffect(() => {
        let ativo = true;

        async function carregar() {
            const { data, error } = await supabase.rpc('listar_frequencia_aluno', {
                p_turma_id: turmaId,
                p_aluno_id: aluno.id,
                p_inicio: dataIso(new Date(ano, 0, 1)),
                p_fim_exclusivo: dataIso(new Date(ano + 1, 0, 1)),
            });

            if (error) throw error;
            if (ativo) setRegistros(data ?? []);
        }

        void carregar().catch(() => {
            if (ativo) setErro(true);
        });

        return () => { ativo = false; };
    }, [aluno.id, ano, turmaId]);

    const presentes = registros?.filter((registro) => registro.presente).length ?? 0;

    return (
        <Modal transparent animationType="fade" onRequestClose={fechar}>
            <View style={styles.fundoHistorico}>
                <View style={styles.modalHistorico} accessibilityViewIsModal>
                    <View style={styles.cabecalhoHistorico}>
                        <View style={styles.tituloHistorico}>
                            <Text accessibilityRole="header" style={styles.titulo}>{aluno.nome}</Text>
                            <Text style={styles.texto}>Histórico de {ano}</Text>
                        </View>
                        <Pressable accessibilityRole="button" onPress={fechar} style={styles.turma}>
                            <Text style={styles.tituloCurto}>Fechar</Text>
                        </Pressable>
                    </View>

                    {erro ? (
                        <Text style={styles.erro}>Não foi possível carregar o histórico.</Text>
                    ) : registros === null ? (
                        <Text style={styles.texto}>Carregando histórico…</Text>
                    ) : registros.length === 0 ? (
                        <Text style={styles.texto}>Nenhum registro nominal neste ano.</Text>
                    ) : (
                        <>
                            <Text style={styles.tituloCurto}>
                                {presentes} presenças · {registros.length - presentes} faltas · {Math.round(presentes / registros.length * 100)}%
                            </Text>
                            <ScrollView style={styles.listaHistorico} contentContainerStyle={styles.itensHistorico}>
                                {registros.map((registro) => (
                                    <View key={registro.encontro_id} style={styles.encontro}>
                                        <Text style={styles.tituloCurto}>
                                            {registro.data.split('-').reverse().join('/')} · {horario(registro.inicio_em_minutos)}–{horario(registro.fim_em_minutos)}
                                        </Text>
                                        <Text style={styles.texto}>{registro.presente ? 'Presente' : 'Faltou'}</Text>
                                    </View>
                                ))}
                            </ScrollView>
                        </>
                    )}
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    grupoChamada: { gap: 4, paddingTop: 8 },
    linhaHistorico: { minHeight: 44, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, borderRadius: 8, backgroundColor: '#edf3fa' },
    nomeHistorico: { flexShrink: 1 },
    fundoHistorico: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 16, backgroundColor: '#172f4e99' },
    modalHistorico: { width: '100%', maxWidth: 520, maxHeight: '90%', backgroundColor: '#fff', borderRadius: 18, padding: 16, gap: 12 },
    cabecalhoHistorico: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    tituloHistorico: { flex: 1, gap: 4 },
    listaHistorico: { flexGrow: 0, flexShrink: 1 },
    itensHistorico: { gap: 8 },
    tela: { flex: 1, backgroundColor: '#edf3fa' },
    conteudo: { padding: 16 },
    painel: { width: '100%', maxWidth: 640, alignSelf: 'center', gap: 14 },
    capa: { backgroundColor: '#146283', padding: 20, borderRadius: 20 },
    tituloCapa: { color: '#fff', fontSize: 28, fontWeight: '700' },
    cartao: { backgroundColor: '#fff', borderRadius: 18, borderWidth: 1, borderColor: '#dbe5f2', padding: 16, gap: 8 },
    titulo: { color: '#172f4e', fontSize: 20, fontWeight: '700' },
    tituloCurto: { color: '#172f4e', fontWeight: '700' },
    texto: { color: '#486078' },
    erro: { color: '#a02231' },
    opcoes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    turma: { minHeight: 48, justifyContent: 'center', borderRadius: 12, backgroundColor: '#f7faff', paddingHorizontal: 12 },
    selecionado: { backgroundColor: '#d9edfa' },
    calendario: { backgroundColor: '#fff', borderRadius: 18, borderWidth: 1, borderColor: '#dbe5f2', overflow: 'hidden' },
    navegacao: { backgroundColor: '#233e61', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    seta: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    mes: { color: '#fff', fontSize: 17, fontWeight: '700', textAlign: 'center', flex: 1 },
    grade: { flexDirection: 'row', flexWrap: 'wrap' },
    celula: { width: '14.2857%', minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    numero: { width: '100%', maxWidth: 42, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
    marcador: { position: 'absolute', bottom: 4, width: 5, height: 5, borderRadius: 3, backgroundColor: '#146283' },
    legenda: { color: '#146283', paddingHorizontal: 16, paddingBottom: 14, paddingTop: 4 },
    encontro: { backgroundColor: '#f7faff', borderRadius: 10, padding: 12, gap: 4 },
});