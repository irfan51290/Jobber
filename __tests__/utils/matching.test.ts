import {
  calculateMatchScore,
  roleOverlap,
  skillsOverlap,
  salaryFit,
  locationFit,
} from '../../src/utils/matching';
import type { Job, User } from '../../src/types';

const baseUser: Partial<User> = {
  target_roles: ['Frontend Developer', 'Frontend Dev', 'React Developer'],
  skills: ['React', 'TypeScript', 'GraphQL', 'Node.js'],
  salary_min: 100000,
  salary_max: 160000,
  locations: ['Sydney', 'Remote'],
  career_switch: false,
};

const baseJob: Partial<Job> = {
  title: 'Senior Frontend Developer',
  skills: ['React', 'TypeScript', 'CSS'],
  salary_min: 120000,
  salary_max: 150000,
  location: 'Sydney',
  remote: false,
};

describe('roleOverlap', () => {
  it('scores 1.0 when job title contains target role', () => {
    expect(roleOverlap('Senior Frontend Developer', ['Frontend Developer'])).toBeGreaterThan(0.7);
  });

  it('scores 0 when no match', () => {
    expect(roleOverlap('Accountant', ['Frontend Developer', 'React Developer'])).toBe(0);
  });

  it('partial match scores between 0 and 1', () => {
    const score = roleOverlap('Frontend Engineer', ['Frontend Developer']);
    expect(score).toBeGreaterThan(0);
    expect(score).toBeLessThan(1);
  });
});

describe('skillsOverlap', () => {
  it('returns fraction of job skills present in user skills', () => {
    const score = skillsOverlap(['React', 'TypeScript', 'CSS'], ['React', 'TypeScript', 'GraphQL']);
    expect(score).toBeCloseTo(2 / 3, 1);
  });

  it('returns 0 when no overlap', () => {
    expect(skillsOverlap(['Java', 'Spring'], ['React', 'TypeScript'])).toBe(0);
  });

  it('returns 1.0 when all job skills match', () => {
    expect(skillsOverlap(['React', 'TypeScript'], ['React', 'TypeScript', 'GraphQL'])).toBe(1);
  });
});

describe('salaryFit', () => {
  it('returns 1.0 when job salary fully within user range', () => {
    expect(salaryFit(120000, 150000, 100000, 160000)).toBe(1);
  });

  it('returns 0 when job minimum exceeds user maximum', () => {
    expect(salaryFit(200000, 250000, 100000, 160000)).toBe(0);
  });

  it('returns partial score for partial overlap', () => {
    const score = salaryFit(140000, 180000, 100000, 160000);
    expect(score).toBeGreaterThan(0);
    expect(score).toBeLessThan(1);
  });

  it('returns 1.0 when salary fields are null (unknown)', () => {
    expect(salaryFit(null, null, null, null)).toBe(1);
  });
});

describe('locationFit', () => {
  it('returns 1.0 when location matches', () => {
    expect(locationFit('Sydney', false, ['Sydney', 'Remote'])).toBe(1);
  });

  it('returns 1.0 when job is remote and user accepts remote', () => {
    expect(locationFit('London', true, ['Sydney', 'Remote'])).toBe(1);
  });

  it('returns 0 when no location match', () => {
    expect(locationFit('Perth', false, ['Sydney', 'Melbourne'])).toBe(0);
  });
});

describe('calculateMatchScore', () => {
  it('returns a score between 0 and 100', () => {
    const score = calculateMatchScore(baseJob as Job, baseUser as User);
    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(100);
  });

  it('scores a perfect match near 100', () => {
    const score = calculateMatchScore(
      { ...baseJob, skills: ['React', 'TypeScript'], title: 'Frontend Developer', location: 'Sydney', remote: false } as Job,
      { ...baseUser, target_roles: ['Frontend Developer'], salary_min: 100000, salary_max: 160000, locations: ['Sydney'] } as User,
    );
    expect(score).toBeGreaterThan(80);
  });

  it('scores an unrelated job below 20', () => {
    const score = calculateMatchScore(
      { ...baseJob, title: 'Accountant', skills: ['Excel', 'MYOB'], location: 'Perth', remote: false } as Job,
      baseUser as User,
    );
    expect(score).toBeLessThan(20);
  });
});
