import { renderHook, waitFor } from '@testing-library/react-native';
import { useJobs } from '../../src/hooks/useJobs';

jest.mock('../../src/lib/supabase', () => ({
  supabase: {
    functions: {
      invoke: jest.fn().mockResolvedValue({
        data: {
          data: [
            {
              id: 'job-1',
              title: 'Frontend Developer',
              company: 'Canva',
              score: 92,
              why_blurb: 'Strong React and TypeScript match.',
              skills: ['React', 'TypeScript'],
              remote: false,
              location: 'Sydney',
              salary_min: 120000,
              salary_max: 150000,
              apply_method: 'url',
              apply_contact: 'https://canva.com/jobs/1',
            },
          ],
        },
        error: null,
      }),
    },
  },
}));

describe('useJobs', () => {
  it('fetches and returns scored jobs', async () => {
    const { result } = renderHook(() => useJobs());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.jobs).toHaveLength(1);
    expect(result.current.jobs[0].score).toBe(92);
    expect(result.current.jobs[0].title).toBe('Frontend Developer');
  });

  it('starts in loading state', () => {
    const { result } = renderHook(() => useJobs());
    expect(result.current.loading).toBe(true);
  });

  it('exposes removeJob to remove a swiped job from the stack', async () => {
    const { result } = renderHook(() => useJobs());
    await waitFor(() => expect(result.current.loading).toBe(false));
    result.current.removeJob('job-1');
    await waitFor(() => expect(result.current.jobs).toHaveLength(0));
  });
});
