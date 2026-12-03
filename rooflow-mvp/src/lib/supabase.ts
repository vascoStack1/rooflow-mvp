import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabaseConfigured = Boolean(url && anonKey)

// null when the env variables are missing, so the app can show a clear message instead of crashing.
export const supabase: SupabaseClient | null = supabaseConfigured ? createClient(url as string, anonKey as string) : null
