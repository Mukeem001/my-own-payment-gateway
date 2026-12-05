import { useState } from 'react';
import { Redirect, router } from 'expo-router';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CustomButton, CustomHeader, CustomInput, LoadingIndicator } from '@/components/fintech-ui';
import { colors, spacing } from '@/constants/design';
import { useAuth } from '@/hooks/use-auth';
import type { AuthUser } from '@/services/api';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const mobilePattern = /^\+?[0-9\s-]{8,15}$/;

export default function ProfileEditScreen() {
  const { user, isReady, requestProfileEmailOtp, updateProfile } = useAuth();
  if (!isReady) return <LoadingIndicator label="Checking your account…" />;
  if (!user) return <Redirect href="/login" />;

  return (
    <ProfileEditor
      key={user.id}
      user={user}
      requestProfileEmailOtp={requestProfileEmailOtp}
      updateProfile={updateProfile}
    />
  );
}

function ProfileEditor({
  user,
  requestProfileEmailOtp,
  updateProfile,
}: {
  user: AuthUser;
  requestProfileEmailOtp: (email: string) => Promise<void>;
  updateProfile: (data: { name: string; email: string; mobile: string; otp?: string }) => Promise<void>;
}) {
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [mobile, setMobile] = useState(user.mobile);
  const [otp, setOtp] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [codeEmail, setCodeEmail] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const emailChanged = email.trim().toLowerCase() !== user.email.toLowerCase();

  const sendCode = async () => {
    setError('');
    setNotice('');
    const nextEmail = email.trim();
    if (!emailPattern.test(nextEmail)) {
      setError('Enter a valid new email address.');
      return;
    }

    setSubmitting(true);
    try {
      await requestProfileEmailOtp(nextEmail);
      setCodeSent(true);
      setCodeEmail(nextEmail.toLowerCase());
      setOtp('');
      setNotice(`A verification code has been sent to ${nextEmail}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to send a verification code. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const save = async () => {
    setError('');
    setNotice('');
    if (name.trim().length < 2 || name.trim().length > 80) {
      setError('Name must be between 2 and 80 characters.');
      return;
    }
    if (email.trim() && !emailPattern.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    if (user.email && !email.trim()) {
      setError('Your account email cannot be removed.');
      return;
    }
    if (mobile.trim() && !mobilePattern.test(mobile.trim())) {
      setError('Enter a valid mobile number.');
      return;
    }
    if (emailChanged && (!codeSent || codeEmail !== email.trim().toLowerCase())) {
      setError('Send a verification code to your new email address before saving.');
      return;
    }
    if (emailChanged && !/^\d{6}$/.test(otp.trim())) {
      setError('Enter the 6-digit code sent to your new email address.');
      return;
    }

    setSubmitting(true);
    try {
      await updateProfile({
        name: name.trim(),
        email: email.trim(),
        mobile: mobile.trim(),
        ...(emailChanged ? { otp: otp.trim() } : {}),
      });
      router.back();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save your profile. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <CustomHeader title="Personal information" subtitle="Update your account details" onBack={() => router.back()} />
        <CustomInput
          label="Full name"
          icon="person-outline"
          value={name}
          onChangeText={setName}
          placeholder="Your full name"
          autoCapitalize="words"
          editable={!submitting}
        />
        <CustomInput
          label="Email address"
          icon="mail-outline"
          value={email}
          onChangeText={(value) => {
            setEmail(value);
            setCodeSent(false);
            setCodeEmail('');
            setOtp('');
            setNotice('');
            setError('');
          }}
          placeholder="you@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          editable={!submitting}
        />
        {emailChanged ? (
          <>
            <CustomButton
              title={submitting ? 'Sending code…' : codeSent ? 'Resend verification code' : 'Send verification code'}
              icon="mail-outline"
              variant="secondary"
              onPress={() => { void sendCode(); }}
              disabled={submitting}
            />
            {codeSent ? (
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
            ) : null}
          </>
        ) : null}
        <CustomInput
          label="Mobile number"
          icon="call-outline"
          value={mobile}
          onChangeText={setMobile}
          placeholder="Your mobile number"
          keyboardType="phone-pad"
          autoComplete="tel"
          editable={!submitting}
        />
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <CustomButton
          title={submitting ? 'Saving…' : emailChanged ? 'Verify and save profile' : 'Save changes'}
          icon="checkmark-circle-outline"
          onPress={() => { void save(); }}
          disabled={submitting}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingTop: spacing.md, paddingBottom: 28 },
  notice: { color: colors.success, fontSize: 12, lineHeight: 18, marginBottom: 13 },
  error: { color: colors.danger, fontSize: 12, lineHeight: 18, marginBottom: 13 },
});
