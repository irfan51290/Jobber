import { useAuthStore } from '../../src/stores/authStore';

describe('authStore', () => {
  beforeEach(() => {
    useAuthStore.setState({ session: null, user: null, loading: true });
  });

  it('starts with loading true and no session', () => {
    const state = useAuthStore.getState();
    expect(state.session).toBeNull();
    expect(state.loading).toBe(true);
  });

  it('setSession updates session and loading', () => {
    useAuthStore.getState().setSession({ access_token: 'tok' } as any);
    expect(useAuthStore.getState().session?.access_token).toBe('tok');
    expect(useAuthStore.getState().loading).toBe(false);
  });

  it('clearSession resets state', () => {
    useAuthStore.getState().setSession({ access_token: 'tok' } as any);
    useAuthStore.getState().clearSession();
    expect(useAuthStore.getState().session).toBeNull();
  });
});
