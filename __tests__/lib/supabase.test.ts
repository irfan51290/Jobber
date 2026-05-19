import { supabase } from '../../src/lib/supabase';

describe('supabase client', () => {
  it('exports a supabase client instance', () => {
    expect(supabase).toBeDefined();
    expect(typeof supabase.from).toBe('function');
    expect(typeof supabase.auth.getSession).toBe('function');
    expect(typeof supabase.storage.from).toBe('function');
  });

  it('client supabaseUrl is defined', () => {
    // @ts-expect-error accessing internal for test
    const url = supabase.supabaseUrl as string;
    expect(url).toBeDefined();
  });
});
