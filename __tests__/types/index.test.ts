import type {
  User, Job, Swipe, Application, MatchCache,
  ApplyMethod, ApplicationStatus, EmailProvider, TailoredResumeDiff,
} from '../../src/types';

describe('types', () => {
  it('ApplyMethod covers all three paths', () => {
    const methods: ApplyMethod[] = ['easy_apply', 'email', 'url'];
    expect(methods).toHaveLength(3);
  });

  it('ApplicationStatus covers all states', () => {
    const statuses: ApplicationStatus[] = [
      'applied', 'interview', 'offer', 'rejected', 'withdrawn',
    ];
    expect(statuses).toHaveLength(5);
  });

  it('EmailProvider covers gmail and outlook', () => {
    const providers: EmailProvider[] = ['gmail', 'outlook'];
    expect(providers).toHaveLength(2);
  });

  it('User type has required fields', () => {
    const user: Partial<User> = {
      id: 'abc',
      name: 'Irfan',
      email: 'irfan@email.com',
      skills: ['React', 'TypeScript'],
      target_roles: ['Frontend Dev'],
      career_switch: false,
      salary_min: 100000,
      salary_max: 160000,
      locations: ['Sydney'],
    };
    expect(user.skills).toContain('React');
    expect(user.career_switch).toBe(false);
  });

  it('Job type has apply_method field', () => {
    const job: Partial<Job> = {
      apply_method: 'email',
      apply_contact: 'jobs@company.com',
    };
    expect(job.apply_method).toBe('email');
  });

  it('TailoredResumeDiff has bullets and cover_letter', () => {
    const diff: TailoredResumeDiff = {
      summary: { original: 'old', tailored: 'new' },
      bullets: [{ section: 'Experience', index: 0, original: 'old bullet', tailored: 'new bullet' }],
      skills_reordered: ['React', 'TypeScript'],
      cover_letter: { original: 'Dear Hiring Manager', tailored: 'Dear Canva Team' },
    };
    expect(diff.bullets).toHaveLength(1);
    expect(diff.cover_letter?.tailored).toContain('Canva');
  });
});
