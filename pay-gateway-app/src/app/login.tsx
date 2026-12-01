import { useState } from 'react';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CustomButton, CustomHeader, CustomInput } from '@/components/fintech-ui';
import { colors, spacing } from '@/constants/design';
import { useAuth } from '@/hooks/use-auth';

export default function LoginScreen() {
  const { login } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (!identifier.trim()) {
      setError('Enter your email address or mobile number.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await login(identifier.trim(), password);
      router.replace('/(tabs)');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to sign in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <CustomHeader title="Welcome back" subtitle="Sign in to your Pay Gateway account" onBack={() => router.back()} />
        <View style={styles.logo}><Ionicons name="pulse" size={24} color={colors.primaryLight} /></View>
        <Text style={styles.heading}>Good to see you again</Text>
        <Text style={styles.caption}>Sign in to your Pay Gateway account.</Text>
        <CustomInput label="Email or mobile number" icon="person-circle-outline" value={identifier} onChangeText={setIdentifier} placeholder="Email address or phone number" keyboardType="default" autoComplete="username" />
        <CustomInput label="Password" icon="lock-closed-outline" value={password} onChangeText={setPassword} placeholder="Enter your password" secureTextEntry={!showPassword} rightIcon={showPassword ? 'eye-off-outline' : 'eye-outline'} rightIconLabel={showPassword ? 'Hide password' : 'Show password'} onRightIconPress={() => setShowPassword((value) => !value)} />
        <Pressable onPress={() => setError('Password recovery is not available yet. Contact support if you cannot sign in.')} style={styles.forgot}>
          <Text style={styles.forgotText}>Forgot password?</Text>
        </Pressable>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <CustomButton title={submitting ? 'Signing in…' : 'Sign in'} icon="arrow-forward" onPress={submit} disabled={submitting} />
        <View style={styles.signup}><Text style={styles.signupText}>New to Pay Gateway? </Text><Text onPress={() => router.push('/register')} style={styles.signupLink}>Create account</Text></View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingTop: spacing.md, paddingBottom: 30 },
  logo: { width: 50, height: 50, borderRadius: 15, backgroundColor: colors.primaryTint, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  heading: { color: colors.text, fontSize: 23, fontWeight: '800', marginTop: 20 },
  caption: { color: colors.muted, fontSize: 13, marginTop: 6, marginBottom: 15 },
  forgot: { alignSelf: 'flex-end', marginBottom: 18 },
  forgotText: { color: colors.primaryLight, fontSize: 12, fontWeight: '600' },
  error: { color: colors.danger, fontSize: 12, marginBottom: 12 },
  signup: { flexDirection: 'row', justifyContent: 'center', marginTop: 21 },
  signupText: { color: colors.muted, fontSize: 12 },
  signupLink: { color: colors.primaryLight, fontSize: 12, fontWeight: '700' },
});
