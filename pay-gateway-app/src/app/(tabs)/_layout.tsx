import { Redirect } from 'expo-router';
import { BottomNavigation, LoadingIndicator } from '@/components/fintech-ui';
import { useAuth } from '@/hooks/use-auth';

export default function TabLayout() {
  const { user, isReady } = useAuth();
  if (!isReady) return <LoadingIndicator label="Checking your account…" />;
  if (!user) return <Redirect href="/login" />;
  return <BottomNavigation />;
}
