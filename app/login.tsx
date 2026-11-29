import { supabase } from '@/lib/supabase';
import { useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

export default function LoginScreen() {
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
                options:
                    Platform.OS === 'web'
                        ? { emailRedirectTo: `${window.location.origin}/login` }
                        : undefined,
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
            <View style={styles.cartao}>
                <Text style={styles.titulo} accessibilityRole="header">
                    Catequese
                </Text>
                <Text style={styles.subtitulo}>
                    Entre para acessar suas turmas e chamadas.
                </Text>

                <View style={styles.campo}>
                    <Text style={styles.rotulo}>E-mail</Text>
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

                <View style={styles.campo}>
                    <Text style={styles.rotulo}>Senha</Text>
                    <TextInput
                        accessibilityLabel="Senha"
                        placeholder="Sua senha"
                        placeholderTextColor="#61748a"
                        value={senha}
                        onChangeText={setSenha}
                        secureTextEntry
                        autoCapitalize="none"
                        autoComplete="current-password"
                        editable={!processando}
                        style={styles.input}
                    />
                </View>

                {mensagem ? (
                    <Text accessibilityLiveRegion="polite" style={styles.mensagem}>
                        {mensagem}
                    </Text>
                ) : null}

                <Pressable
                    accessibilityRole="button"
                    disabled={!!processando}
                    onPress={() => void entrar()}
                    style={({ pressed }) => [
                        styles.botao,
                        styles.botaoPrincipal,
                        (pressed || processando) && styles.botaoAtenuado,
                    ]}
                >
                    <Text style={styles.textoPrincipal}>Entrar</Text>
                </Pressable>

                <Pressable
                    accessibilityRole="button"
                    disabled={!!processando}
                    onPress={() => void solicitarAcesso()}
                    style={({ pressed }) => [
                        styles.botao,
                        styles.botaoSecundario,
                        (pressed || processando) && styles.botaoAtenuado,
                    ]}
                >
                    <Text style={styles.textoSecundario}>Solicitar acesso</Text>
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
    cartao: {
        width: '100%',
        maxWidth: 440,
        padding: 24,
        gap: 14,
        borderWidth: 1,
        borderColor: '#dbe5f2',
        borderRadius: 18,
        backgroundColor: '#fff',
    },
    titulo: {
        fontSize: 30,
        fontWeight: '700',
        color: '#172f4e',
    },
    subtitulo: {
        marginBottom: 6,
        fontSize: 15,
        lineHeight: 22,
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
    input: {
        minHeight: 48,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: '#9eb0c7',
        borderRadius: 10,
        backgroundColor: '#f7faff',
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
        minHeight: 48,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 10,
    },
    botaoPrincipal: {
        backgroundColor: '#245cb8',
    },
    botaoSecundario: {
        borderWidth: 1,
        borderColor: '#245cb8',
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
        color: '#245cb8',
        fontSize: 16,
        fontWeight: '700',
    },
});