import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CustomButton, CustomHeader, CustomInput } from '@/components/fintech-ui';
import { colors, spacing } from '@/constants/design';
import { useAuth } from '@/hooks/use-auth';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterScreen() {
  const { requestRegistrationOtp, register } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const validateAccountDetails = () => {
    if (name.trim().length < 2) return 'Enter your full name.';
    if (!emailPattern.test(email.trim())) return 'Enter a valid email address.';
    if (password.length < 8) return 'Password must be at least 8 characters.';
    if (password !== confirmPassword) return 'Passwords do not match.';
    return '';
  };

  const submit = async () => {
    setError('');
    setNotice('');

    if (!codeSent) {
      const validationError = validateAccountDetails();
      if (validationError) {
        setError(validationError);
        return;
      }

      setSubmitting(true);
      try {
        await requestRegistrationOtp(email.trim());
        setCodeSent(true);
        setNotice(`If ${email.trim()} can be registered, a verification code has been sent. Check your inbox and spam folder.`);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Unable to send a verification code. Please try again.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const validationError = validateAccountDetails();
    if (validationError) {
      setError(validationError);
      return;
    }
    if (!/^\d{6}$/.test(otp.trim())) {
      setError('Enter the 6-digit code sent to your email.');
      return;
    }

    setSubmitting(true);
    try {
      await register({ name: name.trim(), email: email.trim(), password, otp: otp.trim() });
      router.replace('/(tabs)');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to create your account. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const resendCode = async () => {
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      await requestRegistrationOtp(email.trim());
      setNotice(`If ${email.trim()} can be registered, a verification code has been sent.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to resend the code. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <CustomHeader title="Create account" subtitle="Verify your email to get started" onBack={() => router.back()} />
        <CustomInput label="Full name" icon="person-outline" value={name} onChangeText={setName} placeholder="Your full name" autoCapitalize="words" editable={!submitting} />
        <CustomInput label="Email address" icon="mail-outline" value={email} onChangeText={(value) => { setEmail(value); setCodeSent(false); setOtp(''); }} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" editable={!submitting} />
        <CustomInput label="Password" icon="lock-closed-outline" value={password} onChangeText={setPassword} placeholder="At least 8 characters" secureTextEntry={!showPassword} rightIcon={showPassword ? 'eye-off-outline' : 'eye-outline'} rightIconLabel={showPassword ? 'Hide password' : 'Show password'} onRightIconPress={() => setShowPassword((value) => !value)} editable={!submitting} />
        <CustomInput label="Confirm password" icon="shield-checkmark-outline" value={confirmPassword} onChangeText={setConfirmPassword} placeholder="Re-enter your password" secureTextEntry={!showConfirmPassword} rightIcon={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'} rightIconLabel={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'} onRightIconPress={() => setShowConfirmPassword((value) => !value)} editable={!submitting} />
        {codeSent ? (
          <>
            <CustomInput
              label="Email verification code"
              icon="key-outline"
              value={otp}
              onChangeText={(value) => setOtp(value.replace(/\D/g, '').slice(0, 6))}
              placeholder="6-digit code"
              keyboardType="number-pad"
              autoComplete="one-time-code"
              maxLength={6}
              editable={!submitting}
            />
            <Pressable accessibilityRole="button" disabled={submitting} onPress={() => { void resendCode(); }}>
              <Text style={styles.resend}>Resend verification code</Text>
            </Pressable>
          </>
        ) : null}
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <CustomButton
          title={submitting
            ? codeSent ? 'Verifying…' : 'Sending code…'
            : codeSent ? 'Verify email and create account' : 'Send verification code'}
          icon={codeSent ? 'checkmark-circle-outline' : 'mail-outline'}
          onPress={() => { void submit(); }}
          disabled={submitting}
        />
        <Text style={styles.note}>New accounts require an email address. Your password is sent only after you enter the email code.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingTop: spacing.md, paddingBottom: 28 },
  notice: { color: colors.success, fontSize: 12, lineHeight: 18, marginBottom: 13 },
  error: { color: colors.danger, fontSize: 12, lineHeight: 18, marginBottom: 13 },
  resend: { color: colors.primaryLight, fontSize: 12, fontWeight: '700', textAlign: 'right', marginBottom: 15 },
  note: { color: colors.faint, fontSize: 11, lineHeight: 16, textAlign: 'center', marginTop: 17 },
});
