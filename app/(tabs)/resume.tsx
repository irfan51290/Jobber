import { useState, useEffect } from 'react';
import {
  ScrollView, View, Text, TouchableOpacity, Image,
  StyleSheet, ActivityIndicator, Alert, Modal, TextInput,
  KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import { supabase } from '../../src/lib/supabase';
import { useProfileStore } from '../../src/stores/profileStore';
import { useProfile } from '../../src/hooks/useProfile';
import { colors, typography, spacing, radii } from '../../src/theme';
import { Camera, MagicWand, Plus, Check, X, Sparkle } from 'phosphor-react-native';
import type { ResumeData, ResumeExperience, ResumeEducation, ResumeProject } from '../../src/types';

type AddMode = 'project' | 'experience' | null;

interface SkillRec { skill: string; reason: string; }

export default function ResumeScreen() {
  const { profile, setProfile } = useProfileStore();
  const { uploadAvatar } = useProfile();
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Review skills state
  const [reviewing, setReviewing] = useState(false);
  const [skillRecs, setSkillRecs] = useState<SkillRec[]>([]);
  const [selectedSkills, setSelectedSkills] = useState<Set<string>>(new Set());
  const [skillsModalOpen, setSkillsModalOpen] = useState(false);
  const [savingSkills, setSavingSkills] = useState(false);

  // Add project / experience state
  const [addMode, setAddMode] = useState<AddMode>(null);
  const [polishing, setPolishing] = useState(false);
  const [polishedResult, setPolishedResult] = useState<any>(null);

  // Project form
  const [projName, setProjName] = useState('');
  const [projDesc, setProjDesc] = useState('');

  // Experience form
  const [expCompany, setExpCompany] = useState('');
  const [expTitle, setExpTitle] = useState('');
  const [expStart, setExpStart] = useState('');
  const [expEnd, setExpEnd] = useState('');
  const [expDesc, setExpDesc] = useState('');

  const resumeData = (profile?.profile_data as ResumeData | null) ?? {};
  const hasStructuredData =
    (resumeData.experience?.length ?? 0) > 0 ||
    (resumeData.education?.length ?? 0) > 0;

  useEffect(() => {
    if (!resumeData.avatar_path) { setAvatarUrl(null); return; }
    supabase.storage
      .from('resumes')
      .createSignedUrl(resumeData.avatar_path, 3600)
      .then(({ data }) => setAvatarUrl(data?.signedUrl ?? null));
  }, [resumeData.avatar_path]);

  async function handlePickPhoto() {
    const result = await DocumentPicker.getDocumentAsync({ type: 'image/*', copyToCacheDirectory: true });
    if (result.canceled || !result.assets[0]) return;
    setUploadingPhoto(true);
    try { await uploadAvatar(result.assets[0].uri); }
    catch (err: any) { Alert.alert('Error', err.message ?? 'Could not upload photo'); }
    finally { setUploadingPhoto(false); }
  }

  async function handleReviewSkills() {
    setReviewing(true);
    try {
      const result = await supabase.functions.invoke('review-resume', { body: { mode: 'skills' } });
      if (result.error) throw result.error;
      const recs: SkillRec[] = result.data?.data?.recommended_skills ?? [];
      const existingSkills = new Set((profile?.skills ?? []).map((s: string) => s.toLowerCase()));
      const filtered = recs.filter((r) => !existingSkills.has(r.skill.toLowerCase()));
      setSkillRecs(filtered);
      setSelectedSkills(new Set());
      setSkillsModalOpen(true);
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Could not review resume');
    } finally {
      setReviewing(false);
    }
  }

  function toggleSkill(skill: string) {
    setSelectedSkills((prev) => {
      const next = new Set(prev);
      next.has(skill) ? next.delete(skill) : next.add(skill);
      return next;
    });
  }

  async function handleSaveSkills() {
    if (selectedSkills.size === 0) { setSkillsModalOpen(false); return; }
    setSavingSkills(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Not authenticated');
      const newSkills = [...(profile?.skills ?? []), ...Array.from(selectedSkills)];
      const { error } = await supabase.from('users').update({ skills: newSkills }).eq('id', session.user.id);
      if (error) throw error;
      setProfile({ ...profile!, skills: newSkills });
      // Invalidate job match cache so scores recompute with new skills
      await supabase.from('match_cache').delete().eq('user_id', session.user.id);
      setSkillsModalOpen(false);
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Could not save skills');
    } finally {
      setSavingSkills(false);
    }
  }

  function openAddMode(mode: AddMode) {
    setAddMode(mode);
    setPolishedResult(null);
    setProjName(''); setProjDesc('');
    setExpCompany(''); setExpTitle(''); setExpStart(''); setExpEnd(''); setExpDesc('');
  }

  async function handlePolish() {
    if (addMode === 'project' && !projDesc.trim()) return;
    if (addMode === 'experience' && !expDesc.trim()) return;
    setPolishing(true);
    setPolishedResult(null);
    try {
      const body = addMode === 'project'
        ? { mode: 'polish-project', projectName: projName, roughDescription: projDesc }
        : { mode: 'polish-experience', company: expCompany, title: expTitle, startDate: expStart, endDate: expEnd || null, roughDescription: expDesc };
      const result = await supabase.functions.invoke('review-resume', { body });
      if (result.error) throw result.error;
      setPolishedResult(result.data?.data);
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Could not polish content');
    } finally {
      setPolishing(false);
    }
  }

  async function handleSavePolished() {
    if (!polishedResult) return;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Not authenticated');
      const currentPd = (profile?.profile_data as ResumeData) ?? {};

      let newPd: ResumeData;
      if (addMode === 'project') {
        const newProject: ResumeProject = {
          name: polishedResult.name,
          description: polishedResult.description,
          bullets: polishedResult.bullets ?? null,
        };
        newPd = { ...currentPd, projects: [...(currentPd.projects ?? []), newProject] };
      } else {
        const newExp: ResumeExperience = {
          company: polishedResult.company,
          title: polishedResult.title,
          start_date: polishedResult.start_date,
          end_date: polishedResult.end_date ?? null,
          bullets: polishedResult.bullets ?? [],
        };
        newPd = { ...currentPd, experience: [...(currentPd.experience ?? []), newExp] };
      }

      const { error } = await supabase.from('users').update({ profile_data: newPd }).eq('id', session.user.id);
      if (error) throw error;
      setProfile({ ...profile!, profile_data: newPd });
      setAddMode(null);
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Could not save');
    }
  }

  if (!profile) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}><ActivityIndicator color={colors.accent} size="large" /></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

        {/* Header row */}
        <View style={styles.headingRow}>
          <Text style={styles.screenHeading}>Resume</Text>
          <TouchableOpacity
            style={[styles.reviewBtn, reviewing && { opacity: 0.6 }]}
            onPress={handleReviewSkills}
            disabled={reviewing}
          >
            {reviewing
              ? <ActivityIndicator size="small" color={colors.text.onAccent} />
              : <Sparkle size={14} color={colors.text.onAccent} weight="fill" />}
            <Text style={styles.reviewBtnText}>{reviewing ? 'Analysing…' : 'Review Skills'}</Text>
          </TouchableOpacity>
        </View>

        {!hasStructuredData && (
          <View style={styles.emptyBanner}>
            <Text style={styles.emptyBannerText}>
              Re-upload your resume from the Profile tab to populate experience and education sections.
            </Text>
          </View>
        )}

        {/* Paper document */}
        <View style={styles.document}>
          {/* Name & contact header */}
          <View style={styles.docHeader}>
            <TouchableOpacity onPress={handlePickPhoto} style={styles.photoWrapper} disabled={uploadingPhoto}>
              {uploadingPhoto ? (
                <View style={styles.photoCircle}><ActivityIndicator color={colors.accent} /></View>
              ) : avatarUrl ? (
                <Image source={{ uri: avatarUrl }} style={styles.photoCircle} />
              ) : (
                <View style={[styles.photoCircle, styles.photoEmpty]}><Camera size={22} color="#aaa" /></View>
              )}
              <View style={styles.photoBadge} />
            </TouchableOpacity>
            <View style={styles.nameBlock}>
              <Text style={styles.docName}>{profile.name}</Text>
              {profile.current_role ? <Text style={styles.docRole}>{profile.current_role}</Text> : null}
              <View style={styles.contactRow}>
                <Text style={styles.contactItem}>{profile.email}</Text>
                {profile.phone ? (
                  <><Text style={styles.contactDot}>·</Text><Text style={styles.contactItem}>{profile.phone}</Text></>
                ) : null}
              </View>
              {profile.linkedin_url ? <Text style={styles.contactItem} numberOfLines={1}>{profile.linkedin_url}</Text> : null}
            </View>
          </View>

          {profile.cover_letter_template ? (
            <DocSection title="Summary"><Text style={styles.docBody}>{profile.cover_letter_template}</Text></DocSection>
          ) : null}

          {/* Experience */}
          {(resumeData.experience?.length ?? 0) > 0 ? (
            <DocSection title="Experience">
              {resumeData.experience!.map((exp, i) => (
                <ExpEntry key={i} item={exp} last={i === resumeData.experience!.length - 1} />
              ))}
            </DocSection>
          ) : null}

          {/* Education */}
          {(resumeData.education?.length ?? 0) > 0 ? (
            <DocSection title="Education">
              {resumeData.education!.map((edu, i) => (
                <EduEntry key={i} item={edu} last={i === resumeData.education!.length - 1} />
              ))}
            </DocSection>
          ) : null}

          {/* Skills */}
          {(profile.skills?.length ?? 0) > 0 ? (
            <DocSection title="Skills"><Text style={styles.docBody}>{profile.skills.join('  ·  ')}</Text></DocSection>
          ) : null}

          {(resumeData.tools?.length ?? 0) > 0 ? (
            <DocSection title="Tools"><Text style={styles.docBody}>{resumeData.tools!.join('  ·  ')}</Text></DocSection>
          ) : null}

          {(resumeData.languages?.length ?? 0) > 0 ? (
            <DocSection title="Languages"><Text style={styles.docBody}>{resumeData.languages!.join('  ·  ')}</Text></DocSection>
          ) : null}

          {(resumeData.courses?.length ?? 0) > 0 ? (
            <DocSection title="Courses & Certifications">
              {resumeData.courses!.map((c, i) => <Text key={i} style={styles.docBullet}>• {c}</Text>)}
            </DocSection>
          ) : null}

          {(resumeData.projects?.length ?? 0) > 0 ? (
            <DocSection title="Projects">
              {resumeData.projects!.map((p, i) => (
                <ProjectEntry key={i} item={p} last={i === resumeData.projects!.length - 1} />
              ))}
            </DocSection>
          ) : null}

          {(resumeData.internships?.length ?? 0) > 0 ? (
            <DocSection title="Internships">
              {resumeData.internships!.map((exp, i) => (
                <ExpEntry key={i} item={exp} last={i === resumeData.internships!.length - 1} />
              ))}
            </DocSection>
          ) : null}
        </View>

        {/* Add buttons */}
        <View style={styles.addRow}>
          <TouchableOpacity style={styles.addBtn} onPress={() => openAddMode('experience')}>
            <Plus size={14} color={colors.accent} />
            <Text style={styles.addBtnText}>Add Experience</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.addBtn} onPress={() => openAddMode('project')}>
            <Plus size={14} color={colors.accent} />
            <Text style={styles.addBtnText}>Add Project</Text>
          </TouchableOpacity>
        </View>

        <View style={{ height: spacing[10] }} />
      </ScrollView>

      {/* ── Skill Recommendations Modal ── */}
      <Modal visible={skillsModalOpen} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={styles.modalScreen}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setSkillsModalOpen(false)} style={{ padding: 4 }}>
              <X size={20} color={colors.text.secondary} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Recommended Skills</Text>
            <TouchableOpacity
              style={[styles.saveChip, (savingSkills || selectedSkills.size === 0) && { opacity: 0.4 }]}
              onPress={handleSaveSkills}
              disabled={savingSkills || selectedSkills.size === 0}
            >
              {savingSkills ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.saveChipText}>Add {selectedSkills.size > 0 ? `(${selectedSkills.size})` : ''}</Text>}
            </TouchableOpacity>
          </View>
          <Text style={styles.modalSubtitle}>Based on your experience and projects — tap to select skills to add</Text>
          <ScrollView contentContainerStyle={{ padding: spacing[4], gap: spacing[3] }}>
            {skillRecs.map((rec, i) => {
              const selected = selectedSkills.has(rec.skill);
              return (
                <TouchableOpacity
                  key={i}
                  style={[styles.skillRecRow, selected && styles.skillRecRowSelected]}
                  onPress={() => toggleSkill(rec.skill)}
                >
                  <View style={styles.skillRecCheck}>
                    {selected && <Check size={12} color="#fff" weight="bold" />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.skillRecName, selected && { color: colors.accent }]}>{rec.skill}</Text>
                    <Text style={styles.skillRecReason}>{rec.reason}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* ── Add Project / Experience Modal ── */}
      <Modal visible={addMode !== null} animationType="slide" presentationStyle="fullScreen">
        <SafeAreaView style={styles.modalScreen} edges={['top', 'bottom']}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setAddMode(null)} style={{ padding: 4 }}>
                <X size={20} color={colors.text.secondary} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>{addMode === 'project' ? 'Add Project' : 'Add Experience'}</Text>
              <View style={{ width: 40 }} />
            </View>

            <ScrollView contentContainerStyle={{ padding: spacing[4], paddingBottom: spacing[8] }} keyboardShouldPersistTaps="handled">
              {!polishedResult ? (
                <>
                  <Text style={styles.addHint}>
                    {addMode === 'project'
                      ? 'Describe your project in plain language — what you built, what it does, what you used. AI will polish it.'
                      : 'Describe what you did at this job in plain language. AI will turn it into resume bullets.'}
                  </Text>

                  {addMode === 'project' ? (
                    <>
                      <Text style={styles.fieldLabel}>Project Name (optional)</Text>
                      <TextInput style={styles.fieldInput} value={projName} onChangeText={setProjName} placeholder="e.g. Job Tracker App" placeholderTextColor={colors.text.muted} />
                      <Text style={styles.fieldLabel}>Description *</Text>
                      <TextInput style={[styles.fieldInput, styles.fieldTextArea]} value={projDesc} onChangeText={setProjDesc} placeholder="I built a React Native app that helps users track job applications. It uses Supabase for the backend and has AI features for resume tailoring..." multiline textAlignVertical="top" placeholderTextColor={colors.text.muted} />
                    </>
                  ) : (
                    <>
                      <Text style={styles.fieldLabel}>Company *</Text>
                      <TextInput style={styles.fieldInput} value={expCompany} onChangeText={setExpCompany} placeholder="e.g. Acme Corp" placeholderTextColor={colors.text.muted} />
                      <Text style={styles.fieldLabel}>Job Title *</Text>
                      <TextInput style={styles.fieldInput} value={expTitle} onChangeText={setExpTitle} placeholder="e.g. Software Engineer" placeholderTextColor={colors.text.muted} />
                      <View style={styles.dateRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.fieldLabel}>Start Date</Text>
                          <TextInput style={styles.fieldInput} value={expStart} onChangeText={setExpStart} placeholder="Jan 2022" placeholderTextColor={colors.text.muted} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.fieldLabel}>End Date</Text>
                          <TextInput style={styles.fieldInput} value={expEnd} onChangeText={setExpEnd} placeholder="Present" placeholderTextColor={colors.text.muted} />
                        </View>
                      </View>
                      <Text style={styles.fieldLabel}>What did you do? *</Text>
                      <TextInput style={[styles.fieldInput, styles.fieldTextArea]} value={expDesc} onChangeText={setExpDesc} placeholder="I led a team of 3 to build an internal dashboard. I was responsible for the backend API, database design, and deploying to AWS..." multiline textAlignVertical="top" placeholderTextColor={colors.text.muted} />
                    </>
                  )}

                  <TouchableOpacity
                    style={[styles.polishBtn, polishing && { opacity: 0.6 }]}
                    onPress={handlePolish}
                    disabled={polishing}
                  >
                    {polishing
                      ? <ActivityIndicator size="small" color="#fff" />
                      : <MagicWand size={16} color="#fff" weight="fill" />}
                    <Text style={styles.polishBtnText}>{polishing ? 'Polishing…' : 'Polish with AI'}</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <Text style={styles.polishedLabel}>AI Polished Result</Text>
                  <View style={styles.polishedCard}>
                    <Text style={styles.polishedOrg}>
                      {addMode === 'project' ? polishedResult.name : `${polishedResult.title} at ${polishedResult.company}`}
                    </Text>
                    {addMode === 'project' && polishedResult.description ? (
                      <Text style={styles.polishedDesc}>{polishedResult.description}</Text>
                    ) : null}
                    {addMode === 'experience' && polishedResult.start_date ? (
                      <Text style={styles.polishedDate}>{polishedResult.start_date} – {polishedResult.end_date ?? 'Present'}</Text>
                    ) : null}
                    {(polishedResult.bullets ?? []).map((b: string, i: number) => (
                      <Text key={i} style={styles.polishedBullet}>• {b}</Text>
                    ))}
                  </View>

                  <View style={styles.polishedActions}>
                    <TouchableOpacity style={styles.redoBtn} onPress={() => setPolishedResult(null)}>
                      <Text style={styles.redoBtnText}>Re-do</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.saveBtn} onPress={handleSavePolished}>
                      <Check size={16} color="#fff" weight="bold" />
                      <Text style={styles.saveBtnText}>Save to Resume</Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

function DocSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.docSection}>
      <View style={styles.docSectionHeader}>
        <Text style={styles.docSectionTitle}>{title.toUpperCase()}</Text>
      </View>
      <View style={styles.docSectionDivider} />
      <View style={styles.docSectionBody}>{children}</View>
    </View>
  );
}

function ExpEntry({ item, last }: { item: ResumeExperience; last: boolean }) {
  return (
    <View style={[styles.entry, !last && styles.entryGap]}>
      <View style={styles.entryRow}>
        <Text style={styles.entryOrg}>{item.company}</Text>
        <Text style={styles.entryDate}>{item.start_date} – {item.end_date ?? 'Present'}</Text>
      </View>
      <Text style={styles.entryTitle}>{item.title}</Text>
      {item.bullets?.map((b, i) => <Text key={i} style={styles.docBullet}>• {b}</Text>)}
    </View>
  );
}

function EduEntry({ item, last }: { item: ResumeEducation; last: boolean }) {
  const dates = [item.start_date, item.end_date ?? 'Present'].filter(Boolean).join(' – ');
  const degree = [item.degree, item.field].filter(Boolean).join(' in ');
  return (
    <View style={[styles.entry, !last && styles.entryGap]}>
      <View style={styles.entryRow}>
        <Text style={styles.entryOrg}>{item.institution}</Text>
        {dates ? <Text style={styles.entryDate}>{dates}</Text> : null}
      </View>
      <Text style={styles.entryTitle}>{degree}</Text>
    </View>
  );
}

function ProjectEntry({ item, last }: { item: ResumeProject; last: boolean }) {
  return (
    <View style={[styles.entry, !last && styles.entryGap]}>
      <Text style={styles.entryOrg}>{item.name}</Text>
      <Text style={styles.docBody}>{item.description}</Text>
      {item.bullets?.map((b, i) => <Text key={i} style={styles.docBullet}>• {b}</Text>)}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing[4] },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[4], paddingHorizontal: spacing[1] },
  screenHeading: { fontFamily: typography.serif, fontSize: 28, fontStyle: 'italic', color: colors.text.primary },
  reviewBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing[1], backgroundColor: colors.accent, borderRadius: radii.pill, paddingHorizontal: spacing[3], paddingVertical: spacing[2] },
  reviewBtnText: { fontFamily: typography.sansMedium, fontSize: 12, color: colors.text.onAccent },

  emptyBanner: { backgroundColor: colors.accentLight, borderRadius: radii.md, padding: spacing[3], marginBottom: spacing[4], borderWidth: 1, borderColor: colors.accentBorder },
  emptyBannerText: { fontFamily: typography.sans, fontSize: 13, color: colors.accent, lineHeight: 18 },

  document: { backgroundColor: '#ffffff', borderRadius: radii.lg, padding: spacing[5], shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.10, shadowRadius: 10, elevation: 4 },

  docHeader: { flexDirection: 'row', gap: spacing[4], marginBottom: spacing[4], alignItems: 'flex-start' },
  photoWrapper: { position: 'relative' },
  photoCircle: { width: 64, height: 64, borderRadius: 32 },
  photoEmpty: { backgroundColor: '#f0f0f0', justifyContent: 'center', alignItems: 'center' },
  photoBadge: { position: 'absolute', bottom: 0, right: 0, width: 16, height: 16, borderRadius: 8, backgroundColor: colors.accent },
  nameBlock: { flex: 1 },
  docName: { fontFamily: typography.sansBold, fontSize: 18, color: '#111', marginBottom: 2 },
  docRole: { fontFamily: typography.sansMedium, fontSize: 13, color: colors.accent, marginBottom: spacing[1] },
  contactRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4 },
  contactItem: { fontFamily: typography.sans, fontSize: 11, color: '#555' },
  contactDot: { color: '#999', fontSize: 11 },

  docSection: { marginTop: spacing[4] },
  docSectionHeader: { marginBottom: 3 },
  docSectionTitle: { fontFamily: typography.sansBold, fontSize: 10, color: '#333', letterSpacing: 1 },
  docSectionDivider: { height: 1, backgroundColor: '#ddd', marginBottom: spacing[2] },
  docSectionBody: {},
  docBody: { fontFamily: typography.sans, fontSize: 12, color: '#222', lineHeight: 18 },
  docBullet: { fontFamily: typography.sans, fontSize: 12, color: '#222', lineHeight: 18, marginTop: 2 },

  entry: {},
  entryGap: { marginBottom: spacing[3] },
  entryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing[2] },
  entryOrg: { fontFamily: typography.sansBold, fontSize: 13, color: '#111', flex: 1 },
  entryDate: { fontFamily: typography.sans, fontSize: 11, color: '#666', flexShrink: 0 },
  entryTitle: { fontFamily: typography.sansMedium, fontSize: 12, color: colors.accent, marginBottom: 3 },

  addRow: { flexDirection: 'row', gap: spacing[3], marginTop: spacing[4] },
  addBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing[2], padding: spacing[3], borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.accentBorder, backgroundColor: colors.accentLight },
  addBtnText: { fontFamily: typography.sansMedium, fontSize: 13, color: colors.accent },

  // Modals
  modalScreen: { flex: 1, backgroundColor: colors.background },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing[4], borderBottomWidth: 1, borderBottomColor: colors.border },
  modalTitle: { fontFamily: typography.sansBold, fontSize: 16, color: colors.text.primary },
  modalSubtitle: { fontFamily: typography.sans, fontSize: 13, color: colors.text.secondary, paddingHorizontal: spacing[4], paddingVertical: spacing[3] },

  saveChip: { backgroundColor: colors.accent, borderRadius: radii.pill, paddingHorizontal: spacing[3], paddingVertical: spacing[1] },
  saveChipText: { fontFamily: typography.sansMedium, fontSize: 13, color: '#fff' },

  skillRecRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3], padding: spacing[3], borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  skillRecRowSelected: { borderColor: colors.accent, backgroundColor: colors.accentLight },
  skillRecCheck: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.accent, backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  skillRecName: { fontFamily: typography.sansBold, fontSize: 13, color: colors.text.primary, marginBottom: 2 },
  skillRecReason: { fontFamily: typography.sans, fontSize: 12, color: colors.text.secondary, lineHeight: 17 },

  addHint: { fontFamily: typography.sans, fontSize: 13, color: colors.text.secondary, lineHeight: 20, marginBottom: spacing[4] },
  fieldLabel: { fontFamily: typography.sansMedium, fontSize: 11, color: colors.text.secondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4, marginTop: spacing[3] },
  fieldInput: { fontFamily: typography.sans, fontSize: 14, color: colors.text.primary, backgroundColor: colors.surface, borderRadius: radii.sm, padding: spacing[3], borderWidth: 1, borderColor: colors.border },
  fieldTextArea: { minHeight: 140, textAlignVertical: 'top' },
  dateRow: { flexDirection: 'row', gap: spacing[3] },

  polishBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing[2], backgroundColor: colors.accent, borderRadius: radii.pill, paddingVertical: spacing[4], marginTop: spacing[5] },
  polishBtnText: { fontFamily: typography.sansBold, fontSize: 15, color: '#fff' },

  polishedLabel: { fontFamily: typography.sansMedium, fontSize: 11, color: colors.accent, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: spacing[3] },
  polishedCard: { backgroundColor: '#fff', borderRadius: radii.lg, padding: spacing[4], borderWidth: 1, borderColor: colors.border },
  polishedOrg: { fontFamily: typography.sansBold, fontSize: 14, color: '#111', marginBottom: 3 },
  polishedDesc: { fontFamily: typography.sans, fontSize: 12, color: '#444', lineHeight: 18, marginBottom: spacing[2] },
  polishedDate: { fontFamily: typography.sans, fontSize: 11, color: '#888', marginBottom: spacing[2] },
  polishedBullet: { fontFamily: typography.sans, fontSize: 12, color: '#222', lineHeight: 18, marginTop: 3 },

  polishedActions: { flexDirection: 'row', gap: spacing[3], marginTop: spacing[4] },
  redoBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing[4], borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.border },
  redoBtnText: { fontFamily: typography.sansMedium, fontSize: 15, color: colors.text.secondary },
  saveBtn: { flex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing[2], backgroundColor: colors.accent, borderRadius: radii.pill, padding: spacing[4] },
  saveBtnText: { fontFamily: typography.sansBold, fontSize: 15, color: '#fff' },
});
