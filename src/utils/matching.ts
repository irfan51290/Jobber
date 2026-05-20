import type { Job, User } from '../types';

export function roleOverlap(jobTitle: string, targetRoles: string[]): number {
  if (!targetRoles.length) return 0;
  const jt = jobTitle.toLowerCase();
  let best = 0;
  for (const role of targetRoles) {
    const r = role.toLowerCase();
    if (jt.includes(r) || r.includes(jt)) {
      best = Math.max(best, 1.0);
    } else {
      const jobWords = new Set(jt.split(/\s+/));
      const roleWords = r.split(/\s+/);
      const matched = roleWords.filter((w) => jobWords.has(w)).length;
      const score = matched / Math.max(roleWords.length, 1);
      best = Math.max(best, score);
    }
  }
  return best;
}

export function skillsOverlap(jobSkills: string[], userSkills: string[]): number {
  if (!jobSkills.length) return 1;
  const userSet = new Set(userSkills.map((s) => s.toLowerCase()));
  const matched = jobSkills.filter((s) => userSet.has(s.toLowerCase())).length;
  return matched / jobSkills.length;
}

export function salaryFit(
  jobMin: number | null,
  jobMax: number | null,
  userMin: number | null,
  userMax: number | null,
): number {
  if (jobMin === null && jobMax === null) return 1;
  if (userMin === null && userMax === null) return 1;
  const jMin = jobMin ?? 0;
  const jMax = jobMax ?? jobMin ?? 0;
  const uMin = userMin ?? 0;
  const uMax = userMax ?? userMin ?? Infinity;
  if (jMin > uMax || jMax < uMin) return 0;
  if (jMin >= uMin && jMax <= uMax) return 1;
  const overlapStart = Math.max(jMin, uMin);
  const overlapEnd = Math.min(jMax, uMax);
  const overlapRange = overlapEnd - overlapStart;
  const jobRange = Math.max(jMax - jMin, 1);
  return Math.min(1, overlapRange / jobRange);
}

export function locationFit(
  jobLocation: string,
  jobRemote: boolean,
  userLocations: string[],
): number {
  if (jobRemote && userLocations.some((l) => l.toLowerCase() === 'remote')) return 1;
  if (jobRemote) return 0.8;
  const jLoc = jobLocation.toLowerCase();
  const match = userLocations.some((l) => jLoc.includes(l.toLowerCase()) || l.toLowerCase().includes(jLoc));
  return match ? 1 : 0;
}

export function calculateMatchScore(job: Job, user: User): number {
  const role = roleOverlap(job.title, user.target_roles);
  const skills = skillsOverlap(job.skills, user.skills);
  const salary = salaryFit(job.salary_min, job.salary_max, user.salary_min, user.salary_max);
  const location = locationFit(job.location, job.remote, user.locations);
  const weighted = role * 40 + skills * 35 + salary * 15 + location * 10;
  return Math.round(Math.min(100, weighted));
}
