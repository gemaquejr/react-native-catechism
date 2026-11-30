import { AcessoAdminContext } from '@/lib/acessoContext';
import { UsuarioLocalContext } from '@/lib/armazenamentoLocal';
import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useContext, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

type Turma = { id: string; nome: string; dono_id: string | null };
type Aluno = { id: string; nome: string };
type Acao = 'matricular' | 'compartilhar' | 'retirar' | 'encontro';

function horarioEmMinutos(valor: string): number | null {
    const horario = valor.trim();

    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(horario)) return null;

    const [hora, minuto] = horario.split(':').map(Number);
    return hora * 60 + minuto;
}

const diasDaSemana = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const formatoMes = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
const formatoDia = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' });

function lerDataBrasileira(valor: string) {
    const partes = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valor);
    if (!partes) return null;

    const [, diaTexto, mesTexto, anoTexto] = partes;
    const [dia, mes, ano] = [diaTexto, mesTexto, anoTexto].map(Number);
    if (ano < 1000) return null;

    const data = new Date(ano, mes - 1, dia);
    if (data.getFullYear() !== ano || data.getMonth() !== mes - 1 || data.getDate() !== dia) {
        return null;
    }

    return { data, iso: `${anoTexto}-${mesTexto}-${diaTexto}` };
}

function formatarDataBrasileira(data: Date) {
    const dia = String(data.getDate()).padStart(2, '0');
    const mes = String(data.getMonth() + 1).padStart(2, '0');
    return `${dia}/${mes}/${data.getFullYear()}`;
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
    const [ultimoDoAno, setUltimoDoAno] = useState(false);
    const [dataEncontro, setDataEncontro] = useState('');
    const [calendarioAberto, setCalendarioAberto] = useState(false);
    const [mesCalendario, setMesCalendario] = useState(() => new Date());

    function atualizarDataEncontro(texto: string) {
        const digitos = texto.replace(/\D/g, '').slice(0, 8);
        const valor = [digitos.slice(0, 2), digitos.slice(2, 4), digitos.slice(4)]
            .filter(Boolean)
            .join('/');
        setDataEncontro(valor);

        const dataValida = lerDataBrasileira(valor);
        if (dataValida) setMesCalendario(dataValida.data);
    }

    const [seletorHorario, setSeletorHorario] = useState<'inicio' | 'fim' | null>(null);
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

        const data = lerDataBrasileira(dataEncontro);
        const inicio = horarioEmMinutos(inicioEncontro);
        const fim = horarioEmMinutos(fimEncontro);

        if (!data) {
            setMensagemEncontro('Informe uma data válida no formato DD/MM/AAAA.');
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
                data: data.iso,
                inicio_em_minutos: inicio,
                fim_em_minutos: fim,
                ultimo_do_ano: ultimoDoAno,
            });

            if (error) {
                if (error.code === '23505' && error.message.includes('encontros_um_ultimo_por_turma_e_ano')) {
                    setMensagemEncontro('Esta turma já tem um último encontro marcado para esse ano.');
                    return;
                }

                const mensagens: Record<string, string> = {
                    '23505': 'Este encontro já está cadastrado.',
                    '42501': 'Sua conta não pode criar encontros nesta turma.',
                    '23514': 'O horário de fim deve ser posterior ao início.',
                    '22007': 'Informe uma data válida no formato DD/MM/AAAA.',
                    '22008': 'Informe uma data válida no formato DD/MM/AAAA.',
                };
                setMensagemEncontro(mensagens[error.code] ?? 'Não foi possível salvar o encontro. Tente novamente.');
                return;
            }

            setMensagemEncontro(`Encontro registrado em ${turmaSelecionada.nome}.`);
            setDataEncontro('');
            setUltimoDoAno(false);
            setCalendarioAberto(false);
            setSeletorHorario(null);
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
        setUltimoDoAno(false);
        setCalendarioAberto(false);
        setSeletorHorario(null);
        setInicioEncontro('');
        setFimEncontro('');
        setMensagemEncontro('');
    }

    const ocupado = acao !== null;
    const anoVisivel = mesCalendario.getFullYear();
    const mesVisivel = mesCalendario.getMonth();
    const primeiroDia = new Date(anoVisivel, mesVisivel, 1);
    const totalDias = new Date(anoVisivel, mesVisivel + 1, 0).getDate();

    return (
        <ScrollView style={styles.tela} contentContainerStyle={styles.conteudo} keyboardShouldPersistTaps="handled">
            <View style={styles.capa}>
                <Text accessibilityRole="header" style={styles.tituloCapa}>Turmas</Text>
                {turmaSelecionada ? <Text style={styles.textoCapa}>{turmaSelecionada.nome}</Text> : null}
            </View>

            <View style={styles.cartao}>
                <Text accessibilityRole="header" style={styles.titulo}>Criar turma</Text>
                <TextInput
                    accessibilityLabel="Nome da turma"
                    placeholder="Nome da turma"
                    value={nome}
                    onChangeText={setNome}
                    editable={!criando}
                    style={styles.campo}
                />
                <BotaoTurma
                    variante="principal"
                    title={criando ? 'Salvando…' : 'Criar turma'}
                    disabled={turmas === null || criando}
                    onPress={criarTurma}
                />
                {mensagemCriacao ? <Text accessibilityLiveRegion="polite">{mensagemCriacao}</Text> : null}

            </View>
            <View style={styles.cartao}>
                <Text accessibilityRole="header" style={styles.titulo}>Turmas disponíveis</Text>
                {erroTurmas ? (
                    <Text>{erroTurmas}</Text>
                ) : turmas === null ? (
                    <Text>Carregando turmas…</Text>
                ) : turmas.length === 0 ? (
                    <Text>Nenhuma turma disponível.</Text>
                ) : (
                    turmas.map((turma) => (
                        <BotaoTurma
                            key={turma.id}
                            title={turma.nome}
                            selecionado={turma.id === turmaId}
                            disabled={ocupado}
                            onPress={() => selecionarTurma(turma.id)}
                        />
                    ))
                )}
            </View>

            {turmaSelecionada ? (
                <View style={styles.cartao}>
                    <Text accessibilityRole="header" style={styles.titulo}>Alunos de {turmaSelecionada.nome}</Text>

                    {erroAlunos ? (
                        <Text>{erroAlunos}</Text>
                    ) : alunos === null ? (
                        <Text>Carregando alunos…</Text>
                    ) : alunos.length === 0 ? (
                        <Text>Nenhum aluno matriculado nesta turma.</Text>
                    ) : (
                        alunos.map((aluno) => podeGerenciar ? (
                            <BotaoTurma
                                key={aluno.id}
                                title={aluno.nome}
                                selecionado={aluno.id === alunoId}
                                disabled={ocupado}
                                onPress={() => {
                                    setAlunoId(aluno.id);
                                    setMensagemMatricula('');
                                }}
                            />
                        ) : (
                            <Text key={aluno.id} style={styles.linhaAluno}>{aluno.nome}</Text>
                        ))
                    )}

                    {podeGerenciar && alunos?.some((aluno) => aluno.id === alunoId) ? (
                        <View style={styles.secao}>
                            <Text>Matricular também em</Text>
                            {turmasDestino.length === 0 ? (
                                <Text>Crie outra turma para matricular este aluno.</Text>
                            ) : (
                                turmasDestino.map((turma) => (
                                    <BotaoTurma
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
                        <Text accessibilityRole="header" style={styles.titulo}>Compartilhar {turmaSelecionada.nome}</Text>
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
                        <BotaoTurma variante="principal" title="Compartilhar turma" disabled={ocupado} onPress={() => void alterarAcesso('compartilhar')} />
                        <BotaoTurma variante="retirar" title="Retirar acesso" disabled={ocupado} onPress={() => void alterarAcesso('retirar')} />
                        {mensagemAcesso ? <Text accessibilityLiveRegion="polite">{mensagemAcesso}</Text> : null}
                    </View>

                    <View style={styles.cartao}>
                        <Text accessibilityRole="header" style={styles.titulo}>Novo encontro em {turmaSelecionada.nome}</Text>
                        <TextInput
                            accessibilityLabel="Data do encontro"
                            placeholder="Data (DD/MM/AAAA)"
                            keyboardType="number-pad"
                            value={dataEncontro}
                            onChangeText={atualizarDataEncontro}
                            editable={!ocupado}
                            style={styles.campo}
                        />
                        <Pressable
                            accessibilityRole="button"
                            accessibilityState={{ expanded: calendarioAberto, disabled: ocupado }}
                            disabled={ocupado}
                            style={styles.botao}
                            onPress={() => {
                                if (!calendarioAberto) {
                                    setMesCalendario(lerDataBrasileira(dataEncontro)?.data ?? new Date());
                                }
                                setSeletorHorario(null);
                                setCalendarioAberto(!calendarioAberto);
                            }}
                        >
                            <Text style={styles.textoBotao}>{calendarioAberto ? 'Fechar calendário' : 'Escolher no calendário'}</Text>
                            <Ionicons name="calendar-outline" size={20} color="#146283" accessible={false} />
                        </Pressable>
                        {calendarioAberto ? (
                            <View style={styles.calendario}>
                                <View style={styles.mesCalendario}>
                                    <Pressable accessibilityRole="button" accessibilityLabel="Mês anterior" disabled={ocupado || (anoVisivel === 1000 && mesVisivel === 0)} style={styles.setaCalendario} onPress={() => setMesCalendario(new Date(anoVisivel, mesVisivel - 1, 1))}>
                                        <Ionicons name="chevron-back" size={20} color="#146283" />
                                    </Pressable>
                                    <Text style={styles.textoBotao}>{formatoMes.format(primeiroDia)}</Text>
                                    <Pressable accessibilityRole="button" accessibilityLabel="Próximo mês" disabled={ocupado || (anoVisivel === 9999 && mesVisivel === 11)} style={styles.setaCalendario} onPress={() => setMesCalendario(new Date(anoVisivel, mesVisivel + 1, 1))}>
                                        <Ionicons name="chevron-forward" size={20} color="#146283" />
                                    </Pressable>
                                </View>
                                <View style={styles.gradeCalendario}>
                                    {diasDaSemana.map((dia) => (
                                        <View key={dia} style={styles.diaCalendario}><Text style={styles.textoBotao}>{dia}</Text></View>
                                    ))}
                                    {Array.from({ length: primeiroDia.getDay() }, (_, indice) => (
                                        <View key={`vazio-${indice}`} style={styles.diaCalendario} />
                                    ))}
                                    {Array.from({ length: totalDias }, (_, indice) => {
                                        const data = new Date(anoVisivel, mesVisivel, indice + 1);
                                        const valor = formatarDataBrasileira(data);
                                        const selecionado = dataEncontro === valor;

                                        return (
                                            <Pressable
                                                key={valor}
                                                accessibilityRole="button"
                                                accessibilityLabel={formatoDia.format(data)}
                                                accessibilityState={{ selected: selecionado, disabled: ocupado }}
                                                disabled={ocupado}
                                                style={[styles.diaCalendario, selecionado && styles.botaoSelecionado]}
                                                onPress={() => {
                                                    setDataEncontro(valor);
                                                    setCalendarioAberto(false);
                                                }}
                                            >
                                                <Text style={styles.textoBotao}>{indice + 1}</Text>
                                            </Pressable>
                                        );
                                    })}
                                </View>
                            </View>
                        ) : null}
                        <CampoHorario
                            rotulo="Horário de início"
                            valor={inicioEncontro}
                            ocupado={ocupado}
                            aberto={seletorHorario === 'inicio'}
                            onChange={setInicioEncontro}
                            alternar={() => {
                                setCalendarioAberto(false);
                                setSeletorHorario(seletorHorario === 'inicio' ? null : 'inicio');
                            }}
                        />
                        <CampoHorario
                            rotulo="Horário de fim"
                            valor={fimEncontro}
                            ocupado={ocupado}
                            aberto={seletorHorario === 'fim'}
                            onChange={setFimEncontro}
                            alternar={() => {
                                setCalendarioAberto(false);
                                setSeletorHorario(seletorHorario === 'fim' ? null : 'fim');
                            }}
                        />
                        <Pressable
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: ultimoDoAno, disabled: ocupado }}
                            disabled={ocupado}
                            onPress={() => setUltimoDoAno((atual) => !atual)}
                            style={[styles.botao, ultimoDoAno && styles.botaoSelecionado]}
                        >
                            <Ionicons name={ultimoDoAno ? 'checkbox-outline' : 'square-outline'} size={22} color="#146283" accessible={false} />
                            <Text style={styles.textoOpcaoAno}>Último encontro do ano</Text>
                        </Pressable>
                        <BotaoTurma variante="principal" title={acao === 'encontro' ? 'Salvando…' : 'Salvar encontro'} disabled={ocupado} onPress={salvarEncontro} />
                        {mensagemEncontro ? <Text accessibilityLiveRegion="polite">{mensagemEncontro}</Text> : null}
                    </View>
                </>
            ) : null}
        </ScrollView>
    );
}

type CampoHorarioProps = {
    rotulo: string;
    valor: string;
    ocupado: boolean;
    aberto: boolean;
    onChange: (valor: string) => void;
    alternar: () => void;
};

function CampoHorario({ rotulo, valor, ocupado, aberto, onChange, alternar }: CampoHorarioProps) {
    return (
        <View style={styles.campoHorario}>
            <Text style={styles.textoBotao}>{rotulo}</Text>
            <View style={styles.linhaHorario}>
                <TextInput
                    accessibilityLabel={rotulo}
                    placeholder="HH:mm"
                    keyboardType="number-pad"
                    value={valor}
                    onChangeText={(texto) => {
                        const digitos = texto.replace(/\D/g, '').slice(0, 4);
                        onChange([digitos.slice(0, 2), digitos.slice(2)].filter(Boolean).join(':'));
                    }}
                    editable={!ocupado}
                    style={[styles.campo, styles.inputHorario]}
                />
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={aberto ? `Fechar seletor de ${rotulo.toLowerCase()}` : `Escolher ${rotulo.toLowerCase()}`}
                    accessibilityState={{ expanded: aberto, disabled: ocupado }}
                    disabled={ocupado}
                    onPress={alternar}
                    style={styles.botaoHorario}
                >
                    <Ionicons name="time-outline" color="#146283" size={23} accessible={false} />
                </Pressable>
            </View>
            {aberto ? (
                <SeletorHorario
                    rotulo={rotulo}
                    fechar={alternar}
                    valor={valor}
                    ocupado={ocupado}
                    onSelecionar={(novo) => {
                        onChange(novo);
                        alternar();
                    }}
                />
            ) : null}
        </View>
    );
}

const alturaItemHorario = 48;

function RoldanaHorario({ rotulo, valor, total, onChange }: {
    rotulo: string;
    valor: number;
    total: number;
    onChange: (valor: number) => void;
}) {
    const rolagem = useRef<ScrollView>(null);
    const posicaoInicial = useRef(valor * alturaItemHorario);
    const iniciou = useRef(false);

    function selecionar(numero: number) {
        const indice = Math.max(0, Math.min(total - 1, numero));
        onChange(indice);
        rolagem.current?.scrollTo({ y: indice * alturaItemHorario, animated: false });
    }

    return (
        <View style={styles.colunaHorario}>
            <Text style={styles.rotuloRoldana}>{rotulo}</Text>
            <View
                accessible
                accessibilityRole="adjustable"
                accessibilityLabel={rotulo}
                accessibilityValue={{ min: 0, max: total - 1, now: valor }}
                accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
                onAccessibilityAction={({ nativeEvent }) => {
                    selecionar(valor + (nativeEvent.actionName === 'increment' ? 1 : -1));
                }}
                style={styles.areaRoldana}
            >
                <View pointerEvents="none" style={styles.faixaRoldana} />
                <ScrollView
                    ref={rolagem}
                    style={styles.rolagemRoldana}
                    contentContainerStyle={styles.conteudoRoldana}
                    contentOffset={{ x: 0, y: posicaoInicial.current }}
                    onLayout={() => {
                        if (iniciou.current) return;
                        iniciou.current = true;
                        if (Platform.OS === 'web') selecionar(posicaoInicial.current / alturaItemHorario);
                    }}
                    onScroll={({ nativeEvent }) => {
                        const indice = Math.round(nativeEvent.contentOffset.y / alturaItemHorario);
                        onChange(Math.max(0, Math.min(total - 1, indice)));
                    }}
                    snapToInterval={alturaItemHorario}
                    decelerationRate="fast"
                    bounces={false}
                    overScrollMode="never"
                    showsVerticalScrollIndicator={false}
                    scrollEventThrottle={16}
                    keyboardShouldPersistTaps="handled"
                >
                    {Array.from({ length: total }, (_, numero) => (
                        <Pressable
                            key={numero}
                            accessibilityRole="button"
                            accessibilityState={{ selected: numero === valor }}
                            accessibilityLabel={`${numero} ${rotulo.toLowerCase()}`}
                            onPress={() => selecionar(numero)}
                            style={styles.itemRoldana}
                        >
                            <Text maxFontSizeMultiplier={1.6} style={[
                                styles.numeroRoldana,
                                numero === valor && styles.numeroRoldanaSelecionado,
                            ]}>
                                {String(numero).padStart(2, '0')}
                            </Text>
                        </Pressable>
                    ))}
                </ScrollView>
            </View>
        </View>
    );
}

function SeletorHorario({ rotulo, valor, ocupado, fechar, onSelecionar }: {
    rotulo: string;
    valor: string;
    ocupado: boolean;
    fechar: () => void;
    onSelecionar: (valor: string) => void;
}) {
    const atual = horarioEmMinutos(valor) ?? 0;
    const [hora, setHora] = useState(() => Math.floor(atual / 60));
    const [minuto, setMinuto] = useState(() => atual % 60);

    return (
        <Modal transparent animationType="fade" onRequestClose={fechar}>
            <View style={styles.fundoModalHorario}>
                <View style={styles.modalHorario} accessibilityViewIsModal>
                    <Text accessibilityRole="header" style={styles.titulo}>{rotulo}</Text>
                    <View style={styles.controlesRelogio}>
                        <RoldanaHorario rotulo="Horas" valor={hora} total={24} onChange={setHora} />
                        <Text style={styles.separadorRoldana}>:</Text>
                        <RoldanaHorario rotulo="Minutos" valor={minuto} total={60} onChange={setMinuto} />
                    </View>
                    <View style={styles.controlesRelogio}>
                        <BotaoTurma title="Cancelar" disabled={ocupado} onPress={fechar} />
                        <BotaoTurma
                            title="Confirmar"
                            variante="principal"
                            disabled={ocupado}
                            onPress={() => onSelecionar(
                                `${String(hora).padStart(2, '0')}:${String(minuto).padStart(2, '0')}`,
                            )}
                        />
                    </View>
                </View>
            </View>
        </Modal>
    );
}

type BotaoTurmaProps = {
    title: string;
    onPress: () => void;
    disabled: boolean;
    variante?: 'principal' | 'retirar';
    selecionado?: boolean;
};

function BotaoTurma({ title, onPress, disabled, variante, selecionado }: BotaoTurmaProps) {
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled, selected: selecionado }}
            disabled={disabled}
            onPress={onPress}
            style={({ pressed }) => [
                styles.botao,
                variante === 'principal' && styles.botaoPrincipal,
                variante === 'retirar' && styles.botaoRetirar,
                selecionado && styles.botaoSelecionado,
                (pressed || disabled) && styles.botaoAtenuado,
            ]}
        >
            <Text style={[
                styles.textoBotao,
                variante === 'principal' && styles.textoPrincipal,
                variante === 'retirar' && styles.textoRetirar,
            ]}>
                {title}
            </Text>
            {selecionado ? <Ionicons name="checkmark-circle" size={20} color="#146283" accessible={false} /> : null}
        </Pressable>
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
    capa: {
        width: '100%',
        maxWidth: 880,
        alignSelf: 'center',
        backgroundColor: '#146283',
        borderRadius: 20,
        padding: 20,
        gap: 8,
    },
    tituloCapa: { color: '#fff', fontSize: 28, fontWeight: '700' },
    textoCapa: { color: '#fff', fontSize: 15, fontWeight: '600' },
    botao: {
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: '#d3dfed',
        borderRadius: 12,
        backgroundColor: '#f7faff',
    },
    botaoPrincipal: { backgroundColor: '#146283', borderColor: '#146283', justifyContent: 'center' },
    botaoRetirar: { backgroundColor: '#fff', borderColor: '#d7a2a9', justifyContent: 'center' },
    botaoSelecionado: { backgroundColor: '#d9edfa', borderColor: '#146283' },
    botaoAtenuado: { opacity: 0.65 },
    textoBotao: { flexShrink: 1, color: '#172f4e', fontSize: 15, fontWeight: '700' },
    textoPrincipal: { color: '#fff' },
    textoRetirar: { color: '#a02231' },
    linhaAluno: { color: '#172f4e', paddingVertical: 8 },
    textoOpcaoAno: { flex: 1, color: '#172f4e', fontSize: 15, fontWeight: '700' },
    campoHorario: { gap: 6 },
    linhaHorario: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    inputHorario: { flex: 1, minWidth: 100 },
    botaoHorario: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: '#eef5fb', borderRadius: 12 },
    fundoModalHorario: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16, backgroundColor: '#172f4e99' },
    modalHorario: { width: '100%', maxWidth: 360, padding: 16, gap: 16, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center' },
    controlesRelogio: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 8 },
    colunaHorario: { width: 88, alignItems: 'stretch' },
    rotuloRoldana: { color: '#486078', fontWeight: '600', textAlign: 'center', lineHeight: 24 },
    areaRoldana: { height: alturaItemHorario * 3 },
    faixaRoldana: { position: 'absolute', top: alturaItemHorario, height: alturaItemHorario, width: '100%', borderRadius: 12, backgroundColor: '#d9edfa' },
    rolagemRoldana: { flex: 1 },
    conteudoRoldana: { paddingVertical: alturaItemHorario },
    itemRoldana: { height: alturaItemHorario, alignItems: 'center', justifyContent: 'center' },
    numeroRoldana: { fontSize: 22, fontVariant: ['tabular-nums'], color: '#486078' },
    numeroRoldanaSelecionado: { fontSize: 27, fontWeight: '700', color: '#172f4e' },
    separadorRoldana: { marginTop: 24, fontSize: 27, fontWeight: '700', color: '#172f4e' },
    calendario: { borderWidth: 1, borderColor: '#dbe5f2', borderRadius: 12, overflow: 'hidden' },
    mesCalendario: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#f7faff' },
    setaCalendario: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    gradeCalendario: { flexDirection: 'row', flexWrap: 'wrap' },
    diaCalendario: { width: '14.2857%', minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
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