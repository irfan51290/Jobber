# Jobber — Design Spec
**Date:** 2026-05-19  
**Status:** Approved

---

## Overview

Jobber is a Tinder-style job search iOS app. Users swipe through matched job listings — right to apply, left to skip. The app eliminates the friction of traditional job searching by surfacing well-matched jobs in a fast, mobile-native swipe interface, auto-tailoring resumes per role, and tracking every application in one place.

**Target user:** Job seekers (initially the solo founder) who find traditional job boards overwhelming or easy to ignore. Built to potentially launch to others if proven useful.

---

## Tech Stack

| Layer | Choice | Reason |
|---|---|---|
| Frontend | React Native (Expo) | iOS-first now, Android-ready later without rewrite |
| Backend | Supabase | Auth, PostgreSQL, file storage, edge functions. Open-source, cheaper at scale than Firebase |
| AI | GPT-4 API | Resume parsing + tailoring + match explanation |
| Job data | Adzuna API + Remotive API + scraping | Broad coverage; scraping fills gaps where no API exists |
| Email sending | Gmail API + Microsoft Graph API (OAuth) | Sends applications as the user from their real email address |
| Calendar | expo-calendar | Native iOS Calendar integration for interview reminders |
| Push notifications | Expo Push Notifications | Daily job match digest + interview reminders |
| Design system | Warm & Human aesthetic | Off-white (#fdf6f0), terracotta (#c86e4b), Georgia serif headers |

---

## Core Screens

### 1. Onboarding (first launch only)

**Step 1 — Upload resume**
- User uploads a PDF from Files or Photos
- Supabase Storage saves the master resume
- GPT-4 parses it server-side and returns structured profile data

**Step 2 — Review parsed profile**
- Displays extracted fields: name, current role, skills, years of experience
- Every field is tappable and editable inline
- User confirms before proceeding

**Step 3 — Job preferences**
- **Recommended roles (✨):** AI suggests roles matching the resume — pre-selected, tap to toggle
- **Career switch ideas (🔀):** Roles the user's skills transfer to, visually separated in purple
- **Custom role input:** Free-text to add any unlisted role
- Salary range slider
- Location multiselect (city + remote toggle)
- Career switch toggle (yes/no)
- All fields editable anytime from Profile tab — no re-onboarding needed

**Step 4 — Connect email**
- User signs in with Gmail or Outlook via OAuth
- Required for email-based job applications (app sends as the user from their real address)
- OAuth token stored securely in Supabase; used by Edge Function to call Gmail API / Microsoft Graph API when sending applications
- "Skip for now" allowed — email-apply path will be unavailable until connected; user prompted to connect from Profile tab later

**Step 5 — Ready**
- Shows match count from initial job fetch
- Displays auto-generated cover letter template (editable)
- "Start swiping →" CTA

---

### 2. Swipe Screen (main tab)

The core experience. A stack of job cards ranked by match score against the user's profile.

**Job card contains:**
- Company logo + name
- Job title
- Location + remote indicator
- Salary range
- Skill tags (matching ones highlighted)
- Match % badge (e.g. "98% match")
- "Why you match" strip — short AI-generated explanation, including career switch relevance

**Interactions:**
- Swipe right → triggers apply flow
- Swipe left → skips (card never shown again)
- Tap card → expands to full job description
- Card stack shows depth (2 cards visible behind the front card)
- Physics: drag tilt, snap back if released mid-swipe, fly off on full swipe (react-native-deck-swiper)

**Header:**
- App name ("jobber" in italic Georgia serif)
- Daily new match count ("12 new matches today")
- Profile avatar tap → opens Profile tab

---

### 3. Apply Flow (triggered by right swipe)

**Tailored Resume Review screen always appears first:**
1. GPT-4 rewrites master resume AND cover letter template to match the specific job description
2. Every AI change highlighted in terracotta (resume and cover letter shown as two tabs)
3. "X changes made" summary badge at top
4. User can tap Edit to modify either before sending
5. "Send & Apply →" fires the application
6. Master resume and cover letter template are never modified — each tailored copy stored separately per application in Supabase Storage

**Three apply paths determined by job's `apply_method`:**

| Method | What happens |
|---|---|
| `easy_apply` | Opens LinkedIn job URL in in-app WebView; injects JS to auto-fill the Easy Apply form fields using profile data + attaches tailored resume |
| `email` | Sends tailored resume PDF + tailored cover letter to listed email via Supabase Edge Function |
| `url` | Opens job URL in in-app WebView; injects JS to auto-fill known fields (name, email, phone, LinkedIn, experience); unrecognised fields highlighted for manual completion |

---

### 4. Application Tracker (Applied tab)

**Stats row:** Applied / Interview / Offer counts at a glance

**Filter tabs:** All · Applied · Interview · Offer · Rejected

**Per-application card shows:**
- Company + job title + salary
- Status badge (Applied / Interview / Offer / Rejected)
- Inline reminder for upcoming interviews or offer deadlines

**Tap to expand:**
- Full job description
- Notes field (free text)
- Status update picker
- Tailored resume used for this application (view/download)
- Interview date + "Add to Calendar" button → writes event to native iOS Calendar via expo-calendar with 24h and 1h reminders

**Status progression:** Applied → Interview → Offer → Rejected / Withdrawn

---

### 5. Profile Tab

Editable at any time. Changes immediately affect future job matching.

**Sections:**
- Personal info (name, email, phone, LinkedIn URL)
- Current role + years of experience
- Skills (add/remove tags)
- Target roles (same recommended + career switch + custom layout as onboarding step 3)
- Salary range slider
- Location preferences
- Career switch toggle
- Master resume (re-upload triggers re-parse; field diff shown — accept/reject changes individually)
- Cover letter template (editable rich text)
- Connected email account (Gmail / Outlook OAuth — connect, reconnect, or disconnect)

---

## Job Sourcing Pipeline

A background Supabase Edge Function runs on a daily cron:

1. **Adzuna API** — broad job coverage, structured data
2. **Remotive API** — remote-specific roles
3. **LinkedIn scraping** — roles not in APIs (rate-limited carefully)
4. **Other board scraping** — Seek, Indeed AU as needed

All listings normalised into a single `jobs` table: title, company, location, salary_min, salary_max, remote, skills[], description, source, apply_method, apply_contact.

---

## Matching Engine

On swipe screen load, Supabase queries jobs ranked by match score. Already-swiped jobs (stored in `swipes` table) are excluded.

**Match score factors:**
- Role title similarity to target roles (highest weight)
- Skills overlap (resume skills vs job required skills)
- Salary range fit
- Location / remote match
- Career switch relevance (if toggle is on)

GPT-4 generates the "Why you match" blurb per card on first display, cached in `match_cache` table per user+job pair.

---

## Resume Tailoring

**Triggered by right swipe:**
1. Fetch job description from `jobs` table
2. Send master resume text + job description to GPT-4: tailor bullet points, reorder skills, adjust summary — preserve factual accuracy, do not fabricate
3. Return structured diff (changed fields + new values)
4. Display Tailored Resume Review screen with highlights
5. User approves → tailored PDF generated → stored in Supabase Storage linked to `applications` record

Master resume is always the source of truth. Each application has its own stored tailored copy.

---

## Notifications

| Trigger | Message |
|---|---|
| Daily (morning) | "X new jobs match your profile — start swiping" |
| 24h before interview | "Interview with [Company] tomorrow at [time]" |
| 1h before interview | "Your interview with [Company] starts in 1 hour" |
| Offer deadline -2 days | "Your [Company] offer expires in 2 days — respond soon" |
| 2 weeks post-apply | "You applied to [Company] 2 weeks ago — heard back?" |

---

## Data Model

```
users
  id, name, email, phone, linkedin_url,
  current_role, years_experience, skills[],
  target_roles[], career_switch (bool),
  salary_min, salary_max, locations[],
  master_resume_url, cover_letter_template,
  email_provider (gmail/outlook/null),
  email_oauth_token (encrypted),
  profile_data (jsonb)

jobs
  id, title, company, company_logo_url,
  location, remote (bool),
  salary_min, salary_max,
  skills[], description,
  source, apply_method, apply_contact,
  fetched_at

swipes
  user_id, job_id, direction (left/right), created_at

applications
  id, user_id, job_id,
  status (applied/interview/offer/rejected/withdrawn),
  tailored_resume_url,
  notes, interview_at, offer_deadline,
  created_at, updated_at

match_cache
  user_id, job_id, score, why_blurb, created_at
```

---

## Design System

- **Background:** #fdf6f0 (warm off-white)
- **Surface:** #ffffff
- **Border:** #f3e8e0
- **Primary text:** #1a1207
- **Accent (terracotta):** #c86e4b — primary actions, highlights, swipe right
- **Career switch purple:** #7c6faa
- **Success green:** #2d7a4f
- **Error red:** #d97264
- **Typography:** Georgia/serif italic for headings + wordmark; DM Sans for body/UI (not Inter)
- **Touch targets:** Minimum 44×44px
- **Card physics:** react-native-deck-swiper
- **Icons:** @phosphor-icons/react-native
- **Haptics:** Haptic feedback on swipe completion (Expo Haptics)
- **Accessibility:** WCAG AA contrast throughout

---

## Out of Scope (MVP)

- Android build (React Native-ready, not prioritised yet)
- In-app recruiter messaging
- Company reviews / Glassdoor integration
- Referral / invite system
- Paid tier / monetisation
