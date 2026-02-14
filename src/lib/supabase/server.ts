import { createClient as createSupabaseClient } from "@supabase/supabase-js";

// Server-side client with service role (full access, bypasses RLS)
export function createServerClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}
