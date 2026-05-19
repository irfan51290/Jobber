import { useProfileStore } from '../../src/stores/profileStore';

describe('profileStore', () => {
  beforeEach(() => {
    useProfileStore.setState({ profile: null, draft: null });
  });

  it('starts with no profile', () => {
    expect(useProfileStore.getState().profile).toBeNull();
  });

  it('setDraft stores draft profile fields', () => {
    useProfileStore.getState().setDraft({ name: 'Irfan', skills: ['React'] });
    expect(useProfileStore.getState().draft?.name).toBe('Irfan');
    expect(useProfileStore.getState().draft?.skills).toContain('React');
  });

  it('mergeDraft updates individual fields', () => {
    useProfileStore.getState().setDraft({ name: 'Irfan', skills: ['React'] });
    useProfileStore.getState().mergeDraft({ skills: ['React', 'TypeScript'] });
    expect(useProfileStore.getState().draft?.skills).toHaveLength(2);
    expect(useProfileStore.getState().draft?.name).toBe('Irfan');
  });
});
