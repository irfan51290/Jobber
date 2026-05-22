import { useEffect, useState, useCallback, useRef } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  ActivityIndicator, Alert, TextInput, Modal, KeyboardAvoidingView,
  Platform, Image, FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import { supabase } from '../../src/lib/supabase';
import { colors, typography, spacing, radii, shadows } from '../../src/theme';
import type { TailoredResumeDiff, Job, ResumeScoreBreakdown, FitConnection } from '../../src/types';
import type { ResumeData, ResumeExperience, ResumeEducation, ResumeProject } from '../../src/types';
import { X, PaperPlaneTilt, PencilSimple, ArrowsClockwise, Check, Plus, Trash, CaretDown, CaretUp, Eye, DownloadSimple } from 'phosphor-react-native';
import { WebView } from 'react-native-webview';

type Tab = 'resume' | 'cover';
type EditSection = 'summary' | 'cover' | 'skills' | { type: 'exp'; index: number } | { type: 'proj'; index: number };

interface DraftExp extends ResumeExperience {}
interface DraftResume {
  summary: string;
  coverLetter: string;
  skills: string[];
  experience: DraftExp[];
  education: ResumeEducation[];
  projects: ResumeProject[];
}

interface Profile {
  name: string;
  email: string;
  phone: string | null;
  linkedin_url: string | null;
  current_role: string | null;
  skills: string[];
  cover_letter_template: string | null;
  profile_data: ResumeData | null;
}

function buildDraft(diff: TailoredResumeDiff | null, profile: Profile | null): DraftResume {
  const rd = profile?.profile_data ?? null;
  const experience: DraftExp[] = (rd?.experience ?? []).map((exp, i) => {
    const safeBullets = exp.bullets ?? [];
    const tailored = diff?.bullets?.find((b) => b.section === 'Experience' && b.index === i);
    if (!tailored) return { ...exp, bullets: safeBullets };
    if (tailored.tailored_bullets?.length) return { ...exp, bullets: tailored.tailored_bullets };
    if (safeBullets.length > 0 && tailored.tailored)
      return { ...exp, bullets: [tailored.tailored, ...safeBullets.slice(1)] };
    return { ...exp, bullets: safeBullets };
  });
  const projects: ResumeProject[] = (rd?.projects ?? []).map((proj, i) => {
    const safeBullets = proj.bullets ?? [];
    const tailored = diff?.bullets?.find((b) => b.section === 'Projects' && b.index === i);
    if (!tailored) return { ...proj, bullets: safeBullets };
    if (tailored.tailored_bullets?.length) return { ...proj, bullets: tailored.tailored_bullets };
    if (safeBullets.length > 0 && tailored.tailored)
      return { ...proj, bullets: [tailored.tailored, ...safeBullets.slice(1)] };
    return { ...proj, bullets: safeBullets };
  });
  return {
    summary: diff?.summary?.tailored ?? profile?.cover_letter_template ?? '',
    coverLetter: diff?.cover_letter?.tailored ?? profile?.cover_letter_template ?? '',
    skills: diff?.skills_reordered?.length ? diff.skills_reordered : (profile?.skills ?? []),
    experience,
    education: rd?.education ?? [],
    projects,
  };
}

export default function ReviewScreen() {
  const { jobId, matchScore: matchScoreParam } = useLocalSearchParams<{ jobId: string; matchScore?: string }>();
  const matchScore = matchScoreParam ? Number(matchScoreParam) : undefined;
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [sending, setSending] = useState(false);
  const [diff, setDiff] = useState<TailoredResumeDiff | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftResume | null>(null);
  const [prevDraft, setPrevDraft] = useState<DraftResume | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>('resume');
  const [editSection, setEditSection] = useState<EditSection | null>(null);
  const [scoreOpen, setScoreOpen] = useState(false);
  const [sectionPickerOpen, setSectionPickerOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const cachedAvatarBase64 = useRef<string | undefined>(undefined);

  const loadTailor = useCallback(async (improvementContext?: { currentScore: number; tips: string[] }) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('Not authenticated');

    const [{ data: jobData, error: jobError }, tailorResult, { data: profileData }] = await Promise.all([
      supabase.from('jobs').select('*').eq('id', jobId).single(),
      supabase.functions.invoke('tailor-resume', { body: { jobId, improvementContext, matchScore } }),
      supabase.from('users')
        .select('name, email, phone, linkedin_url, current_role, skills, cover_letter_template, profile_data')
        .eq('id', session.user.id)
        .single(),
    ]);

    if (jobError) throw jobError;
    if (!jobData) throw new Error('Job not found');
    if (tailorResult.error) throw tailorResult.error;

    const newDiff = tailorResult.data?.data as TailoredResumeDiff;
    const newProfile = profileData as Profile;

    setJob(jobData);
    setDiff(newDiff);
    setProfile(newProfile);
    setDraft(buildDraft(newDiff, newProfile));
    if (newDiff?.score != null) setScoreOpen(true);

    const avatarPath = (profileData?.profile_data as ResumeData | null)?.avatar_path;
    if (avatarPath) {
      const { data: signed } = await supabase.storage.from('resumes').createSignedUrl(avatarPath, 3600);
      if (signed?.signedUrl) {
        cachedAvatarBase64.current = undefined;
        setAvatarUrl(signed.signedUrl);
      }
    }

    return newDiff;
  }, [jobId]);

  useEffect(() => {
    if (!jobId) return;
    let cancelled = false;
    setLoading(true);
    loadTailor()
      .catch((err) => { if (!cancelled) { Alert.alert('Error', err.message); router.back(); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [jobId]);

  async function handleRegenerate() {
    if (!diff?.score) return;
    const previousScore = diff.score;
    const previousDiff = diff;
    const previousDraft = draft;

    setPrevDraft(draft);
    setRegenerating(true);
    try {
      const newDiff = await loadTailor({ currentScore: diff.score, tips: diff.improvement_tips ?? [] });

      // If score regressed, silently restore the previous version
      if (newDiff?.score != null && newDiff.score < previousScore) {
        setDiff(previousDiff);
        setDraft(previousDraft);
        setPrevDraft(null);
        Alert.alert(
          'No improvement this time',
          `Score dropped from ${previousScore.toFixed(1)} to ${newDiff.score.toFixed(1)}. Your previous version was kept — tap Regenerate to try again.`,
        );
      }
      setScoreOpen(true);
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Could not regenerate');
    } finally {
      setRegenerating(false);
    }
  }

  async function handleSaveAndRescore(updatedDraft: DraftResume) {
    setDraft(updatedDraft);
    setEditSection(null);
    setSectionPickerOpen(false);
    setRegenerating(true);
    try {
      const result = await supabase.functions.invoke('tailor-resume', {
        body: { jobId, scoreOnly: true, editedDraft: updatedDraft },
      });
      if (result.error) {
        const detail = (result.data as any)?.error ?? result.error.message;
        throw new Error(detail);
      }
      const scored = result.data?.data;
      if (scored?.score != null) {
        setDiff((prev) => prev ? {
          ...prev,
          score: scored.score,
          score_breakdown: scored.score_breakdown ?? prev.score_breakdown,
          improvement_tips: scored.improvement_tips ?? prev.improvement_tips,
        } : prev);
        setScoreOpen(true);
      }
    } catch (err: any) {
      Alert.alert('Scoring Error', err.message ?? 'Could not re-score');
    } finally {
      setRegenerating(false);
    }
  }

  async function handleSendAndApply() {
    if (!job || !diff) return;
    setSending(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Not authenticated');
      const { data: application, error: appError } = await supabase
        .from('applications')
        .insert({ user_id: session.user.id, job_id: jobId, status: 'applied' })
        .select().single();
      if (appError) throw appError;

      if (job.apply_method === 'email') {
        const result = await supabase.functions.invoke('send-application', {
          body: { applicationId: application.id, jobId, diff },
        });
        if (result.error) {
          const detail = (result.data as any)?.error ?? result.error.message;
          throw new Error(detail);
        }
        router.replace('/(tabs)/applied');
      } else {
        const url = job.apply_contact;
        if (!url) { Alert.alert('Error', 'No application URL available.'); setSending(false); return; }
        router.replace({
          pathname: '/apply/webview',
          params: { url, applicationId: application.id, jobTitle: job.title, company: job.company },
        } as any);
      }
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Could not send application');
    } finally {
      setSending(false);
    }
  }

  async function fetchAvatarBase64(): Promise<string | undefined> {
    if (cachedAvatarBase64.current !== undefined) return cachedAvatarBase64.current;
    if (!avatarUrl) { cachedAvatarBase64.current = ''; return undefined; }
    try {
      const localUri = (FileSystem.cacheDirectory ?? '') + 'resume-avatar.jpg';
      await FileSystem.downloadAsync(avatarUrl, localUri);
      const b64 = await FileSystem.readAsStringAsync(localUri, { encoding: FileSystem.EncodingType.Base64 });
      cachedAvatarBase64.current = b64;
      return b64;
    } catch {
      cachedAvatarBase64.current = '';
      return undefined;
    }
  }

  function handleOpenPreview() {
    if (!draft || !profile) return;
    setPreviewHtml(buildResumeHtml(avatarUrl ?? undefined));
    setPreviewOpen(true);
  }

  function buildResumeHtml(avatarSrc?: string): string {
    const d = draft!;
    const p = profile!;
    const rd = p.profile_data as ResumeData | null;

    const expHtml = d.experience.map(exp => `
      <div class="entry">
        <div class="entry-head">
          <span class="entry-org">${exp.company}</span>
          <span class="entry-date">${exp.start_date} – ${exp.end_date ?? 'Present'}</span>
        </div>
        <div class="entry-title">${exp.title}</div>
        ${(exp.bullets ?? []).map(b => `<div class="bullet">• ${b}</div>`).join('')}
      </div>`).join('');

    const projHtml = d.projects.map(proj => `
      <div class="entry">
        <div class="entry-org">${proj.name}</div>
        <div class="entry-desc">${proj.description}</div>
        ${(proj.bullets ?? []).map(b => `<div class="bullet">• ${b}</div>`).join('')}
      </div>`).join('');

    const eduHtml = d.education.map(edu => {
      const dates = [edu.start_date, edu.end_date ?? 'Present'].filter(Boolean).join(' – ');
      const degree = [edu.degree, edu.field].filter(Boolean).join(' in ');
      return `<div class="left-entry">
        <div class="left-org">${edu.institution}</div>
        <div class="left-sub">${degree}</div>
        ${dates ? `<div class="left-date">${dates}</div>` : ''}
      </div>`;
    }).join('');

    const skillsHtml = d.skills.map(s => `<div class="skill-tag">${s}</div>`).join('');
    const toolsHtml = (rd?.tools ?? []).map((t: string) => `<div class="left-sub" style="padding:1px 0">${t}</div>`).join('');
    const langsHtml = (rd?.languages ?? []).join(', ');
    const coursesHtml = (rd?.courses ?? []).map((c: string) => `<div class="left-sub" style="padding:1px 0">• ${c}</div>`).join('');

    return `<!DOCTYPE html><html><head><meta charset="utf-8">
<style>
  * { margin:0; padding:0; box-sizing:border-box; }
  @page { size: A4; margin: 0; }
  body { font-family: Arial, Helvetica, sans-serif; font-size:10px; color:#222; background:#fff; }

  .header { background:#1c1c2e; padding:22px 28px; display:flex; justify-content:center; align-items:center; }
  .header-inner { display:flex; align-items:center; gap:18px; }
  .header-photo { width:68px; height:68px; border-radius:34px; object-fit:cover; border:2.5px solid rgba(255,255,255,0.3); flex-shrink:0; }
  .header-photo-placeholder { width:68px; height:68px; border-radius:34px; background:rgba(255,255,255,0.1); flex-shrink:0; }
  .header-text { text-align:left; }
  .header-name { font-size:26px; font-weight:bold; letter-spacing:0.5px; color:#ffffff; }
  .header-role { font-size:12px; font-weight:bold; color:#f0a878; margin-top:4px; letter-spacing:0.2px; }
  .header-contacts { margin-top:7px; font-size:10px; color:#dddddd; line-height:1.6; }

  .columns { display:flex; }

  .left { width:32%; background:#f7f6f4; padding:14px 13px; border-right:1px solid #e8e8e8; }
  .right { width:68%; background:#fff; padding:14px 18px; }

  .section { margin-bottom:12px; }
  .section-label { font-size:7.5px; font-weight:bold; letter-spacing:1.8px; text-transform:uppercase; color:#b84a00; border-bottom:1.5px solid #e0d5cc; padding-bottom:3px; margin-bottom:7px; }

  .skill-tag { font-size:9px; color:#333; padding:1.5px 0; line-height:1.5; }

  .left-entry { margin-bottom:8px; }
  .left-org { font-size:9.5px; font-weight:bold; color:#111; }
  .left-sub { font-size:9px; color:#555; line-height:1.4; }
  .left-date { font-size:8.5px; color:#555; margin-top:1px; }

  .entry { margin-bottom:9px; page-break-inside:avoid; }
  .entry-head { display:flex; justify-content:space-between; align-items:flex-start; gap:6px; }
  .entry-org { font-size:10.5px; font-weight:bold; color:#111; flex:1; }
  .entry-date { font-size:8.5px; color:#555; white-space:nowrap; padding-top:1px; }
  .entry-title { font-size:9.5px; color:#b84a00; font-weight:bold; margin:1px 0 3px; }
  .entry-desc { font-size:9px; color:#555; margin-bottom:3px; line-height:1.4; }
  .bullet { font-size:9px; line-height:1.55; color:#333; padding-left:9px; text-indent:-9px; margin-top:1px; }

  .summary { font-size:9.5px; line-height:1.65; color:#333; }
</style>
</head><body>

<div class="header">
  <div class="header-inner">
    ${avatarSrc
      ? `<img class="header-photo" src="${avatarSrc}" />`
      : `<div class="header-photo-placeholder"></div>`}
    <div class="header-text">
      <div class="header-name">${p.name}</div>
      ${p.current_role ? `<div class="header-role">${p.current_role}</div>` : ''}
      <div class="header-contacts">${[p.email, p.phone, p.linkedin_url].filter(Boolean).join(' · ')}</div>
    </div>
  </div>
</div>

<div class="columns">
  <div class="left">
    ${d.skills.length ? `
    <div class="section">
      <div class="section-label">Skills</div>
      ${skillsHtml}
    </div>` : ''}

    ${eduHtml ? `
    <div class="section">
      <div class="section-label">Education</div>
      ${eduHtml}
    </div>` : ''}

    ${toolsHtml ? `
    <div class="section">
      <div class="section-label">Tools</div>
      ${toolsHtml}
    </div>` : ''}

    ${langsHtml ? `
    <div class="section">
      <div class="section-label">Languages</div>
      <div class="left-sub">${langsHtml}</div>
    </div>` : ''}

    ${coursesHtml ? `
    <div class="section">
      <div class="section-label">Certifications</div>
      ${coursesHtml}
    </div>` : ''}
  </div>

  <div class="right">
    ${d.summary ? `
    <div class="section">
      <div class="section-label">Summary</div>
      <div class="summary">${d.summary}</div>
    </div>` : ''}

    ${expHtml ? `
    <div class="section">
      <div class="section-label">Experience</div>
      ${expHtml}
    </div>` : ''}

    ${projHtml ? `
    <div class="section">
      <div class="section-label">Projects</div>
      ${projHtml}
    </div>` : ''}
  </div>
</div>

</body></html>`;
  }

  async function handleExportPDF() {
    if (!draft || !profile) return;
    setExporting(true);
    try {
      const b64 = await fetchAvatarBase64();
      const avatarSrc = b64 ? `data:image/jpeg;base64,${b64}` : undefined;
      const html = buildResumeHtml(avatarSrc);
      const { uri } = await Print.printToFileAsync({ html, base64: false });
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Export Resume PDF' });
    } catch (err: any) {
      Alert.alert('Export failed', err.message ?? 'Could not generate PDF');
    } finally {
      setExporting(false);
    }
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} size="large" />
          <Text style={styles.loadingText}>Tailoring your resume for this role...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const score = diff?.score ?? 0;
  const scoreColor = score >= 8 ? '#2e7d32' : score >= 6 ? '#e65100' : '#c62828';

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.closeBtn}>
          <X size={20} color={colors.text.primary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Resume tailored ✨</Text>
          <Text style={styles.headerSub} numberOfLines={1}>{job?.title} · {job?.company}</Text>
        </View>
        {/* Score badge */}
        <TouchableOpacity
          onPress={() => !regenerating && setScoreOpen((v) => !v)}
          style={styles.scoreBadgeWrapper}
        >
          <View style={[styles.scoreBadge, { backgroundColor: regenerating ? '#999' : scoreColor }]}>
            {regenerating ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <>
                <Text style={styles.scoreBadgeText}>{score.toFixed(1)}/10</Text>
                {scoreOpen
                  ? <CaretUp size={10} color="#fff" weight="bold" />
                  : <CaretDown size={10} color="#fff" weight="bold" />}
              </>
            )}
          </View>
          <Text style={styles.scoreBadgeHint}>tap for breakdown</Text>
        </TouchableOpacity>
      </View>

      {/* Score breakdown panel */}
      {scoreOpen && diff?.score_breakdown && (
        <ScorePanel
          score={score}
          breakdown={diff.score_breakdown}
          tips={diff.improvement_tips ?? []}
          scoreColor={scoreColor}
          regenerating={regenerating}
          onRegenerate={score < 9 ? handleRegenerate : undefined}
          onClose={() => setScoreOpen(false)}
        />
      )}

      {/* Tabs */}
      <View style={styles.tabs}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'resume' && styles.tabActive]}
          onPress={() => setActiveTab('resume')}
        >
          <Text style={[styles.tabText, activeTab === 'resume' && styles.tabTextActive]}>Resume</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'cover' && styles.tabActive]}
          onPress={() => setActiveTab('cover')}
        >
          <Text style={[styles.tabText, activeTab === 'cover' && styles.tabTextActive]}>Cover Letter</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {activeTab === 'resume' ? (
          <>
          {(diff?.connections?.length ?? 0) > 0 && (
            <FitCard connections={diff!.connections!} job={job} />
          )}
          <View style={styles.document}>
            {/* Contact header */}
            <View style={styles.docHeader}>
              {avatarUrl
                ? <Image source={{ uri: avatarUrl }} style={styles.avatar} />
                : <View style={[styles.avatar, styles.avatarEmpty]} />}
              <View style={{ flex: 1 }}>
                <Text style={styles.docName}>{profile?.name}</Text>
                {profile?.current_role ? <Text style={styles.docRole}>{profile.current_role}</Text> : null}
                <Text style={styles.docContact}>{profile?.email}</Text>
                {profile?.phone ? <Text style={styles.docContact}>{profile.phone}</Text> : null}
                {profile?.linkedin_url ? <Text style={styles.docContact} numberOfLines={1}>{profile.linkedin_url}</Text> : null}
              </View>
            </View>

            {/* Summary */}
            {draft?.summary ? (
              <EditableDocSection
                title="Summary"
                onEdit={() => setEditSection('summary')}
              >
                <Text style={[
                  styles.docBody,
                  prevDraft && draft.summary !== prevDraft.summary ? styles.improved
                    : diff?.summary ? styles.highlighted : null,
                ]}>
                  {draft.summary}
                </Text>
              </EditableDocSection>
            ) : null}

            {/* Experience */}
            {(draft?.experience?.length ?? 0) > 0 ? (
              <DocSection title="Experience">
                {draft!.experience.map((exp, i) => {
                  const wasTailored = diff?.bullets?.some((b) => b.section === 'Experience' && b.index === i);
                  const prevBullets = prevDraft?.experience?.[i]?.bullets ?? null;
                  return (
                    <View key={i} style={[styles.entry, i < draft!.experience.length - 1 && styles.entryGap]}>
                      <View style={styles.entryRow}>
                        <Text style={styles.entryOrg}>{exp.company}</Text>
                        <View style={styles.entryRight}>
                          <Text style={styles.entryDate}>{exp.start_date} – {exp.end_date ?? 'Present'}</Text>
                          <TouchableOpacity onPress={() => setEditSection({ type: 'exp', index: i })} style={styles.inlineEdit}>
                            <PencilSimple size={11} color={colors.accent} />
                          </TouchableOpacity>
                        </View>
                      </View>
                      <Text style={styles.entryTitle}>{exp.title}</Text>
                      {exp.bullets?.map((b, bi) => {
                        const changedFromPrev = prevBullets != null && prevBullets[bi] !== b;
                        return (
                          <Text key={bi} style={[
                            styles.docBullet,
                            changedFromPrev ? styles.improved : wasTailored ? styles.highlighted : null,
                          ]}>
                            • {b}
                          </Text>
                        );
                      })}
                    </View>
                  );
                })}
              </DocSection>
            ) : null}

            {/* Education */}
            {(draft?.education?.length ?? 0) > 0 ? (
              <DocSection title="Education">
                {draft!.education.map((edu, i) => {
                  const dates = [edu.start_date, edu.end_date ?? 'Present'].filter(Boolean).join(' – ');
                  const degree = [edu.degree, edu.field].filter(Boolean).join(' in ');
                  return (
                    <View key={i} style={[styles.entry, i < draft!.education.length - 1 && styles.entryGap]}>
                      <View style={styles.entryRow}>
                        <Text style={styles.entryOrg}>{edu.institution}</Text>
                        {dates ? <Text style={styles.entryDate}>{dates}</Text> : null}
                      </View>
                      <Text style={styles.entryTitle}>{degree}</Text>
                    </View>
                  );
                })}
              </DocSection>
            ) : null}

            {/* Projects */}
            {(draft?.projects?.length ?? 0) > 0 ? (
              <DocSection title="Projects">
                {draft!.projects.map((proj, i) => {
                  const wasTailored = diff?.bullets?.some((b) => b.section === 'Projects' && b.index === i);
                  const prevBullets = prevDraft?.projects?.[i]?.bullets ?? null;
                  return (
                    <View key={i} style={[styles.entry, i < draft!.projects.length - 1 && styles.entryGap]}>
                      <View style={styles.entryRow}>
                        <Text style={styles.entryOrg}>{proj.name}</Text>
                        <TouchableOpacity onPress={() => setEditSection({ type: 'proj', index: i })} style={styles.inlineEdit}>
                          <PencilSimple size={11} color={colors.accent} />
                        </TouchableOpacity>
                      </View>
                      <Text style={[styles.docBody, { marginBottom: 3 }]}>{proj.description}</Text>
                      {(proj.bullets ?? []).map((b, bi) => {
                        const changedFromPrev = prevBullets != null && prevBullets[bi] !== b;
                        return (
                          <Text key={bi} style={[
                            styles.docBullet,
                            changedFromPrev ? styles.improved : wasTailored ? styles.highlighted : null,
                          ]}>
                            • {b}
                          </Text>
                        );
                      })}
                    </View>
                  );
                })}
              </DocSection>
            ) : null}

            {/* Skills */}
            {(draft?.skills?.length ?? 0) > 0 ? (
              <EditableDocSection title="Skills" onEdit={() => setEditSection('skills')}>
                <Text style={[styles.docBody, diff?.skills_reordered?.length ? styles.highlighted : null]}>
                  {draft!.skills.join('  ·  ')}
                </Text>
              </EditableDocSection>
            ) : null}

            <View style={styles.legend}>
              <View style={styles.legendDot} />
              <Text style={styles.legendText}>orange = AI-tailored</Text>
              {prevDraft && (
                <>
                  <View style={[styles.legendDot, styles.legendDotGreen]} />
                  <Text style={styles.legendText}>green = improved on regen</Text>
                </>
              )}
            </View>
          </View>
          </>
        ) : (
          <View style={styles.document}>
            <TouchableOpacity onPress={() => setEditSection('cover')} style={styles.editCorner}>
              <PencilSimple size={13} color={colors.accent} />
            </TouchableOpacity>
            <Text style={styles.docName}>{profile?.name}</Text>
            <Text style={[styles.docBody, styles.highlighted, { marginTop: spacing[3], lineHeight: 22 }]}>
              {draft?.coverLetter || 'No cover letter generated.'}
            </Text>
          </View>
        )}
      </ScrollView>

      {/* Edit Modal */}
      <EditModal
        section={editSection}
        draft={draft}
        onClose={() => setEditSection(null)}
        onSave={handleSaveAndRescore}
      />

      {/* Section Picker Modal */}
      <Modal visible={sectionPickerOpen} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { maxHeight: '60%' }]}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setSectionPickerOpen(false)} style={{ padding: 4 }}>
                <X size={18} color={colors.text.secondary} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Edit Section</Text>
              <View style={{ width: 40 }} />
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              {[
                { label: 'Summary', onPress: () => { setSectionPickerOpen(false); setEditSection('summary'); } },
                ...(draft?.experience ?? []).map((exp, i) => ({
                  label: `Experience · ${exp.company}`,
                  onPress: () => { setSectionPickerOpen(false); setEditSection({ type: 'exp', index: i }); },
                })),
                ...(draft?.projects ?? []).map((proj, i) => ({
                  label: `Project · ${proj.name}`,
                  onPress: () => { setSectionPickerOpen(false); setEditSection({ type: 'proj', index: i }); },
                })),
                { label: 'Skills', onPress: () => { setSectionPickerOpen(false); setEditSection('skills'); } },
                { label: 'Cover Letter', onPress: () => { setSectionPickerOpen(false); setEditSection('cover'); } },
              ].map((item, idx) => (
                <TouchableOpacity key={idx} style={styles.sectionPickerRow} onPress={item.onPress}>
                  <Text style={styles.sectionPickerLabel}>{item.label}</Text>
                  <PencilSimple size={14} color={colors.accent} />
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Full-screen Preview Modal */}
      <Modal visible={previewOpen} animationType="slide" presentationStyle="fullScreen">
        <SafeAreaView style={styles.previewScreen} edges={['top', 'bottom']}>
          <View style={styles.previewTitleBar}>
            <Text style={styles.previewHeaderTitle}>Resume Preview</Text>
          </View>

          {previewHtml ? (
            <WebView
              source={{ html: previewHtml }}
              style={{ flex: 1, backgroundColor: '#f0ece8' }}
              originWhitelist={['*']}
              scrollEnabled
              showsVerticalScrollIndicator={false}
            />
          ) : (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
              <ActivityIndicator color={colors.accent} size="large" />
            </View>
          )}

          {/* Close + Export + Apply fixed at bottom */}
          <View style={styles.previewActions}>
            <TouchableOpacity style={styles.previewCloseBtn} onPress={() => setPreviewOpen(false)}>
              <Text style={styles.previewCloseBtnText}>Close</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.previewExportBtn, exporting && { opacity: 0.5 }]}
              onPress={handleExportPDF}
              disabled={exporting}
            >
              {exporting
                ? <ActivityIndicator size="small" color={colors.accent} />
                : <DownloadSimple size={16} color={colors.accent} weight="bold" />}
              <Text style={styles.previewExportText}>{exporting ? 'Exporting…' : 'Export PDF'}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.previewApplyBtn, sending && { opacity: 0.6 }]}
              onPress={() => { setPreviewOpen(false); handleSendAndApply(); }}
              disabled={sending}
            >
              {sending
                ? <ActivityIndicator size="small" color={colors.text.onAccent} />
                : <><PaperPlaneTilt size={15} color={colors.text.onAccent} weight="fill" /><Text style={styles.previewApplyText}>Apply</Text></>}
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>

      {/* Actions */}
      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.editButton}
          onPress={() => activeTab === 'cover' ? setEditSection('cover') : setSectionPickerOpen(true)}
        >
          <PencilSimple size={16} color={colors.accent} />
          <Text style={styles.editButtonText}>Edit</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.sendButton} onPress={handleOpenPreview}>
          <Eye size={16} color={colors.text.onAccent} weight="fill" />
          <Text style={styles.sendButtonText}>Preview & Apply</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

// ── Fit card ─────────────────────────────────────────────────

function FitCard({ connections, job }: { connections: FitConnection[]; job: Job | null }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <View style={styles.fitCard}>
      <TouchableOpacity style={styles.fitCardHeader} onPress={() => setExpanded(v => !v)}>
        <View style={{ flex: 1 }}>
          <Text style={styles.fitCardTitle}>Why you're a fit</Text>
          <Text style={styles.fitCardSub}>
            {connections.length} connection{connections.length > 1 ? 's' : ''} to {job?.title ?? 'this role'}
          </Text>
        </View>
        {expanded ? <CaretUp size={14} color={colors.accent} /> : <CaretDown size={14} color={colors.accent} />}
      </TouchableOpacity>
      {expanded && (
        <View style={styles.fitCardBody}>
          {connections.map((c, i) => (
            <View key={i} style={[styles.fitItem, i < connections.length - 1 && styles.fitItemBorder]}>
              <Text style={styles.fitItemEntry}>{c.entry}</Text>
              <Text style={styles.fitItemWhy}>{c.why}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

// ── Score panel ──────────────────────────────────────────────

function ScorePanel({
  score, breakdown, tips, scoreColor, regenerating, onRegenerate, onClose,
}: {
  score: number;
  breakdown: ResumeScoreBreakdown;
  tips: string[];
  scoreColor: string;
  regenerating: boolean;
  onRegenerate?: () => void;
  onClose: () => void;
}) {
  const dims = [
    { key: 'keyword_match', label: 'Keyword Match' },
    { key: 'skills_alignment', label: 'Skills Alignment' },
    { key: 'experience_relevance', label: 'Experience Relevance' },
    { key: 'summary_quality', label: 'Summary Quality' },
    { key: 'completeness', label: 'Completeness' },
    { key: 'quantified_achievements', label: 'Quantified Achievements' },
    { key: 'education_fit', label: 'Education Fit' },
  ] as const;

  return (
    <View style={styles.scorePanel}>
      {/* Fixed header — always visible */}
      <View style={styles.scorePanelHeader}>
        <Text style={styles.scorePanelTitle}>Resume Match Score</Text>
        <TouchableOpacity onPress={onClose}><X size={16} color={colors.text.secondary} /></TouchableOpacity>
      </View>

      {/* Fixed score + regenerate row — always visible */}
      <View style={styles.scorePanelTopRow}>
        <View style={styles.scorePanelBig}>
          <Text style={[styles.scorePanelBigNum, { color: scoreColor }]}>{score.toFixed(1)}</Text>
          <Text style={styles.scorePanelBigDenom}>/10</Text>
          <Text style={[styles.scorePanelLabel, { color: scoreColor, marginLeft: spacing[3] }]}>
            {score >= 9 ? 'Excellent' : score >= 8 ? 'Very Good' : score >= 6 ? 'Good' : 'Needs Work'}
          </Text>
        </View>
        {onRegenerate && (
          <TouchableOpacity
            style={[styles.regenBtn, regenerating && { opacity: 0.5 }]}
            onPress={onRegenerate}
            disabled={regenerating}
          >
            {regenerating
              ? <ActivityIndicator size="small" color={colors.text.onAccent} />
              : <ArrowsClockwise size={14} color={colors.text.onAccent} />}
            <Text style={styles.regenBtnText}>
              {regenerating ? 'Regenerating…' : 'Regenerate'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Scrollable breakdown */}
      <ScrollView
        style={styles.scorePanelScroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {dims.map(({ key, label }) => {
          const dim = breakdown[key];
          const pct = dim.score / dim.max;
          const c = pct >= 0.8 ? '#2e7d32' : pct >= 0.6 ? '#e65100' : '#c62828';
          return (
            <View key={key} style={styles.scoreDim}>
              <View style={styles.scoreDimLeft}>
                <Text style={[styles.scoreDimDot, { color: c }]}>●</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.scoreDimLabel}>{label}</Text>
                  <Text style={styles.scoreDimComment}>{dim.comment}</Text>
                </View>
              </View>
              <Text style={[styles.scoreDimVal, { color: c }]}>{dim.score}/{dim.max}</Text>
            </View>
          );
        })}

        {tips.length > 0 && (
          <View style={styles.tipsBox}>
            <Text style={styles.tipsTitle}>How to improve:</Text>
            {tips.map((tip, i) => (
              <Text key={i} style={styles.tipItem}>• {tip}</Text>
            ))}
          </View>
        )}
        <View style={{ height: spacing[2] }} />
      </ScrollView>
    </View>
  );
}

// ── Edit Modal ───────────────────────────────────────────────

function EditModal({
  section, draft, onClose, onSave,
}: {
  section: EditSection | null;
  draft: DraftResume | null;
  onClose: () => void;
  onSave: (d: DraftResume) => void;
}) {
  const [local, setLocal] = useState<DraftResume | null>(null);

  useEffect(() => {
    if (section !== null && draft) setLocal(JSON.parse(JSON.stringify(draft)));
  }, [section]);

  if (!local || section === null) return null;

  const isSummary = section === 'summary';
  const isCover = section === 'cover';
  const isSkills = section === 'skills';
  const isExp = typeof section === 'object' && section.type === 'exp';
  const isProj = typeof section === 'object' && section.type === 'proj';
  const expIndex = isExp ? (section as any).index : -1;
  const projIndex = isProj ? (section as any).index : -1;

  const title = isSummary ? 'Edit Summary'
    : isCover ? 'Edit Cover Letter'
    : isSkills ? 'Edit Skills'
    : isProj ? `Edit Project #${projIndex + 1}`
    : `Edit Experience #${expIndex + 1}`;

  function done() {
    if (local) onSave(local);
  }

  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen">
      <SafeAreaView style={styles.editScreen}>
        {/* Title only at top */}
        <View style={styles.editScreenTitleBar}>
          <Text style={styles.editScreenTitle}>{title}</Text>
        </View>

        {/* Scrollable fields */}
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: spacing[4], paddingBottom: spacing[6] }}
            keyboardShouldPersistTaps="handled"
          >
            {(isSummary || isCover) && (
              <>
                <Text style={styles.editFieldLabel}>
                  {isSummary ? 'Professional Summary' : 'Cover Letter Body'}
                </Text>
                <TextInput
                  style={styles.editTextArea}
                  value={isSummary ? local.summary : local.coverLetter}
                  onChangeText={(v) => setLocal(isSummary
                    ? { ...local, summary: v }
                    : { ...local, coverLetter: v })}
                  multiline
                  autoFocus
                  textAlignVertical="top"
                  placeholder={isSummary ? 'Write your professional summary...' : 'Write your cover letter...'}
                  placeholderTextColor={colors.text.muted}
                />
              </>
            )}

            {isSkills && (
              <>
                <Text style={styles.editFieldLabel}>Skills — one per line</Text>
                <TextInput
                  style={styles.editTextArea}
                  value={local.skills.join('\n')}
                  onChangeText={(v) => setLocal({
                    ...local,
                    skills: v.split('\n').map((s) => s.trim()).filter(Boolean),
                  })}
                  multiline
                  autoFocus
                  textAlignVertical="top"
                  placeholder="Python&#10;Project Management&#10;Data Analysis"
                  placeholderTextColor={colors.text.muted}
                />
              </>
            )}

            {isExp && expIndex >= 0 && (
              <ExpEditor
                exp={local.experience[expIndex]}
                onChange={(updated) => {
                  const newExp = [...local.experience];
                  newExp[expIndex] = updated;
                  setLocal({ ...local, experience: newExp });
                }}
              />
            )}

            {isProj && projIndex >= 0 && (
              <ProjEditor
                proj={local.projects[projIndex]}
                onChange={(updated) => {
                  const newProj = [...local.projects];
                  newProj[projIndex] = updated;
                  setLocal({ ...local, projects: newProj });
                }}
              />
            )}
          </ScrollView>
        </KeyboardAvoidingView>

        {/* Cancel / Save fixed at bottom */}
        <View style={styles.editScreenActions}>
          <TouchableOpacity style={styles.editCancelBtn} onPress={onClose}>
            <Text style={styles.editCancelText}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.editSaveBtn} onPress={done}>
            <Text style={styles.editSaveText}>Save & Re-score</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

function ExpEditor({ exp, onChange }: { exp: DraftExp; onChange: (e: DraftExp) => void }) {
  return (
    <View style={{ padding: spacing[1] }}>
      <Text style={styles.modalFieldLabel}>Company</Text>
      <TextInput
        style={styles.modalFieldInput}
        value={exp.company}
        onChangeText={(v) => onChange({ ...exp, company: v })}
      />
      <Text style={styles.modalFieldLabel}>Title</Text>
      <TextInput
        style={styles.modalFieldInput}
        value={exp.title}
        onChangeText={(v) => onChange({ ...exp, title: v })}
      />
      <View style={styles.modalDateRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.modalFieldLabel}>Start</Text>
          <TextInput
            style={styles.modalFieldInput}
            value={exp.start_date}
            onChangeText={(v) => onChange({ ...exp, start_date: v })}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.modalFieldLabel}>End (blank = Present)</Text>
          <TextInput
            style={styles.modalFieldInput}
            value={exp.end_date ?? ''}
            onChangeText={(v) => onChange({ ...exp, end_date: v || null })}
          />
        </View>
      </View>
      <Text style={styles.modalFieldLabel}>Bullet Points</Text>
      {(exp.bullets ?? []).map((b, i) => (
        <View key={i} style={styles.bulletRow}>
          <Text style={styles.bulletDot}>•</Text>
          <TextInput
            style={[styles.modalFieldInput, { flex: 1, marginBottom: 0 }]}
            value={b}
            onChangeText={(v) => {
              const next = [...exp.bullets];
              next[i] = v;
              onChange({ ...exp, bullets: next });
            }}
            multiline
          />
          <TouchableOpacity
            onPress={() => onChange({ ...exp, bullets: exp.bullets.filter((_, j) => j !== i) })}
            style={styles.bulletDelete}
          >
            <Trash size={15} color={colors.status?.rejected ?? '#c62828'} />
          </TouchableOpacity>
        </View>
      ))}
      <TouchableOpacity
        style={styles.addBulletBtn}
        onPress={() => onChange({ ...exp, bullets: [...exp.bullets, ''] })}
      >
        <Plus size={14} color={colors.accent} />
        <Text style={styles.addBulletText}>Add bullet</Text>
      </TouchableOpacity>
    </View>
  );
}

function ProjEditor({ proj, onChange }: { proj: ResumeProject; onChange: (p: ResumeProject) => void }) {
  const bullets = proj.bullets ?? [];
  return (
    <View style={{ padding: spacing[1] }}>
      <Text style={styles.modalFieldLabel}>Project Name</Text>
      <TextInput
        style={styles.modalFieldInput}
        value={proj.name}
        onChangeText={(v) => onChange({ ...proj, name: v })}
      />
      <Text style={styles.modalFieldLabel}>Description</Text>
      <TextInput
        style={[styles.modalFieldInput, { minHeight: 80, textAlignVertical: 'top' }]}
        value={proj.description}
        onChangeText={(v) => onChange({ ...proj, description: v })}
        multiline
      />
      <Text style={styles.modalFieldLabel}>Bullet Points</Text>
      {bullets.map((b, i) => (
        <View key={i} style={styles.bulletRow}>
          <Text style={styles.bulletDot}>•</Text>
          <TextInput
            style={[styles.modalFieldInput, { flex: 1, marginBottom: 0 }]}
            value={b}
            onChangeText={(v) => {
              const next = [...bullets];
              next[i] = v;
              onChange({ ...proj, bullets: next });
            }}
            multiline
          />
          <TouchableOpacity
            onPress={() => onChange({ ...proj, bullets: bullets.filter((_, j) => j !== i) })}
            style={styles.bulletDelete}
          >
            <Trash size={15} color={colors.status?.rejected ?? '#c62828'} />
          </TouchableOpacity>
        </View>
      ))}
      <TouchableOpacity
        style={styles.addBulletBtn}
        onPress={() => onChange({ ...proj, bullets: [...bullets, ''] })}
      >
        <Plus size={14} color={colors.accent} />
        <Text style={styles.addBulletText}>Add bullet</Text>
      </TouchableOpacity>
    </View>
  );
}

// ── Doc layout helpers ───────────────────────────────────────

function PreviewSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.docSection}>
      <Text style={styles.docSectionTitle}>{title.toUpperCase()}</Text>
      <View style={styles.docDivider} />
      {children}
    </View>
  );
}

function DocSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.docSection}>
      <Text style={styles.docSectionTitle}>{title.toUpperCase()}</Text>
      <View style={styles.docDivider} />
      {children}
    </View>
  );
}

function EditableDocSection({ title, children, onEdit }: { title: string; children: React.ReactNode; onEdit: () => void }) {
  return (
    <View style={styles.docSection}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={styles.docSectionTitle}>{title.toUpperCase()}</Text>
        <TouchableOpacity onPress={onEdit} style={styles.inlineEdit}>
          <PencilSimple size={11} color={colors.accent} />
        </TouchableOpacity>
      </View>
      <View style={styles.docDivider} />
      {children}
    </View>
  );
}

// ── Styles ───────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing[5] },
  loadingText: { fontFamily: typography.sans, fontSize: 14, color: colors.text.secondary, marginTop: spacing[3], textAlign: 'center' },

  header: { flexDirection: 'row', alignItems: 'center', padding: spacing[4], borderBottomWidth: 1, borderBottomColor: colors.border, gap: spacing[3] },
  closeBtn: { padding: spacing[1] },
  headerTitle: { fontFamily: typography.serif, fontSize: 17, fontStyle: 'italic', color: colors.text.primary },
  headerSub: { fontFamily: typography.sans, fontSize: 12, color: colors.text.secondary, marginTop: 2 },

  scoreBadgeWrapper: { alignItems: 'center', gap: 2 },
  scoreBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: radii.pill, paddingHorizontal: spacing[3], paddingVertical: spacing[1] },
  scoreBadgeText: { fontFamily: typography.sansBold, fontSize: 13, color: '#fff' },
  scoreBadgeHint: { fontFamily: typography.sans, fontSize: 9, color: colors.text.muted },

  // Score panel
  scorePanel: { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border, maxHeight: 380, paddingHorizontal: spacing[4], paddingTop: spacing[3] },
  scorePanelHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing[2] },
  scorePanelTitle: { fontFamily: typography.sansBold, fontSize: 14, color: colors.text.primary },
  scorePanelTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[2] },
  scorePanelBig: { flexDirection: 'row', alignItems: 'baseline' },
  scorePanelBigNum: { fontFamily: typography.sansBold, fontSize: 34 },
  scorePanelBigDenom: { fontFamily: typography.sans, fontSize: 17, color: colors.text.secondary },
  scorePanelLabel: { fontFamily: typography.sansMedium, fontSize: 13 },
  scorePanelScroll: { maxHeight: 260 },
  scoreDim: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: spacing[2] },
  scoreDimLeft: { flexDirection: 'row', alignItems: 'flex-start', flex: 1, gap: spacing[2] },
  scoreDimDot: { fontSize: 10, marginTop: 3 },
  scoreDimLabel: { fontFamily: typography.sansMedium, fontSize: 12, color: colors.text.primary },
  scoreDimComment: { fontFamily: typography.sans, fontSize: 11, color: colors.text.secondary, lineHeight: 15 },
  scoreDimVal: { fontFamily: typography.sansBold, fontSize: 12, flexShrink: 0 },
  tipsBox: { backgroundColor: colors.accentLight, borderRadius: radii.md, padding: spacing[3], marginTop: spacing[2], marginBottom: spacing[3] },
  tipsTitle: { fontFamily: typography.sansMedium, fontSize: 12, color: colors.accent, marginBottom: spacing[1] },
  tipItem: { fontFamily: typography.sans, fontSize: 12, color: colors.accent, lineHeight: 18 },
  regenBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing[1], backgroundColor: colors.accent, borderRadius: radii.pill, paddingHorizontal: spacing[3], paddingVertical: spacing[2] },
  regenBtnText: { fontFamily: typography.sansMedium, fontSize: 13, color: colors.text.onAccent },

  tabs: { flexDirection: 'row', paddingHorizontal: spacing[4], paddingVertical: spacing[3], gap: spacing[2], borderBottomWidth: 1, borderBottomColor: colors.border },
  tab: { flex: 1, padding: spacing[2], borderRadius: radii.pill, alignItems: 'center', borderWidth: 1, borderColor: colors.border },
  tabActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  tabText: { fontFamily: typography.sansMedium, fontSize: 13, color: colors.text.secondary },
  tabTextActive: { color: colors.text.onAccent },
  scroll: { padding: spacing[4], paddingBottom: spacing[8] },

  document: { backgroundColor: '#fff', borderRadius: radii.lg, padding: spacing[5], shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.10, shadowRadius: 10, elevation: 4 },
  docHeader: { flexDirection: 'row', gap: spacing[3], marginBottom: spacing[4], alignItems: 'flex-start' },
  avatar: { width: 56, height: 56, borderRadius: 28 },
  avatarEmpty: { backgroundColor: '#eee' },
  docName: { fontFamily: typography.sansBold, fontSize: 17, color: '#111', marginBottom: 2 },
  docRole: { fontFamily: typography.sansMedium, fontSize: 12, color: colors.accent, marginBottom: 3 },
  docContact: { fontFamily: typography.sans, fontSize: 11, color: '#555', marginTop: 1 },
  docSection: { marginTop: spacing[4] },
  docSectionTitle: { fontFamily: typography.sansBold, fontSize: 10, color: '#333', letterSpacing: 1 },
  docDivider: { height: 1, backgroundColor: '#ddd', marginTop: 3, marginBottom: spacing[2] },
  docBody: { fontFamily: typography.sans, fontSize: 12, color: '#222', lineHeight: 18 },
  docBullet: { fontFamily: typography.sans, fontSize: 12, color: '#222', lineHeight: 18, marginTop: 2 },
  highlighted: { backgroundColor: '#fff3e0', color: '#b84a00' },
  improved: { backgroundColor: '#e8f5e9', color: '#1b5e20' },
  entry: {},
  entryGap: { marginBottom: spacing[3] },
  entryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing[2] },
  entryRight: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 },
  entryOrg: { fontFamily: typography.sansBold, fontSize: 13, color: '#111', flex: 1 },
  entryDate: { fontFamily: typography.sans, fontSize: 11, color: '#666' },
  entryTitle: { fontFamily: typography.sansMedium, fontSize: 12, color: colors.accent, marginBottom: 3 },
  inlineEdit: { padding: 3, backgroundColor: colors.accentLight, borderRadius: radii.sm },
  editCorner: { alignSelf: 'flex-end', marginBottom: spacing[2], padding: 4, backgroundColor: colors.accentLight, borderRadius: radii.sm },
  legend: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginTop: spacing[4] },
  legendDot: { width: 10, height: 10, borderRadius: 2, backgroundColor: '#fff3e0', borderWidth: 1, borderColor: '#b84a00' },
  legendDotGreen: { backgroundColor: '#e8f5e9', borderColor: '#1b5e20' },
  legendText: { fontFamily: typography.sans, fontSize: 11, color: '#888' },

  fitCard: { backgroundColor: colors.surface, borderRadius: radii.lg, marginBottom: spacing[3], borderWidth: 1, borderColor: colors.accentBorder, overflow: 'hidden' },
  fitCardHeader: { flexDirection: 'row', alignItems: 'center', padding: spacing[4], gap: spacing[3] },
  fitCardTitle: { fontFamily: typography.sansBold, fontSize: 13, color: colors.accent },
  fitCardSub: { fontFamily: typography.sans, fontSize: 11, color: colors.text.secondary, marginTop: 2 },
  fitCardBody: { paddingHorizontal: spacing[4], paddingBottom: spacing[3] },
  fitItem: { paddingVertical: spacing[3] },
  fitItemBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  fitItemEntry: { fontFamily: typography.sansBold, fontSize: 12, color: colors.text.primary, marginBottom: 3 },
  fitItemWhy: { fontFamily: typography.sans, fontSize: 12, color: colors.text.secondary, lineHeight: 18 },

  actions: { flexDirection: 'row', gap: spacing[2], padding: spacing[3], borderTopWidth: 1, borderTopColor: colors.border },
  editButton: { flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4, backgroundColor: colors.surface, borderRadius: radii.pill, paddingVertical: spacing[3], borderWidth: 1.5, borderColor: colors.accentBorder },
  previewButton: { flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4, backgroundColor: colors.surface, borderRadius: radii.pill, paddingVertical: spacing[3], borderWidth: 1.5, borderColor: colors.accentBorder },
  editButtonText: { fontFamily: typography.sansMedium, fontSize: 13, color: colors.accent },
  sendButton: { flex: 1.4, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4, backgroundColor: colors.accent, borderRadius: radii.pill, paddingVertical: spacing[3], ...shadows.card },
  sendButtonText: { fontFamily: typography.sansBold, fontSize: 13, color: colors.text.onAccent },

  // Preview screen
  previewScreen: { flex: 1, backgroundColor: '#f0ece8' },
  previewTitleBar: { alignItems: 'center', paddingVertical: spacing[3], borderBottomWidth: 1, borderBottomColor: colors.border },
  previewHeaderTitle: { fontFamily: typography.serif, fontSize: 17, fontStyle: 'italic', color: colors.text.primary },
  previewScroll: { padding: spacing[4] },
  previewDoc: { backgroundColor: '#fff', borderRadius: radii.lg, padding: spacing[5], shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8, elevation: 3 },
  previewPageLabel: { fontFamily: typography.sansBold, fontSize: 13, color: colors.accent, marginBottom: spacing[2], textTransform: 'uppercase', letterSpacing: 0.8 },
  previewActions: { flexDirection: 'row', gap: spacing[3], padding: spacing[4], borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: '#f0ece8' },
  previewCloseBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing[4], borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.border },
  previewCloseBtnText: { fontFamily: typography.sansMedium, fontSize: 15, color: colors.text.secondary },
  previewExportBtn: { flex: 1.2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing[1], padding: spacing[4], borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.accentBorder, backgroundColor: colors.accentLight },
  previewExportText: { fontFamily: typography.sansMedium, fontSize: 13, color: colors.accent },
  previewApplyBtn: { flex: 1.4, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing[2], backgroundColor: colors.accent, borderRadius: radii.pill, padding: spacing[4] },
  previewApplyText: { fontFamily: typography.sansBold, fontSize: 15, color: colors.text.onAccent },

  // Modal
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  modalSheet: { backgroundColor: colors.background, borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, padding: spacing[5], maxHeight: '85%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing[4] },
  modalTitle: { fontFamily: typography.sansBold, fontSize: 16, color: colors.text.primary, flex: 1, textAlign: 'center' },
  modalDoneBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing[1] },
  modalDoneText: { fontFamily: typography.sansMedium, fontSize: 14, color: colors.accent },
  modalTextArea: { fontFamily: typography.sans, fontSize: 14, color: colors.text.primary, lineHeight: 22, minHeight: 200, backgroundColor: colors.surface, borderRadius: radii.md, padding: spacing[3], borderWidth: 1, borderColor: colors.border, textAlignVertical: 'top' },
  modalHint: { fontFamily: typography.sans, fontSize: 12, color: colors.text.secondary, marginBottom: spacing[2] },
  modalFieldLabel: { fontFamily: typography.sansMedium, fontSize: 11, color: colors.text.secondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4, marginTop: spacing[3] },
  modalFieldInput: { fontFamily: typography.sans, fontSize: 14, color: colors.text.primary, backgroundColor: colors.surface, borderRadius: radii.sm, padding: spacing[3], borderWidth: 1, borderColor: colors.border, marginBottom: spacing[1] },
  modalDateRow: { flexDirection: 'row', gap: spacing[3] },
  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing[2], marginBottom: spacing[2] },
  bulletDot: { fontFamily: typography.sans, fontSize: 14, color: colors.text.secondary, marginTop: 10 },
  bulletDelete: { padding: 8, marginTop: 6 },
  addBulletBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], padding: spacing[3], marginTop: spacing[1] },
  addBulletText: { fontFamily: typography.sansMedium, fontSize: 13, color: colors.accent },
  sectionPickerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: spacing[4], borderBottomWidth: 1, borderBottomColor: colors.border },
  sectionPickerLabel: { fontFamily: typography.sansMedium, fontSize: 15, color: colors.text.primary },

  // Full-screen edit modal
  editScreen: { flex: 1, backgroundColor: colors.background },
  editScreenTitleBar: { paddingHorizontal: spacing[4], paddingVertical: spacing[3], borderBottomWidth: 1, borderBottomColor: colors.border, alignItems: 'center' },
  editScreenTitle: { fontFamily: typography.sansBold, fontSize: 16, color: colors.text.primary },
  editFieldLabel: { fontFamily: typography.sansMedium, fontSize: 11, color: colors.text.secondary, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: spacing[2] },
  editTextArea: { fontFamily: typography.sans, fontSize: 15, color: colors.text.primary, lineHeight: 24, minHeight: 220, backgroundColor: colors.surface, borderRadius: radii.md, padding: spacing[4], borderWidth: 1, borderColor: colors.border, textAlignVertical: 'top' },
  editScreenActions: { flexDirection: 'row', gap: spacing[3], padding: spacing[4], borderTopWidth: 1, borderTopColor: colors.border },
  editCancelBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing[4], borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.border },
  editCancelText: { fontFamily: typography.sansMedium, fontSize: 15, color: colors.text.secondary },
  editSaveBtn: { flex: 2, alignItems: 'center', justifyContent: 'center', padding: spacing[4], borderRadius: radii.pill, backgroundColor: colors.accent },
  editSaveText: { fontFamily: typography.sansBold, fontSize: 15, color: colors.text.onAccent },
});
