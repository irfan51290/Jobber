import { useState } from 'react';
import { View, Text, TouchableOpacity, Alert, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { makeRedirectUri } from 'expo-auth-session';
import { supabase } from '../../src/lib/supabase';
import { useProfileStore } from '../../src/stores/profileStore';
import { colors, typography, spacing, radii, shadows } from '../../src/theme';
import { GoogleLogo, MicrosoftOutlookLogo, ArrowRight } from 'phosphor-react-native';

WebBrowser.maybeCompleteAuthSession();

export default function Step4Email() {
  const [connecting, setConnecting] = useState<'gmail' | 'outlook' | null>(null);
  const [connected, setConnected] = useState<'gmail' | 'outlook' | null>(null);
  const router = useRouter();
  const { mergeDraft } = useProfileStore();

  async function connectGmail() {
    setConnecting('gmail');
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          scopes: 'https://www.googleapis.com/auth/gmail.send',
          redirectTo: makeRedirectUri({ scheme: 'jobber', path: 'onboarding/step4-email' }),
          skipBrowserRedirect: true,
        },
      });

      if (error) throw error;
      if (!data.url) throw new Error('No OAuth URL returned');

      const result = await WebBrowser.openAuthSessionAsync(
        data.url,
        makeRedirectUri({ scheme: 'jobber', path: 'onboarding/step4-email' }),
      );

      if (result.type === 'success') {
        const params = new URL(result.url).searchParams;
        const accessToken = params.get('access_token');
        if (accessToken) {
          const { data: { session } } = await supabase.auth.getSession();
          if (session) {
            await supabase
              .from('users')
              .update({
                email_provider: 'gmail',
                email_oauth_token: accessToken,
              })
              .eq('id', session.user.id);
          }
          mergeDraft({ email_provider: 'gmail', email_oauth_token: accessToken });
          setConnected('gmail');
        }
      }
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Could not connect Gmail');
    } finally {
      setConnecting(null);
    }
  }

  async function connectOutlook() {
    setConnecting('outlook');
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'azure',
        options: {
          scopes: 'https://graph.microsoft.com/Mail.Send offline_access',
          redirectTo: makeRedirectUri({ scheme: 'jobber', path: 'onboarding/step4-email' }),
          skipBrowserRedirect: true,
        },
      });

      if (error) throw error;
      if (!data.url) throw new Error('No OAuth URL returned');

      const result = await WebBrowser.openAuthSessionAsync(
        data.url,
        makeRedirectUri({ scheme: 'jobber', path: 'onboarding/step4-email' }),
      );

      if (result.type === 'success') {
        const params = new URL(result.url).searchParams;
        const accessToken = params.get('access_token');
        if (accessToken) {
          const { data: { session } } = await supabase.auth.getSession();
          if (session) {
            await supabase
              .from('users')
              .update({
                email_provider: 'outlook',
                email_oauth_token: accessToken,
              })
              .eq('id', session.user.id);
          }
          mergeDraft({ email_provider: 'outlook', email_oauth_token: accessToken });
          setConnected('outlook');
        }
      }
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Could not connect Outlook');
    } finally {
      setConnecting(null);
    }
  }

  function handleSkip() {
    router.push('/onboarding/step5-ready');
  }

  function handleContinue() {
    router.push('/onboarding/step5-ready');
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.inner}>
        <Text style={styles.heading}>Connect your email</Text>
        <Text style={styles.body}>
          Jobber sends job applications from your real email address — so replies go straight to you.
        </Text>

        <View style={styles.card}>
          <TouchableOpacity
            style={[styles.providerButton, connected === 'gmail' && styles.connected]}
            onPress={connectGmail}
            disabled={!!connecting || !!connected}
          >
            {connecting === 'gmail' ? (
              <ActivityIndicator color={colors.accent} size="small" />
            ) : (
              <GoogleLogo size={22} color={connected === 'gmail' ? colors.status.interview : colors.text.primary} weight="bold" />
            )}
            <Text style={[styles.providerText, connected === 'gmail' && { color: colors.status.interview }]}>
              {connected === 'gmail' ? 'Gmail connected ✓' : 'Connect Gmail'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.providerButton, connected === 'outlook' && styles.connected]}
            onPress={connectOutlook}
            disabled={!!connecting || !!connected}
          >
            {connecting === 'outlook' ? (
              <ActivityIndicator color={colors.accent} size="small" />
            ) : (
              <MicrosoftOutlookLogo size={22} color={connected === 'outlook' ? colors.status.interview : colors.text.primary} />
            )}
            <Text style={[styles.providerText, connected === 'outlook' && { color: colors.status.interview }]}>
              {connected === 'outlook' ? 'Outlook connected ✓' : 'Connect Outlook'}
            </Text>
          </TouchableOpacity>
        </View>

        {connected ? (
          <TouchableOpacity style={styles.button} onPress={handleContinue}>
            <Text style={styles.buttonText}>Continue →</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.skipButton} onPress={handleSkip}>
            <Text style={styles.skipText}>Skip for now</Text>
            <ArrowRight size={14} color={colors.text.secondary} />
          </TouchableOpacity>
        )}

        {!connected && (
          <Text style={styles.skipHint}>
            Email applications won't be available until connected. You can connect from Profile later.
          </Text>
        )}

        <Text style={styles.step}>Step 4 of 5</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  inner: { flex: 1, justifyContent: 'center', padding: spacing[5] },
  heading: {
    fontFamily: typography.serif,
    fontSize: 26,
    fontStyle: 'italic',
    color: colors.text.primary,
    marginBottom: spacing[2],
  },
  body: {
    fontFamily: typography.sans,
    fontSize: 14,
    color: colors.text.secondary,
    lineHeight: 22,
    marginBottom: spacing[6],
  },
  card: {
    gap: spacing[3],
    marginBottom: spacing[6],
  },
  providerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing[4],
    borderWidth: 1.5,
    borderColor: colors.border,
    ...shadows.card,
  },
  connected: {
    borderColor: colors.status.interview,
    backgroundColor: colors.status.interviewLight,
  },
  providerText: {
    fontFamily: typography.sansMedium,
    fontSize: 15,
    color: colors.text.primary,
  },
  button: {
    backgroundColor: colors.accent,
    borderRadius: radii.pill,
    padding: spacing[4],
    alignItems: 'center',
    marginBottom: spacing[3],
    ...shadows.card,
  },
  buttonText: {
    fontFamily: typography.sansBold,
    fontSize: 15,
    color: colors.text.onAccent,
  },
  skipButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[1],
    padding: spacing[3],
    marginBottom: spacing[3],
  },
  skipText: {
    fontFamily: typography.sans,
    fontSize: 14,
    color: colors.text.secondary,
  },
  skipHint: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: colors.text.muted,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: spacing[5],
  },
  step: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: colors.text.muted,
    textAlign: 'center',
  },
});
