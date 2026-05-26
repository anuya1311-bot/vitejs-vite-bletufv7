import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL      = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error('Missing Supabase env vars. Check your .env file.');
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

/* ─── Session CRUD ─── */

export async function fetchSessions(userId) {
  const { data, error } = await supabase
    .from('sessions')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data;
}

export async function insertSession(session, userId) {
  const { error } = await supabase
    .from('sessions')
    .insert([sessionToRow(session, userId)]);
  if (error) throw error;
}

export async function upsertSession(session, userId) {
  const { error } = await supabase
    .from('sessions')
    .upsert([sessionToRow(session, userId)], { onConflict: 'id' });
  if (error) throw error;
}

export async function deleteSession(sessionId) {
  const { error } = await supabase
    .from('sessions')
    .delete()
    .eq('id', sessionId);
  if (error) throw error;
}

/* ─── Helpers ─── */

// Flatten React state → DB row
function sessionToRow(s, userId) {
  return {
    id:                s.id,
    user_id:           userId,
    url:               s.url           || '',
    ind:               s.ind           || '',
    comps:             s.comps         || [],
    stage:             s.stage         || 0,
    done:              s.done          || [],
    topics:            s.topics        || null,
    gap_analysis_raw:  s.gapAnalysisRaw|| '',
    topic:             s.topic         || null,
    brief:             s.brief         || '',
    draft:             s.draft         || '',
    pol:               s.pol           || '',
    expert:            s.expert        || '',
    label:             s.label         || '',
    created_at:        s.createdAt     || new Date().toISOString(),
    updated_at:        new Date().toISOString(),
  };
}

// DB row → React state shape
export function rowToSession(row) {
  return {
    id:             row.id,
    url:            row.url            || '',
    ind:            row.ind            || '',
    comps:          row.comps          || ['', '', '', '', ''],
    stage:          row.stage          || 0,
    done:           row.done           || [],
    topics:         row.topics         || null,
    gapAnalysisRaw: row.gap_analysis_raw || '',
    topic:          row.topic          || null,
    brief:          row.brief          || '',
    draft:          row.draft          || '',
    pol:            row.pol            || '',
    expert:         row.expert         || '',
    label:          row.label          || row.url || 'Session',
    createdAt:      row.created_at
      ? new Date(row.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : '',
  };
}