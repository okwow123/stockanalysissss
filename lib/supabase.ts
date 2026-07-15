import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Locale, StockAnalysisRow } from '@/types/stock';

let _admin: SupabaseClient | null = null;

/**
 * Server-side Supabase client using the service role key.
 * NEVER expose this to the browser — it bypasses Row Level Security.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (_admin) return _admin;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error(
      'Missing Supabase env vars. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local',
    );
  }

  _admin = createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
  return _admin;
}

export async function findAnalysis(
  symbol: string,
  language: Locale,
): Promise<StockAnalysisRow | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('stock_analysis')
    .select('*')
    .eq('symbol', symbol)
    .eq('language', language)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('[supabase] findAnalysis error:', error);
    return null;
  }
  return (data as StockAnalysisRow | null) ?? null;
}

export async function insertAnalysis(
  row: Omit<StockAnalysisRow, 'id' | 'created_at'>,
): Promise<StockAnalysisRow | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('stock_analysis')
    .insert(row)
    .select('*')
    .single();

  if (error) {
    console.error('[supabase] insertAnalysis error:', error);
    return null;
  }
  return data as StockAnalysisRow;
}

export async function listRecentAnalyses(limit = 8): Promise<StockAnalysisRow[]> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('stock_analysis')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('[supabase] listRecentAnalyses error:', error);
    return [];
  }
  return (data as StockAnalysisRow[]) ?? [];
}
