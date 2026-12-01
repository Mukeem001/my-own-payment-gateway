import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StyleSheet, Text, View } from 'react-native';
import { CustomButton } from '@/components/fintech-ui';
import { colors } from '@/constants/design';

const benefits = [
  { icon: 'analytics-outline' as const, title: 'See payment activity clearly', description: 'Review manually synced payment alerts from your account.' },
  { icon: 'lock-closed-outline' as const, title: 'Your privacy comes first', description: 'No silent SMS collection. You decide if monitoring is ever enabled.' },
  { icon: 'shield-checkmark-outline' as const, title: 'Treat payment signals carefully', description: 'SMS is not proof of payment. Alerts remain unverified without a payment provider.' },
];

export default function OnboardingScreen() {
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.content}>
        <View style={styles.top}>
          <View style={styles.mark}><Ionicons name="pulse" size={26} color="#fff" /></View>
          <Text style={styles.step}>YOUR PAYMENTS, IN FOCUS</Text>
        </View>
        <Text style={styles.title}>A clearer view of your money.</Text>
        <Text style={styles.intro}>Monitor payment activity with thoughtful tools built around transparency and control.</Text>
        <View style={styles.benefits}>
          {benefits.map((benefit) => (
            <View style={styles.benefit} key={benefit.title}>
              <View style={styles.benefitIcon}><Ionicons name={benefit.icon} size={19} color={colors.primaryLight} /></View>
              <View style={styles.benefitCopy}>
                <Text style={styles.benefitTitle}>{benefit.title}</Text>
                <Text style={styles.benefitText}>{benefit.description}</Text>
              </View>
            </View>
          ))}
        </View>
        <View style={styles.footer}>
          <CustomButton title="Get started" icon="arrow-forward" onPress={() => router.push('/login')} />
          <Text style={styles.disclaimer}>By continuing, you agree to review permissions before any sensitive feature is enabled.</Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { flex: 1, paddingHorizontal: 25, paddingTop: 28, paddingBottom: 15 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 35 },
  mark: { width: 43, height: 43, borderRadius: 15, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  step: { color: colors.primaryLight, letterSpacing: 1, fontSize: 10, fontWeight: '800' },
  title: { color: colors.text, fontSize: 32, lineHeight: 39, letterSpacing: -1, fontWeight: '800', maxWidth: 330 },
  intro: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 12, maxWidth: 330 },
  benefits: { marginTop: 28, gap: 18 },
  benefit: { flexDirection: 'row', gap: 13 },
  benefitIcon: { width: 39, height: 39, borderRadius: 13, backgroundColor: colors.primaryTint, alignItems: 'center', justifyContent: 'center' },
  benefitCopy: { flex: 1, paddingTop: 2 },
  benefitTitle: { color: colors.text, fontSize: 13, fontWeight: '700' },
  benefitText: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 5 },
  footer: { marginTop: 'auto' },
  disclaimer: { color: colors.faint, fontSize: 10, lineHeight: 15, textAlign: 'center', marginTop: 3 },
});
