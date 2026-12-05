import { useState } from 'react';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CustomButton, CustomHeader, CustomInput } from '@/components/fintech-ui';
import { colors, spacing } from '@/constants/design';
import { api } from '@/services/api';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const requestCode = async () => {
    if (!emailPattern.test(email.trim())) {
      setError('Enter the email address linked to your account.');
      return;
    }

    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const result = await api.requestPasswordResetOtp(email.trim());
      setCodeSent(true);
      setNotice(result.message);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to send a reset code. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetPassword = async () => {
    if (!/^\d{6}$/.test(otp.trim())) {
      setError('Enter the 6-digit code sent to your email.');
      return;
    }
    if (password.length < 8 || password.length > 128) {
      setError('Password must be between 8 and 128 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const result = await api.resetPassword({ email: email.trim(), otp: otp.trim(), password });
      setCompleted(true);
      setNotice(result.message);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to reset your password. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <CustomHeader title="Reset password" subtitle="Verify your email to choose a new password" onBack={() => router.back()} />
        {completed ? (
          <View style={styles.successCard}>
            <Text style={styles.successTitle}>Password updated</Text>
            <Text style={styles.successText}>{notice}</Text>
            <CustomButton title="Back to sign in" icon="arrow-forward" onPress={() => router.replace('/login')} />
          </View>
        ) : (
          <>
            <CustomInput
              label="Email address"
              icon="mail-outline"
              value={email}
              onChangeText={(value) => { setEmail(value); setCodeSent(false); setOtp(''); }}
              placeholder="you@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              editable={!submitting}
            />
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
                <CustomInput
                  label="New password"
                  icon="lock-closed-outline"
                  value={password}
                  onChangeText={setPassword}
                  placeholder="At least 8 characters"
                  secureTextEntry
                  editable={!submitting}
                />
                <CustomInput
                  label="Confirm new password"
                  icon="shield-checkmark-outline"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  placeholder="Re-enter new password"
                  secureTextEntry
                  editable={!submitting}
                />
              </>
            ) : null}
            {notice ? <Text style={styles.notice}>{notice}</Text> : null}
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <CustomButton
              title={submitting
                ? codeSent ? 'Updating password…' : 'Sending code…'
                : codeSent ? 'Verify code and reset password' : 'Send reset code'}
              icon={codeSent ? 'checkmark-circle-outline' : 'mail-outline'}
              onPress={() => { void (codeSent ? resetPassword() : requestCode()); }}
              disabled={submitting}
            />
            {codeSent ? (
              <Text onPress={() => { void requestCode(); }} style={styles.resend}>
                Resend reset code
              </Text>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingTop: spacing.md, paddingBottom: 28 },
  notice: { color: colors.muted, fontSize: 12, lineHeight: 18, marginBottom: 13 },
  error: { color: colors.danger, fontSize: 12, lineHeight: 18, marginBottom: 13 },
  resend: { color: colors.primaryLight, fontSize: 12, fontWeight: '700', textAlign: 'right', marginTop: 16 },
  successCard: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 18 },
  successTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  successText: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 8, marginBottom: 18 },
});
