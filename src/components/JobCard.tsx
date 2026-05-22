import React, { useState } from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity, Modal, ScrollView, SafeAreaView } from 'react-native';
import { MapPin, Briefcase, Buildings, Sparkle, X, ArrowSquareOut, Clock } from 'phosphor-react-native';
import { colors, typography, spacing, radii, shadows } from '../theme';
import type { JobWithScore } from '../types';

interface JobCardProps {
  job: JobWithScore;
  userSkills: string[];
}

function formatSalary(min: number | null, max: number | null): string | null {
  if (!min && !max) return null;
  const fmt = (n: number) => `$${n.toLocaleString()}/mo`;
  if (min && max) return `${fmt(min)} – ${fmt(max)}`;
  if (min) return `${fmt(min)}+`;
  if (max) return `Up to ${fmt(max)}`;
  return null;
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  if (days < 30) return `${Math.floor(days / 7)}w ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

const SOURCE_LABEL: Record<string, string> = {
  mycareersfuture: 'MyCareersFuture',
  remotive: 'Remotive',
  adzuna: 'Adzuna',
};

const APPLY_LABEL: Record<string, string> = {
  easy_apply: 'Easy Apply',
  email: 'Email',
  url: 'Apply Online',
};

export function JobCard({ job, userSkills }: JobCardProps) {
  const [descModal, setDescModal] = useState(false);
  const userSkillSet = new Set(userSkills.map((s) => s.toLowerCase()));
  const salary = formatSalary(job.salary_min, job.salary_max);

  return (
    <>
      <View style={styles.card}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.companyInfo}>
            {job.company_logo_url ? (
              <Image source={{ uri: job.company_logo_url }} style={styles.logo} />
            ) : (
              <View style={styles.logoPlaceholder}>
                <Buildings size={20} color={colors.text.muted} />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.company} numberOfLines={1}>{job.company}</Text>
              <View style={styles.locationRow}>
                <MapPin size={11} color={colors.text.muted} />
                <Text style={styles.location}>{job.location}</Text>
                {job.remote && (
                  <View style={styles.remoteBadge}>
                    <Text style={styles.remoteBadgeText}>Remote</Text>
                  </View>
                )}
              </View>
            </View>
          </View>
          <View style={styles.matchBadge}>
            <Text style={styles.matchScore}>{job.score}%</Text>
            <Text style={styles.matchLabel}>Match</Text>
          </View>
        </View>

        {/* Title */}
        <Text style={styles.title}>{job.title}</Text>

        {/* Meta row: salary + posted + source */}
        <View style={styles.metaRow}>
          {salary ? (
            <View style={styles.metaChip}>
              <Briefcase size={11} color={colors.text.secondary} />
              <Text style={styles.metaText}>{salary}</Text>
            </View>
          ) : (
            <View style={styles.metaChip}>
              <Briefcase size={11} color={colors.text.muted} />
              <Text style={[styles.metaText, { color: colors.text.muted }]}>Salary not listed</Text>
            </View>
          )}
          <View style={styles.metaChip}>
            <Clock size={11} color={colors.text.secondary} />
            <Text style={styles.metaText}>{timeAgo(job.fetched_at)}</Text>
          </View>
          {job.apply_method && (
            <View style={[styles.metaChip, styles.applyChip]}>
              <ArrowSquareOut size={11} color={colors.accent} />
              <Text style={[styles.metaText, { color: colors.accent }]}>{APPLY_LABEL[job.apply_method] ?? job.apply_method}</Text>
            </View>
          )}
        </View>

        {/* Skills */}
        <View style={styles.skillsRow}>
          {job.skills.slice(0, 8).map((skill) => {
            const isMatch = userSkillSet.has(skill.toLowerCase());
            return (
              <View key={skill} style={[styles.skillTag, isMatch && styles.skillTagMatch]}>
                <Text style={[styles.skillText, isMatch && styles.skillTextMatch]}>{skill}</Text>
              </View>
            );
          })}
          {job.skills.length === 0 && (
            <Text style={[styles.metaText, { color: colors.text.muted }]}>No skills listed</Text>
          )}
        </View>

        {/* Description */}
        {job.description ? (
          <TouchableOpacity onPress={() => setDescModal(true)} activeOpacity={0.8}>
            <Text style={styles.description} numberOfLines={5}>{job.description}</Text>
            <Text style={styles.readMore}>Read full description →</Text>
          </TouchableOpacity>
        ) : null}

        {/* Why you match strip */}
        {job.why_blurb && (
          <View style={styles.whyStrip}>
            <Sparkle size={12} color={colors.accent} weight="fill" />
            <Text style={styles.whyText} numberOfLines={2}>{job.why_blurb}</Text>
          </View>
        )}

        {/* Source */}
        {job.source && (
          <Text style={styles.source}>via {SOURCE_LABEL[job.source] ?? job.source}</Text>
        )}

      </View>

      {/* Full description modal */}
      <Modal visible={descModal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={styles.modal}>
          <View style={styles.modalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalTitle} numberOfLines={2}>{job.title}</Text>
              <Text style={styles.modalCompany}>{job.company}</Text>
            </View>
            <TouchableOpacity onPress={() => setDescModal(false)} style={styles.closeBtn}>
              <X size={20} color={colors.text.primary} />
            </TouchableOpacity>
          </View>
          {salary && (
            <View style={[styles.metaChip, { marginHorizontal: spacing[5], marginBottom: spacing[3] }]}>
              <Briefcase size={11} color={colors.text.secondary} />
              <Text style={styles.metaText}>{salary}</Text>
            </View>
          )}
          <ScrollView contentContainerStyle={styles.modalBody}>
            <Text style={styles.modalDesc}>{job.description}</Text>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing[5],
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.elevated,
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing[3],
  },
  companyInfo: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[3],
    flex: 1,
    marginRight: spacing[3],
  },
  logo: { width: 44, height: 44, borderRadius: radii.sm, borderWidth: 1, borderColor: colors.border },
  logoPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: radii.sm,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  company: { fontFamily: typography.sansMedium, fontSize: 14, color: colors.text.primary },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
  location: { fontFamily: typography.sans, fontSize: 12, color: colors.text.muted },
  remoteBadge: {
    backgroundColor: colors.accentLight,
    borderRadius: radii.pill,
    paddingHorizontal: 6,
    paddingVertical: 1,
    marginLeft: 4,
  },
  remoteBadgeText: { fontFamily: typography.sansMedium, fontSize: 10, color: colors.accent },
  matchBadge: {
    backgroundColor: colors.accent,
    borderRadius: radii.md,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1],
    minWidth: 52,
    alignItems: 'center',
  },
  matchScore: { fontFamily: typography.sansBold, fontSize: 14, color: colors.text.onAccent },
  matchLabel: { fontFamily: typography.sans, fontSize: 9, color: colors.text.onAccent, opacity: 0.85, letterSpacing: 0.5 },
  title: {
    fontFamily: typography.serif,
    fontSize: 22,
    fontStyle: 'italic',
    color: colors.text.primary,
    marginBottom: spacing[3],
    lineHeight: 28,
  },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginBottom: spacing[3] },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.background,
    borderRadius: radii.pill,
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[1],
    borderWidth: 1,
    borderColor: colors.border,
  },
  applyChip: { backgroundColor: colors.accentLight, borderColor: colors.accentBorder },
  metaText: { fontFamily: typography.sans, fontSize: 11, color: colors.text.secondary },
  skillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[1], marginBottom: spacing[3] },
  skillTag: {
    backgroundColor: colors.background,
    borderRadius: radii.pill,
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[1],
    borderWidth: 1,
    borderColor: colors.border,
  },
  skillTagMatch: { backgroundColor: colors.accentLight, borderColor: colors.accentBorder },
  skillText: { fontFamily: typography.sans, fontSize: 12, color: colors.text.secondary },
  skillTextMatch: { color: colors.accent, fontFamily: typography.sansMedium },
  description: {
    fontFamily: typography.sans,
    fontSize: 13,
    color: colors.text.secondary,
    lineHeight: 20,
    marginBottom: spacing[1],
  },
  readMore: {
    fontFamily: typography.sansMedium,
    fontSize: 12,
    color: colors.accent,
    marginBottom: spacing[3],
  },
  whyStrip: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[2],
    backgroundColor: colors.accentLight,
    borderRadius: radii.md,
    padding: spacing[3],
    marginBottom: spacing[2],
  },
  whyText: { fontFamily: typography.sans, fontSize: 12, color: colors.text.primary, lineHeight: 18, flex: 1 },
  source: {
    fontFamily: typography.sans,
    fontSize: 11,
    color: colors.text.muted,
    textAlign: 'right',
    marginBottom: spacing[2],
  },
  modal: { flex: 1, backgroundColor: colors.background },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: spacing[5],
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing[3],
  },
  modalTitle: { fontFamily: typography.serif, fontSize: 20, fontStyle: 'italic', color: colors.text.primary },
  modalCompany: { fontFamily: typography.sans, fontSize: 13, color: colors.text.secondary, marginTop: 2 },
  closeBtn: { padding: spacing[2] },
  modalBody: { padding: spacing[5] },
  modalDesc: { fontFamily: typography.sans, fontSize: 14, color: colors.text.primary, lineHeight: 22 },
});
