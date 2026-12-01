import { useState } from 'react';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CustomButton, CustomHeader, CustomInput } from '@/components/fintech-ui';
import { colors, spacing } from '@/constants/design';
import { useAuth } from '@/hooks/use-auth';

export default function RegisterScreen() {
  const { register } = useAuth();
  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    const trimmedIdentifier = identifier.trim();
    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedIdentifier);
    const validMobile = /^\+?[0-9\s-]{8,15}$/.test(trimmedIdentifier);
    if (name.trim().length < 2) setError('Enter your full name.');
    else if (!validEmail && !validMobile) setError('Enter a valid email address or mobile number.');
    else if (password.length < 8) setError('Password must be at least 8 characters.');
    else if (password !== confirmPassword) setError('Passwords do not match.');
    else {
      setError('');
      setSubmitting(true);
      try {
        await register({ name: name.trim(), identifier: trimmedIdentifier, password });
        router.replace('/(tabs)');
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Unable to create your account. Please try again.');
      } finally {
        setSubmitting(false);
      }
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <CustomHeader title="Create account" subtitle="Get started with Pay Gateway" onBack={() => router.back()} />
        <CustomInput label="Full name" icon="person-outline" value={name} onChangeText={setName} placeholder="Your full name" autoCapitalize="words" />
        <CustomInput label="Email or mobile number" icon="person-circle-outline" value={identifier} onChangeText={setIdentifier} placeholder="Email address or phone number" keyboardType="default" autoComplete="username" />
        <CustomInput label="Password" icon="lock-closed-outline" value={password} onChangeText={setPassword} placeholder="At least 8 characters" secureTextEntry={!showPassword} rightIcon={showPassword ? 'eye-off-outline' : 'eye-outline'} rightIconLabel={showPassword ? 'Hide password' : 'Show password'} onRightIconPress={() => setShowPassword((value) => !value)} />
        <CustomInput label="Confirm password" icon="shield-checkmark-outline" value={confirmPassword} onChangeText={setConfirmPassword} placeholder="Re-enter your password" secureTextEntry={!showConfirmPassword} rightIcon={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'} rightIconLabel={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'} onRightIconPress={() => setShowConfirmPassword((value) => !value)} />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <CustomButton title={submitting ? 'Creating account…' : 'Create account'} icon="arrow-forward" onPress={submit} disabled={submitting} />
        <Text style={styles.note}>Use the same email or mobile number to sign in.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingTop: spacing.md, paddingBottom: 28 },
  error: { color: colors.danger, fontSize: 12, marginBottom: 13 },
  note: { color: colors.faint, fontSize: 11, lineHeight: 16, textAlign: 'center', marginTop: 17 },
});
