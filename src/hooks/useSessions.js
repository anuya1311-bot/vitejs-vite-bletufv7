import { useState, useCallback, useRef, useEffect } from 'react';
import {
  fetchSessions,
  insertSession,
  upsertSession,
  deleteSession,
  rowToSession,
} from '../lib/supabase';

function makeSession(url = '', ind = '') {
  return {
    id:             crypto.randomUUID(),
    url:            url || '',
    ind:            ind || '',
    comps:          ['', '', '', '', ''],
    stage:          0,
    done:           [],
    topics:         null,
    gapAnalysisRaw: '',
    topic:          null,
    brief:          '',
    draft:          '',
    pol:            '',
    expert:         '',
    label:          url || 'New session',
    createdAt:      new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  };
}

export function useSessions(user) {
  const [sessions, setSessions]       = useState([]);
  const [activeId, setActiveId]       = useState(null);
  const [loading, setLoading]         = useState(true);   // initial DB load
  const [syncStatus, setSyncStatus]   = useState('idle'); // 'idle' | 'saving' | 'saved' | 'error'
  const saveTimers = useRef({});  // debounce timers per session id

  /* ── Load sessions from Supabase on mount ── */
  useEffect(() => {
    if (!user) return;
    (async () => {
      setLoading(true);
      try {
        const rows = await fetchSessions(user.id);
        if (rows.length) {
          const loaded = rows.map(rowToSession);
          setSessions(loaded);
          setActiveId(loaded[0].id);
        } else {
          // Brand new user — create one blank session
          const fresh = makeSession();
          setSessions([fresh]);
          setActiveId(fresh.id);
          await insertSession(fresh, user.id);
        }
      } catch (err) {
        console.error('Error loading sessions:', err);
      } finally {
        setLoading(false);
      }
    })();
  }, [user]);

  /* ── Debounced save to Supabase ── */
  const scheduleSave = useCallback((session) => {
    if (!user) return;
    // Clear any pending save for this session
    if (saveTimers.current[session.id]) {
      clearTimeout(saveTimers.current[session.id]);
    }
    setSyncStatus('saving');
    saveTimers.current[session.id] = setTimeout(async () => {
      try {
        await upsertSession(session, user.id);
        setSyncStatus('saved');
        setTimeout(() => setSyncStatus('idle'), 2000);
      } catch (err) {
        console.error('Save error:', err);
        setSyncStatus('error');
      }
    }, 800); // 800ms debounce — saves after user stops making changes
  }, [user]);

  /* ── Add session ── */
  const addSession = useCallback(async (url = '', ind = '') => {
    const s = makeSession(url, ind);
    setSessions(prev => [...prev, s]);
    setActiveId(s.id);
    if (user) {
      try { await insertSession(s, user.id); }
      catch (err) { console.error('Insert error:', err); }
    }
    return s;
  }, [user]);

  /* ── Remove session ── */
  const removeSession = useCallback(async (id) => {
    setSessions(prev => {
      const next = prev.filter(s => s.id !== id);
      setActiveId(cur => {
        if (cur === id && next.length) return next[next.length - 1].id;
        return cur;
      });
      return next;
    });
    if (user) {
      try { await deleteSession(id); }
      catch (err) { console.error('Delete error:', err); }
    }
  }, [user]);

  /* ── Duplicate session ── */
  const duplicateSession = useCallback(async (id) => {
    setSessions(prev => {
      const src = prev.find(s => s.id === id);
      if (!src) return prev;
      const clone = {
        ...src,
        id:        crypto.randomUUID(),
        label:     `${src.label} (copy)`,
        createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      if (user) {
        insertSession(clone, user.id).catch(err => console.error('Duplicate insert error:', err));
      }
      setActiveId(clone.id);
      return [...prev, clone];
    });
  }, [user]);

  /* ── Update session (auto-saves to Supabase) ── */
  const updateSession = useCallback((id, patch) => {
    setSessions(prev => {
      const next = prev.map(s => {
        if (s.id !== id) return s;
        const updated = { ...s, ...patch };
        scheduleSave(updated);
        return updated;
      });
      return next;
    });
  }, [scheduleSave]);

  const activeSession = sessions.find(s => s.id === activeId) || null;

  return {
    sessions,
    activeId,
    activeSession,
    setActiveId,
    addSession,
    removeSession,
    duplicateSession,
    updateSession,
    loading,
    syncStatus,
  };
}

export { makeSession };