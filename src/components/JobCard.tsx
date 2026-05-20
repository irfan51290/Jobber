import React from 'react';
import { View, Text, StyleSheet, Image } from 'react-native';
import { MapPin, Briefcase, Buildings, Sparkle } from 'phosphor-react-native';
import { colors, typography, spacing, radii, shadows } from '../theme';
import type { JobWithScore } from '../types';

interface JobCardProps {
  job: JobWithScore;
  userSkills: string[];
}

function formatSalary(min: number | null, max: number | null): string | null {
  if (!min && !max) return null;
  const fmt = (n: number) => `$${Math.round(n / 1000)}k`;
  if (min && max) return `${fmt(min)} – ${fmt(max)}`;
  if (min) return `${fmt(min)}+`;
  if (max) return `Up to ${fmt(max)}`;
  return null;
}

export function JobCard({ job, userSkills }: JobCardProps) {
  const userSkillSet = new Set(userSkills.map((s) => s.toLowerCase()));
  const salary = formatSalary(job.salary_min, job.salary_max);

  return (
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
          <Text style={styles.matchText}>{job.score}%</Text>
        </View>
      </View>

      {/* Title */}
      <Text style={styles.title}>{job.title}</Text>

      {/* Salary */}
      {salary && (
        <View style={styles.salaryRow}>
          <Briefcase size={13} color={colors.text.secondary} />
          <Text style={styles.salary}>{salary}</Text>
        </View>
      )}

      {/* Skills */}
      <View style={styles.skillsRow}>
        {job.skills.slice(0, 6).map((skill) => {
          const isMatch = userSkillSet.has(skill.toLowerCase());
          return (
            <View
              key={skill}
              style={[styles.skillTag, isMatch && styles.skillTagMatch]}
            >
              <Text style={[styles.skillText, isMatch && styles.skillTextMatch]}>
                {skill}
              </Text>
            </View>
          );
        })}
      </View>

      {/* Why you match strip */}
      {job.why_blurb && (
        <View style={styles.whyStrip}>
          <Sparkle size={12} color={colors.accent} weight="fill" />
          <Text style={styles.whyText} numberOfLines={2}>{job.why_blurb}</Text>
        </View>
      )}

      {/* Swipe hint */}
      <View style={styles.swipeHints}>
        <Text style={styles.swipeHintLeft}>✕ Skip</Text>
        <Text style={styles.swipeHintRight}>Apply ✓</Text>
      </View>
    </View>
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
    marginBottom: spacing[4],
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
  company: {
    fontFamily: typography.sansMedium,
    fontSize: 14,
    color: colors.text.primary,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 2,
  },
  location: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: colors.text.muted,
  },
  remoteBadge: {
    backgroundColor: colors.accentLight,
    borderRadius: radii.pill,
    paddingHorizontal: 6,
    paddingVertical: 1,
    marginLeft: 4,
  },
  remoteBadgeText: {
    fontFamily: typography.sansMedium,
    fontSize: 10,
    color: colors.accent,
  },
  matchBadge: {
    backgroundColor: colors.accent,
    borderRadius: radii.pill,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1],
    minWidth: 52,
    alignItems: 'center',
  },
  matchText: {
    fontFamily: typography.sansBold,
    fontSize: 13,
    color: colors.text.onAccent,
  },
  title: {
    fontFamily: typography.serif,
    fontSize: 22,
    fontStyle: 'italic',
    color: colors.text.primary,
    marginBottom: spacing[2],
    lineHeight: 28,
  },
  salaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: spacing[4],
  },
  salary: {
    fontFamily: typography.sansMedium,
    fontSize: 13,
    color: colors.text.secondary,
  },
  skillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[1],
    marginBottom: spacing[4],
  },
  skillTag: {
    backgroundColor: colors.background,
    borderRadius: radii.pill,
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[1],
    borderWidth: 1,
    borderColor: colors.border,
  },
  skillTagMatch: {
    backgroundColor: colors.accentLight,
    borderColor: colors.accentBorder,
  },
  skillText: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: colors.text.secondary,
  },
  skillTextMatch: {
    color: colors.accent,
    fontFamily: typography.sansMedium,
  },
  whyStrip: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[2],
    backgroundColor: colors.accentLight,
    borderRadius: radii.md,
    padding: spacing[3],
    marginBottom: spacing[4],
  },
  whyText: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: colors.text.primary,
    lineHeight: 18,
    flex: 1,
  },
  swipeHints: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 'auto',
  },
  swipeHintLeft: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: colors.text.muted,
  },
  swipeHintRight: {
    fontFamily: typography.sansMedium,
    fontSize: 12,
    color: colors.accent,
  },
});
