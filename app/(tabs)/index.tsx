import { useRef, useCallback, useState, useEffect, Animated } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Swiper from 'react-native-deck-swiper';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { supabase } from '../../src/lib/supabase';
import { useJobs } from '../../src/hooks/useJobs';
import { useAuthStore } from '../../src/stores/authStore';
import { useProfileStore } from '../../src/stores/profileStore';
import { JobCard } from '../../src/components/JobCard';
import { colors, typography, spacing, radii } from '../../src/theme';
import { ArrowsClockwise, MagicWand } from 'phosphor-react-native';
import type { JobWithScore } from '../../src/types';

const { width, height } = Dimensions.get('window');
const CARD_WIDTH = width - spacing[5] * 2;
const CARD_HEIGHT = height * 0.72;

export default function SwipeScreen() {
  const { jobs, loading, error, refresh } = useJobs();
  const { user } = useAuthStore();
  const { profile } = useProfileStore();
  const userSkills = profile?.skills ?? user?.skills ?? [];
  const swiperRef = useRef<any>(null);
  const router = useRouter();
  const [allSwiped, setAllSwiped] = useState(false);
  const [clawing, setClawing] = useState(false);
  const [clawResult, setClawResult] = useState<string | null>(null);
  const [swiperKey, setSwiperKey] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const hintAnim = useRef(new Animated.Value(0)).current;

  // Clear the claw result toast after 3 seconds
  useEffect(() => {
    if (!clawResult) return;
    const t = setTimeout(() => setClawResult(null), 3000);
    return () => clearTimeout(t);
  }, [clawResult]);

  // Show swipe hint once per session when cards are ready
  useEffect(() => {
    if (loading || jobs.length === 0 || allSwiped) return;
    const t = setTimeout(() => {
      setShowHint(true);
      Animated.loop(
        Animated.sequence([
          Animated.timing(hintAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
          Animated.timing(hintAnim, { toValue: -1, duration: 600, useNativeDriver: true }),
          Animated.timing(hintAnim, { toValue: 0, duration: 300, useNativeDriver: true }),
          Animated.delay(400),
        ]),
        { iterations: 4 },
      ).start(() => setShowHint(false));
    }, 800);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, jobs.length > 0]);

  const dismissHint = useCallback(() => {
    hintAnim.stopAnimation();
    setShowHint(false);
  }, [hintAnim]);

  const handleRefresh = useCallback(() => {
    setAllSwiped(false);
    setSwiperKey((k) => k + 1);
    refresh();
  }, [refresh]);

  const handleClaw = useCallback(async () => {
    setClawing(true);
    setClawResult(null);
    try {
      const { data, error } = await supabase.functions.invoke('claw-jobs');
      if (error) throw error;
      const inserted = data?.inserted ?? 0;
      setClawResult(inserted > 0 ? `${inserted} new matches found!` : 'No new matches found');
      if (inserted > 0) {
        setAllSwiped(false);
        setSwiperKey((k) => k + 1);
        refresh();
      }
    } catch {
      setClawResult('Could not fetch more jobs');
    } finally {
      setClawing(false);
    }
  }, [refresh]);

  const recordSwipe = useCallback(
    async (job: JobWithScore, direction: 'left' | 'right') => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      await supabase.from('swipes').upsert({
        user_id: session.user.id,
        job_id: job.id,
        direction,
      });
    },
    [],
  );

  const onSwipedLeft = useCallback(
    (index: number) => {
      dismissHint();
      const job = jobs[index] as any;
      if (!job || job.__divider) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      recordSwipe(job, 'left');
    },
    [jobs, recordSwipe, dismissHint],
  );

  const onSwipedRight = useCallback(
    (index: number) => {
      dismissHint();
      const job = jobs[index] as any;
      if (!job || job.__divider) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      recordSwipe(job, 'right');
      router.push({ pathname: '/apply/review', params: { jobId: job.id, matchScore: String(job.score) } } as any);
    },
    [jobs, recordSwipe, router, dismissHint],
  );

  const todayCount = jobs.filter(
    (j: any) => !j.__divider && new Date(j.fetched_at).toDateString() === new Date().toDateString(),
  ).length;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.wordmark}>Jobber</Text>
          {todayCount > 0 && (
            <Text style={styles.newMatches}>{todayCount} new matches today</Text>
          )}
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={handleClaw}
            disabled={clawing || loading}
            style={[styles.clawButton, (clawing || loading) && { opacity: 0.5 }]}
          >
            {clawing ? (
              <ActivityIndicator size="small" color={colors.text.onAccent} />
            ) : (
              <MagicWand size={14} color={colors.text.onAccent} weight="fill" />
            )}
            <Text style={styles.clawText}>{clawing ? 'Finding…' : 'Find more'}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={handleRefresh} disabled={loading} style={{ opacity: loading ? 0.4 : 1 }}>
            <ArrowsClockwise size={22} color={colors.accent} />
          </TouchableOpacity>
        </View>
      </View>
      {clawResult ? (
        <View style={styles.clawToast}>
          <Text style={styles.clawToastText}>{clawResult}</Text>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} size="large" />
          <Text style={styles.loadingText}>Finding your matches...</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : jobs.length === 0 || allSwiped ? (
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>You're all caught up</Text>
          <Text style={styles.emptySubtitle}>New jobs arrive daily — check back tomorrow</Text>
          <TouchableOpacity onPress={handleRefresh} style={{ marginTop: spacing[4] }}>
            <Text style={{ fontFamily: typography.sansMedium, fontSize: 14, color: colors.accent }}>Refresh</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.swiperContainer}>
          {showHint && (
            <Animated.View
              style={[
                styles.swipeHint,
                { transform: [{ translateX: Animated.multiply(hintAnim, 24) }] },
              ]}
              pointerEvents="none"
            >
              <Text style={styles.swipeHintLeft}>← Skip</Text>
              <Text style={styles.swipeHintCenter}>swipe to navigate</Text>
              <Text style={styles.swipeHintRight}>Apply →</Text>
            </Animated.View>
          )}
          <Swiper
            key={swiperKey}
            ref={swiperRef}
            cards={jobs}
            renderCard={(job: any) => {
              if (!job) return <View style={styles.emptyCard} />;
              if (job.__divider) {
                return (
                  <View style={[styles.dividerCard, { width: CARD_WIDTH, height: CARD_HEIGHT }]}>
                    <Text style={styles.dividerTitle}>Explore more jobs</Text>
                    <Text style={styles.dividerSub}>These may not match your skills but could be worth a look</Text>
                  </View>
                );
              }
              return (
                <View style={{ width: CARD_WIDTH, height: CARD_HEIGHT }}>
                  <JobCard job={job} userSkills={userSkills} />
                </View>
              );
            }}
            onSwipedLeft={onSwipedLeft}
            onSwipedRight={onSwipedRight}
            onSwipedAll={() => setAllSwiped(true)}
            cardIndex={0}
            backgroundColor="transparent"
            stackSize={3}
            animateCardOpacity
            swipeBackCard={false}
            horizontalSwipe
            verticalSwipe={false}
            cardVerticalMargin={0}
            cardHorizontalMargin={0}
            containerStyle={styles.swiperInner}
            overlayLabels={{
              left: {
                title: 'SKIP',
                style: {
                  label: {
                    backgroundColor: 'transparent',
                    borderColor: colors.status.rejected,
                    color: colors.status.rejected,
                    borderWidth: 2,
                    fontSize: 24,
                    fontFamily: typography.sansBold,
                    borderRadius: radii.sm,
                    padding: spacing[2],
                  },
                  wrapper: {
                    flexDirection: 'column',
                    alignItems: 'flex-end',
                    justifyContent: 'flex-start',
                    marginTop: 20,
                    marginLeft: -20,
                  },
                },
              },
              right: {
                title: 'APPLY',
                style: {
                  label: {
                    backgroundColor: 'transparent',
                    borderColor: colors.accent,
                    color: colors.accent,
                    borderWidth: 2,
                    fontSize: 24,
                    fontFamily: typography.sansBold,
                    borderRadius: radii.sm,
                    padding: spacing[2],
                  },
                  wrapper: {
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    justifyContent: 'flex-start',
                    marginTop: 20,
                    marginLeft: 20,
                  },
                },
              },
            }}
          />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    paddingHorizontal: spacing[5],
    paddingVertical: spacing[4],
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  wordmark: {
    fontFamily: typography.serif,
    fontSize: 26,
    fontStyle: 'italic',
    color: colors.accent,
  },
  newMatches: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: colors.text.secondary,
    marginTop: 2,
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  clawButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
    backgroundColor: colors.accent,
    borderRadius: radii.pill,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
  },
  clawText: {
    fontFamily: typography.sansMedium,
    fontSize: 12,
    color: colors.text.onAccent,
  },
  clawToast: {
    marginHorizontal: spacing[5],
    marginBottom: spacing[2],
    backgroundColor: colors.accent,
    borderRadius: radii.md,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
    alignItems: 'center',
  },
  clawToastText: {
    fontFamily: typography.sansMedium,
    fontSize: 13,
    color: colors.text.onAccent,
  },
  swiperContainer: { flex: 1, alignItems: 'center', paddingTop: spacing[4] },
  swiperInner: { alignItems: 'center' },
  emptyCard: { width: CARD_WIDTH, height: CARD_HEIGHT },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing[5],
  },
  loadingText: {
    fontFamily: typography.sans,
    fontSize: 14,
    color: colors.text.secondary,
    marginTop: spacing[3],
  },
  errorText: {
    fontFamily: typography.sans,
    fontSize: 14,
    color: colors.status.rejected,
    textAlign: 'center',
  },
  emptyTitle: {
    fontFamily: typography.serif,
    fontSize: 22,
    fontStyle: 'italic',
    color: colors.text.primary,
    marginBottom: spacing[2],
  },
  emptySubtitle: {
    fontFamily: typography.sans,
    fontSize: 14,
    color: colors.text.secondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  dividerCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing[8],
    gap: spacing[3],
  },
  dividerTitle: {
    fontFamily: typography.serif,
    fontSize: 22,
    fontStyle: 'italic',
    color: colors.text.primary,
    textAlign: 'center',
  },
  dividerSub: {
    fontFamily: typography.sans,
    fontSize: 14,
    color: colors.text.secondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  swipeHint: {
    position: 'absolute',
    bottom: spacing[6],
    left: spacing[5],
    right: spacing[5],
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    zIndex: 100,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: radii.md,
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[4],
  },
  swipeHintLeft: {
    fontFamily: typography.sansMedium,
    fontSize: 14,
    color: colors.status.rejected,
  },
  swipeHintCenter: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: 'rgba(255,255,255,0.6)',
  },
  swipeHintRight: {
    fontFamily: typography.sansMedium,
    fontSize: 14,
    color: colors.accent,
  },
});
