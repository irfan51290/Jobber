import { useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '../src/lib/supabase';
import { useAuthStore } from '../src/stores/authStore';
import { useProfileStore } from '../src/stores/profileStore';
import { colors } from '../src/theme';

export default function Index() {
  const router = useRouter();
  const { setSession, clearSession } = useAuthStore();
  const { setProfile } = useProfileStore();

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) {
        clearSession();
        router.replace('/onboarding/auth');
        return;
      }

      setSession(session);

      const { data: profile } = await supabase
        .from('users')
        .select('*')
        .eq('id', session.user.id)
        .single();

      if (profile) {
        setProfile(profile as any);
        if (profile.onboarding_complete) {
          router.replace('/(tabs)');
        } else {
          router.replace('/onboarding/step1-resume');
        }
      } else {
        router.replace('/onboarding/step1-resume');
      }
    });

    // Listen for auth changes (sign out, token refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        clearSession();
        router.replace('/onboarding/auth');
      } else {
        setSession(session);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }}>
      <ActivityIndicator color={colors.accent} size="large" />
    </View>
  );
}
