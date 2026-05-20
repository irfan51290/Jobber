import { useRef, useCallback } from 'react';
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
import { JobCard } from '../../src/components/JobCard';
import { colors, typography, spacing, radii } from '../../src/theme';
import type { JobWithScore } from '../../src/types';

const { width } = Dimensions.get('window');
const CARD_WIDTH = width - spacing[5] * 2;
const CARD_HEIGHT = 480;

export default function SwipeScreen() {
  const { jobs, loading, error, removeJob } = useJobs();
  const { user } = useAuthStore();
  const swiperRef = useRef<any>(null);
  const router = useRouter();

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
      const job = jobs[index];
      if (!job) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      recordSwipe(job, 'left');
      removeJob(job.id);
    },
    [jobs, recordSwipe, removeJob],
  );

  const onSwipedRight = useCallback(
    (index: number) => {
      const job = jobs[index];
      if (!job) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      recordSwipe(job, 'right');
      removeJob(job.id);
      router.push({ pathname: '/apply/review', params: { jobId: job.id } } as any);
    },
    [jobs, recordSwipe, removeJob, router],
  );

  const todayCount = jobs.filter(
    (j) => new Date(j.fetched_at).toDateString() === new Date().toDateString(),
  ).length;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.wordmark}>jobber</Text>
        {todayCount > 0 && (
          <Text style={styles.newMatches}>{todayCount} new matches today</Text>
        )}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} size="large" />
          <Text style={styles.loadingText}>Finding your matches...</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : jobs.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>You're all caught up</Text>
          <Text style={styles.emptySubtitle}>New jobs arrive daily — check back tomorrow</Text>
        </View>
      ) : (
        <View style={styles.swiperContainer}>
          <Swiper
            ref={swiperRef}
            cards={jobs}
            renderCard={(job: JobWithScore | undefined) => {
              if (!job) return <View style={styles.emptyCard} />;
              return (
                <View style={{ width: CARD_WIDTH, height: CARD_HEIGHT }}>
                  <JobCard job={job} userSkills={user?.skills ?? []} />
                </View>
              );
            }}
            onSwipedLeft={onSwipedLeft}
            onSwipedRight={onSwipedRight}
            cardIndex={0}
            backgroundColor="transparent"
            stackSize={3}
            stackSeparation={14}
            stackScale={4}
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
});
