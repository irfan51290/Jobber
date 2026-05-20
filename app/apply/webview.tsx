import { useEffect, useRef, useState } from 'react';
import type { User } from '../../src/types';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { supabase } from '../../src/lib/supabase';
import { useProfileStore } from '../../src/stores/profileStore';
import { colors, typography, spacing, radii } from '../../src/theme';
import { X, Check } from 'phosphor-react-native';

// JS to inject into job application forms to auto-fill known fields
const AUTOFILL_JS = (profile: User | null) => `
(function() {
  const fields = {
    name: ${JSON.stringify(profile?.name ?? '')},
    email: ${JSON.stringify(profile?.email ?? '')},
    phone: ${JSON.stringify(profile?.phone ?? '')},
    linkedin: ${JSON.stringify(profile?.linkedin_url ?? '')},
  };

  function fill(selector, value) {
    const el = document.querySelector(selector);
    if (el && value) {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  // Common field selectors
  fill('input[name="name"], input[id*="name"], input[placeholder*="name" i]', fields.name);
  fill('input[name="email"], input[type="email"], input[id*="email"]', fields.email);
  fill('input[name="phone"], input[type="tel"], input[id*="phone"]', fields.phone);
  fill('input[name="linkedin"], input[id*="linkedin"], input[placeholder*="linkedin" i]', fields.linkedin);

  console.log('[jobber] Autofill complete');
})();
`;

export default function WebviewScreen() {
  const { url, applicationId, jobTitle, company } = useLocalSearchParams<{
    url: string;
    applicationId: string;
    jobTitle: string;
    company: string;
  }>();
  const router = useRouter();
  const { profile } = useProfileStore();
  const webviewRef = useRef<WebView>(null);
  const hasInjected = useRef(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!url) router.back();
  }, [url, router]);

  async function handleDone() {
    if (!applicationId) return;
    const { error } = await supabase
      .from('applications')
      .update({ status: 'applied' })
      .eq('id', applicationId);
    if (error) return; // RLS blocked or not found — don't navigate as if successful
    router.replace('/(tabs)/applied');
  }

  if (!url) return null;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconButton}>
          <X size={20} color={colors.text.primary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>{jobTitle}</Text>
          <Text style={styles.headerSub}>{company}</Text>
        </View>
        <TouchableOpacity style={styles.doneButton} onPress={handleDone}>
          <Check size={16} color={colors.text.onAccent} weight="bold" />
          <Text style={styles.doneText}>Applied</Text>
        </TouchableOpacity>
      </View>

      {loading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      )}

      <WebView
        ref={webviewRef}
        source={{ uri: url }}
        style={{ flex: 1 }}
        onLoadEnd={() => {
          setLoading(false);
          if (!hasInjected.current) {
            hasInjected.current = true;
            webviewRef.current?.injectJavaScript(AUTOFILL_JS(profile));
          }
        }}
        javaScriptEnabled
        domStorageEnabled
        allowsInlineMediaPlayback
        userAgent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing[3],
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing[3],
  },
  iconButton: { padding: spacing[1] },
  headerTitle: {
    fontFamily: typography.sansMedium,
    fontSize: 14,
    color: colors.text.primary,
  },
  headerSub: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: colors.text.secondary,
  },
  doneButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
    backgroundColor: colors.status.interview,
    borderRadius: radii.pill,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
  },
  doneText: {
    fontFamily: typography.sansBold,
    fontSize: 13,
    color: colors.text.onAccent,
  },
  loadingOverlay: {
    position: 'absolute',
    top: 60,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
    zIndex: 10,
  },
});
