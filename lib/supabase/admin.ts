import { createClient } from '@supabase/supabase-js';
import { env } from '@/lib/env';

// Server-only. Bypasses RLS — never import into client components.
export function createAdmin() {
  return createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
