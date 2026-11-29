import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

export default function LoginScreen() {
    const [modoSolicitacao, setModoSolicitacao] = useState(false);
    const [nome, setNome] = useState('');
    const [sobrenome, setSobrenome] = useState('');
    const [email, setEmail] = useState('');
    const [senha, setSenha] = useState('');
    const [mensagem, setMensagem] = useState('');
    const [processando, setProcessando] = useState(false);
    const operacaoEmAndamento = useRef(false);

    async function entrar() {
        if (operacaoEmAndamento.current) return;

        if (!email.trim() || !senha.trim()) {
            setMensagem('Preencha o e-mail e a senha.');
            return;
        }

        operacaoEmAndamento.current = true;
        setProcessando(true);
        setMensagem('');

        try {
            const { error } = await supabase.auth.signInWithPassword({
                email: email.trim(),
                password: senha,
            });

            if (error) {
                setMensagem(
                    error.code === 'invalid_credentials'
                        ? 'E-mail ou senha incorretos.'
                        : 'Não foi possível entrar. Tente novamente.',
                );
            }
        } catch {
            setMensagem('Não foi possível entrar. Verifique a conexão e tente novamente.');
        } finally {
            operacaoEmAndamento.current = false;
            setProcessando(false);
        }
    }

    async function solicitarAcesso() {
        if (operacaoEmAndamento.current) return;

        const nomeLimpo = nome.trim();
        const sobrenomeLimpo = sobrenome.trim();

        if (!nomeLimpo || !sobrenomeLimpo) {
            setMensagem('Preencha o nome e o sobrenome.');
            return;
        }

        const emailLimpo = email.trim();

        if (!emailLimpo || !senha.trim()) {
            setMensagem('Preencha o e-mail e a senha.');
            return;
        }

        operacaoEmAndamento.current = true;
        setProcessando(true);
        setMensagem('');

        try {
            const { data, error } = await supabase.auth.signUp({
                email: emailLimpo,
                password: senha,
                options: {
                    data: { nome: nomeLimpo, sobrenome: sobrenomeLimpo },
                    ...(Platform.OS === 'web'
                        ? { emailRedirectTo: `${window.location.origin}/login` }
                        : {}),
                },
            });

            if (error) {
                setMensagem(
                    error.code === 'signup_disabled'
                        ? 'As solicitações de acesso ainda não estão abertas.'
                        : 'Não foi possível solicitar acesso. Confira os dados e tente novamente.',
                );
                return;
            }

            setSenha('');
            setModoSolicitacao(false);

            if (!data.session) {
                setMensagem(
                    'Confira seu e-mail para confirmar a conta. Depois, entre para acompanhar a aprovação.',
                );
            }
        } catch {
            setMensagem('Não foi possível solicitar acesso. Verifique sua conexão.');
        } finally {
            operacaoEmAndamento.current = false;
            setProcessando(false);
        }
    }

    return (
        <ScrollView
            style={styles.tela}
            contentContainerStyle={styles.conteudo}
            keyboardShouldPersistTaps="handled"
        >
            <View style={styles.painel}>
                <View style={styles.marca}>
                    <View style={styles.emblema} accessible={false}>
                        <Ionicons name="book-outline" color="#fff" size={38} accessible={false} />
                    </View>
                    <Text style={styles.titulo} accessibilityRole="header">Catequese</Text>
                    <Text style={styles.subtitulo}>{modoSolicitacao ? 'Solicitação de acesso' : 'Acesso do catequista'}</Text>
                </View>

                {modoSolicitacao ? (
                    <>
                        <View style={styles.campo}>
                            <Text style={styles.rotulo}>Nome</Text>
                            <View style={styles.caixaInput}>
                                <TextInput accessibilityLabel="Nome" autoComplete="given-name" autoCapitalize="words"
                                    value={nome} onChangeText={setNome} maxLength={80}
                                    editable={!processando} style={styles.input} />
                            </View>
                        </View>
                        <View style={styles.campo}>
                            <Text style={styles.rotulo}>Sobrenome</Text>
                            <View style={styles.caixaInput}>
                                <TextInput accessibilityLabel="Sobrenome" autoComplete="family-name" autoCapitalize="words"
                                    value={sobrenome} onChangeText={setSobrenome} maxLength={120}
                                    editable={!processando} style={styles.input} />
                            </View>
                        </View>
                    </>
                ) : null}

                <View style={styles.campo}>
                    <Text style={styles.rotulo}>E-mail</Text>
                    <View style={styles.caixaInput}>
                        <Ionicons name="mail-outline" color="#146283" size={21} accessible={false} />
                        <TextInput
                            accessibilityLabel="E-mail"
                            placeholder="Seu e-mail"
                            placeholderTextColor="#61748a"
                            value={email}
                            onChangeText={setEmail}
                            keyboardType="email-address"
                            autoCapitalize="none"
                            autoCorrect={false}
                            autoComplete="email"
                            editable={!processando}
                            style={styles.input}
                        />
                    </View>
                </View>

                <View style={styles.campo}>
                    <Text style={styles.rotulo}>Senha</Text>
                    <View style={styles.caixaInput}>
                        <Ionicons name="lock-closed-outline" color="#146283" size={21} accessible={false} />
                        <TextInput
                            accessibilityLabel="Senha"
                            placeholder="Sua senha"
                            placeholderTextColor="#61748a"
                            value={senha}
                            onChangeText={setSenha}
                            secureTextEntry
                            autoCapitalize="none"
                            autoComplete={modoSolicitacao ? "new-password" : "current-password"}
                            editable={!processando}
                            style={styles.input}
                        />
                    </View>
                </View>

                {mensagem ? (
                    <Text accessibilityLiveRegion="polite" style={styles.mensagem}>
                        {mensagem}
                    </Text>
                ) : null}

                <Pressable
                    accessibilityRole="button"
                    disabled={processando}
                    onPress={() => void (modoSolicitacao ? solicitarAcesso() : entrar())}
                    style={({ pressed }) => [
                        styles.botao,
                        styles.botaoPrincipal,
                        (pressed || processando) && styles.botaoAtenuado,
                    ]}
                >
                    <Text style={styles.textoPrincipal}>{modoSolicitacao ? 'Enviar solicitação' : 'Entrar'}</Text>
                </Pressable>

                <Pressable
                    accessibilityRole="button"
                    disabled={processando}
                    onPress={() => {
                        setModoSolicitacao((atual) => !atual);
                        setMensagem('');
                    }}
                    style={({ pressed }) => [
                        styles.botao,
                        styles.botaoSecundario,
                        (pressed || processando) && styles.botaoAtenuado,
                    ]}
                >
                    <Text style={styles.textoSecundario}>{modoSolicitacao ? 'Voltar para entrar' : 'Solicitar acesso'}</Text>
                </Pressable>
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    tela: {
        flex: 1,
        backgroundColor: '#edf3fa',
    },
    conteudo: {
        flexGrow: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 32,
    },
    painel: {
        width: '100%',
        maxWidth: 400,
        gap: 16,
    },
    marca: {
        alignItems: 'center',
        gap: 8,
        marginBottom: 14,
    },
    emblema: {
        width: 84,
        height: 84,
        borderRadius: 28,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#146283',
        marginBottom: 6,
    },
    titulo: {
        fontSize: 36,
        fontWeight: '700',
        textAlign: 'center',
        color: '#172f4e',
    },
    subtitulo: {
        fontSize: 16,
        textAlign: 'center',
        color: '#455b75',
    },
    campo: {
        gap: 6,
    },
    rotulo: {
        fontSize: 14,
        fontWeight: '600',
        color: '#172f4e',
    },
    caixaInput: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 15,
        borderWidth: 1,
        borderColor: '#9eb0c7',
        borderRadius: 18,
        backgroundColor: '#fff',
    },
    input: {
        flex: 1,
        minWidth: 0,
        minHeight: 52,
        paddingHorizontal: 4,
        paddingVertical: 10,
        color: '#172f4e',
        fontSize: 16,
    },
    mensagem: {
        padding: 12,
        borderRadius: 10,
        backgroundColor: '#edf3fa',
        color: '#172f4e',
        fontSize: 14,
        lineHeight: 20,
    },
    botao: {
        minHeight: 52,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 18,
    },
    botaoPrincipal: {
        backgroundColor: '#146283',
    },
    botaoSecundario: {
        backgroundColor: '#fff',
        borderWidth: 1,
        borderColor: '#9eb0c7',
    },
    botaoAtenuado: {
        opacity: 0.65,
    },
    textoPrincipal: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '700',
    },
    textoSecundario: {
        color: '#146283',
        fontSize: 16,
        fontWeight: '700',
    },
});