export type ApplyMethod = 'easy_apply' | 'email' | 'url';
export type ApplicationStatus = 'applied' | 'interview' | 'offer' | 'rejected' | 'withdrawn';
export type EmailProvider = 'gmail' | 'outlook';
export type SwipeDirection = 'left' | 'right';

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  linkedin_url: string | null;
  current_role: string | null;
  years_experience: number | null;
  skills: string[];
  target_roles: string[];
  career_switch: boolean;
  salary_min: number | null;
  salary_max: number | null;
  locations: string[];
  master_resume_url: string | null;
  cover_letter_template: string | null;
  email_provider: EmailProvider | null;
  email_oauth_token: string | null;
  profile_data: Record<string, unknown> | null;
  onboarding_complete: boolean;
  created_at: string;
  updated_at: string;
}

export interface Job {
  id: string;
  title: string;
  company: string;
  company_logo_url: string | null;
  location: string;
  remote: boolean;
  salary_min: number | null;
  salary_max: number | null;
  skills: string[];
  description: string;
  source: string;
  apply_method: ApplyMethod;
  apply_contact: string | null;
  fetched_at: string;
}

export interface JobWithScore extends Job {
  score: number;
  why_blurb: string | null;
}

export interface Swipe {
  user_id: string;
  job_id: string;
  direction: SwipeDirection;
  created_at: string;
}

export interface Application {
  id: string;
  user_id: string;
  job_id: string;
  status: ApplicationStatus;
  tailored_resume_url: string | null;
  tailored_cover_letter_url: string | null;
  notes: string | null;
  interview_at: string | null;
  offer_deadline: string | null;
  calendar_event_id: string | null;
  created_at: string;
  updated_at: string;
  job?: Job;
}

export interface MatchCache {
  user_id: string;
  job_id: string;
  score: number;
  why_blurb: string;
  created_at: string;
}

export interface ResumeExperience {
  company: string;
  title: string;
  start_date: string;
  end_date: string | null;
  bullets: string[];
}

export interface ResumeEducation {
  institution: string;
  degree: string;
  field: string | null;
  start_date: string | null;
  end_date: string | null;
}

export interface ResumeProject {
  name: string;
  description: string;
  bullets: string[] | null;
}

export interface ResumeData {
  suggested_roles?: string[];
  career_switch_roles?: string[];
  avatar_path?: string | null;
  experience?: ResumeExperience[];
  education?: ResumeEducation[];
  tools?: string[] | null;
  languages?: string[] | null;
  courses?: string[] | null;
  projects?: ResumeProject[] | null;
  internships?: ResumeExperience[] | null;
}

export interface ParsedResume {
  name: string;
  email: string;
  phone: string | null;
  linkedin_url: string | null;
  current_role: string | null;
  years_experience: number | null;
  skills: string[];
  summary: string | null;
  suggested_roles: string[];
  career_switch_roles: string[];
  experience: ResumeExperience[];
  education: ResumeEducation[];
  tools: string[] | null;
  languages: string[] | null;
  courses: string[] | null;
  projects: ResumeProject[] | null;
  internships: ResumeExperience[] | null;
}

export interface ScoreDimension {
  score: number;
  max: number;
  comment: string;
}

export interface ResumeScoreBreakdown {
  keyword_match: ScoreDimension;
  skills_alignment: ScoreDimension;
  experience_relevance: ScoreDimension;
  summary_quality: ScoreDimension;
  completeness: ScoreDimension;
  quantified_achievements: ScoreDimension;
  education_fit: ScoreDimension;
}

export interface FitConnection {
  section: 'Experience' | 'Projects';
  index: number;
  entry: string;
  why: string;
}

export interface TailoredResumeDiff {
  summary: { original: string; tailored: string } | null;
  bullets: Array<{
    section: string;
    index: number;
    original?: string;
    tailored?: string;
    tailored_bullets?: string[];
  }>;
  skills_reordered: string[];
  cover_letter: { original: string; tailored: string } | null;
  score?: number;
  score_breakdown?: ResumeScoreBreakdown;
  improvement_tips?: string[];
  connections?: FitConnection[];
}
