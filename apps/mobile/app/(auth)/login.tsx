import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError } from '../../src/api/client';
import { useAuth } from '../../src/stores/auth';
import { Button } from '../../src/ui/Button';
import { Field } from '../../src/ui/Field';

export default function Login() {
  const { t } = useTranslation();
  const router = useRouter();
  const login = useAuth((s) => s.login);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    setSubmitting(true);
    try {
      await login({ email: email.trim().toLowerCase(), password });
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'unexpected';
      setError(code === 'invalid_credentials' ? t('errors.invalidCredentials') : t('errors.network'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>{t('login.title')}</Text>
          <Field
            label={t('common.email')}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="emailAddress"
          />
          <Field
            label={t('common.password')}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            textContentType="password"
            error={error ?? undefined}
          />
          <Button
            label={t('login.submit')}
            onPress={submit}
            loading={submitting}
            disabled={email.length === 0 || password.length === 0}
          />
          <Button
            label={t('login.noAccount')}
            variant="secondary"
            onPress={() => router.push('/(auth)/consent')}
            disabled={submitting}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  flex: { flex: 1 },
  inner: { padding: 24, gap: 16 },
  title: { fontSize: 24, fontWeight: '700' },
});
