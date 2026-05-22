import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  KeyboardAvoidingView, Platform, ScrollView, Alert, StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { supabase } from '../../src/lib/supabase';
import { colors, typography, spacing, radii } from '../../src/theme';

export default function AuthScreen() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function handleSubmit() {
    if (!email || !password) {
      Alert.alert('Missing fields', 'Please enter your email and password.');
      return;
    }
    setLoading(true);
    try {
      if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        router.replace('/onboarding/step1-resume' as any);
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) throw new Error('No session after sign in');
        const { data: profile } = await supabase
          .from('users')
          .select('onboarding_complete')
          .eq('id', session.user.id)
          .single();
        if (profile?.onboarding_complete) {
          router.replace('/(tabs)' as any);
        } else {
          router.replace('/onboarding/step1-resume' as any);
        }
      }
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={styles.wordmark}>Jobber</Text>
          <Text style={styles.subtitle}>5 tailored applications. 5 minutes.</Text>

          <View style={styles.card}>
            <Text style={styles.heading}>
              {mode === 'signup' ? 'Create account' : 'Welcome back'}
            </Text>

            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="you@email.com"
              placeholderTextColor={colors.text.muted}
            />

            <Text style={styles.label}>Password</Text>
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="••••••••"
              placeholderTextColor={colors.text.muted}
            />

            <TouchableOpacity
              style={[styles.button, loading && { opacity: 0.6 }]}
              onPress={handleSubmit}
              disabled={loading}
            >
              <Text style={styles.buttonText}>
                {loading ? 'Loading...' : mode === 'signup' ? 'Get started →' : 'Sign in →'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setMode(mode === 'signup' ? 'signin' : 'signup')}
              style={{ marginTop: spacing[3], alignItems: 'center' }}
            >
              <Text style={{ fontFamily: typography.sans, fontSize: 13, color: colors.text.secondary }}>
                {mode === 'signup' ? 'Already have an account? Sign in' : "Don't have an account? Sign up"}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: spacing[5] },
  wordmark: {
    fontFamily: typography.serif,
    fontSize: 36,
    fontStyle: 'italic',
    color: colors.accent,
    textAlign: 'center',
    marginBottom: spacing[1],
  },
  subtitle: {
    fontFamily: typography.sans,
    fontSize: 15,
    color: colors.text.secondary,
    textAlign: 'center',
    marginBottom: spacing[8],
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing[5],
    borderWidth: 1,
    borderColor: colors.border,
  },
  heading: {
    fontFamily: typography.serif,
    fontSize: 22,
    fontStyle: 'italic',
    color: colors.text.primary,
    marginBottom: spacing[5],
  },
  label: {
    fontFamily: typography.sansMedium,
    fontSize: 12,
    color: colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing[1],
    marginTop: spacing[3],
  },
  input: {
    backgroundColor: colors.background,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing[3],
    fontFamily: typography.sans,
    fontSize: 15,
    color: colors.text.primary,
  },
  button: {
    backgroundColor: colors.accent,
    borderRadius: radii.pill,
    padding: spacing[4],
    alignItems: 'center',
    marginTop: spacing[5],
  },
  buttonText: {
    fontFamily: typography.sansBold,
    fontSize: 15,
    color: colors.text.onAccent,
  },
});
