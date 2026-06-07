import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError } from '../../src/api/client';
import type { ConsentKind } from '../../src/policy';
import { useAuth } from '../../src/stores/auth';
import { Button } from '../../src/ui/Button';
import { Field } from '../../src/ui/Field';

export default function Register() {
  const { t } = useTranslation();
  const router = useRouter();
  const register = useAuth((s) => s.register);
  const params = useLocalSearchParams<{ consents?: string }>();

  const consents = useMemo(() => {
    try {
      return params.consents
        ? (JSON.parse(params.consents) as Array<{ kind: ConsentKind; version: string }>)
        : [];
    } catch {
      return [];
    }
  }, [params.consents]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    setSubmitting(true);
    try {
      await register({
        email: email.trim().toLowerCase(),
        password,
        consents,
      });
      // _layout redirects to (app) on status change
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'unexpected';
      const msg =
        code === 'email_in_use'
          ? t('errors.emailInUse')
          : code === 'validation_error'
            ? t('errors.unexpected')
            : t('errors.network');
      setError(msg);
      if (err instanceof ApiError && err.status >= 500) Alert.alert(t('errors.unexpected'), err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>{t('register.title')}</Text>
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
            textContentType="newPassword"
            hint={t('register.passwordRules')}
            error={error ?? undefined}
          />
          <Button
            label={t('register.submit')}
            onPress={submit}
            loading={submitting}
            disabled={email.length === 0 || password.length < 10}
          />
          <View style={styles.spacer} />
          <Button
            label={t('common.back')}
            variant="secondary"
            onPress={() => router.back()}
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
  spacer: { height: 8 },
});
