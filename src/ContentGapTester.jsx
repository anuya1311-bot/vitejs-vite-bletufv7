import { useState, useCallback, useRef } from "react";
import { supabase } from "./lib/supabase";
import { useSessions } from "./hooks/useSessions";

/* ‚îÄ‚îÄ‚îÄ Design tokens ‚îÄ‚îÄ‚îÄ */
const C = {
  bg: "#0F0F0F", surf: "#161616", card: "#1C1C1C", bdr: "#2A2A2A",
  accent: "#D97757", accentS: "rgba(217,119,87,0.10)", accentB: "rgba(217,119,87,0.28)",
  green: "#4CAF82", greenS: "rgba(76,175,130,0.12)", greenB: "rgba(76,175,130,0.3)",
  orange: "#F0A050", orangeS: "rgba(240,160,80,0.12)",
  text: "#F0EDE8", muted: "#888", dim: "#2A2A2A",
  sidebar: "#111111",
};

const CAT_COLORS = {
  "Regulatory & Compliance": "#D97757",
  "Fintech & Banking": "#7F77DD",
  "Technology & API": "#4A9EF5",
  "Product & Features": "#4CAF82",
  "Educational": "#F0A050",
  "Industry Use Cases": "#C76FD4",
  "Comparison & Alternatives": "#E05C5C",
  "Thought Leadership": "#5BC4C4",
};

const STAGES = ["Gap Analysis", "Create Brief", "First Draft", "Make It Yours", "Export"];

const G = `
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600&family=JetBrains+Mono:wght@400;500&display=swap');
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: ${C.bg}; color: ${C.text}; font-family: 'Inter', sans-serif; -webkit-font-smoothing: antialiased; overflow: hidden; }
  @keyframes fadeUp  { from { opacity:0; transform:translateY(10px) } to { opacity:1; transform:translateY(0) } }
  @keyframes slideIn { from { opacity:0; transform:translateX(-8px) } to { opacity:1; transform:translateX(0) } }
  @keyframes spin    { to { transform: rotate(360deg) } }
  @keyframes pulse   { 0%,100%{opacity:1} 50%{opacity:0.25} }
  @keyframes slideUp { from{opacity:0;transform:translateY(6px)} to{opacity:1;transform:translateY(0)} }
  ::-webkit-scrollbar { width: 4px; height: 4px; }
  ::-webkit-scrollbar-thumb { background: #2A2A2A; border-radius: 4px; }
  input, textarea { color-scheme: dark; font-family: 'Inter', sans-serif; }
`;

/* ‚îÄ‚îÄ‚îÄ API ‚îÄ‚îÄ‚îÄ */
async function callClaude(prompt, systemPrompt, useWebSearch = false) {
  const body = {
    model: "claude-sonnet-4-20250514",
    max_tokens: 4000,
    messages: [{ role: "user", content: prompt }],
  };
  if (systemPrompt) body.system = systemPrompt;
  if (useWebSearch) body.tools = [{ type: "web_search_20250305", name: "web_search" }];
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  return data.content?.map(b => b.text || "").join("") || "";
}

function parseTopics(raw) {
  try {
    const match = raw.match(/```json\s*([\s\S]*?)```/) || raw.match(/(\[[\s\S]*\])/);
    const jsonStr = match ? match[1] : raw;
    const parsed = JSON.parse(jsonStr.trim());
    return Array.isArray(parsed) ? parsed.map((t, i) => ({ ...t, id: i + 1 })) : [];
  } catch { return []; }
}

/* ‚îÄ‚îÄ‚îÄ Shared UI ‚îÄ‚îÄ‚îÄ */
function Spinner({ color = C.accent, size = 22 }) {
  return <div style={{ width: size, height: size, border: `1.5px solid ${C.bdr}`, borderTopColor: color, borderRadius: "50%", animation: "spin .7s linear infinite", flexShrink: 0 }} />;
}

/* ‚îÄ‚îÄ‚îÄ Sync status badge ‚îÄ‚îÄ‚îÄ */
function SyncBadge({ status }) {
  if (status === 'idle') return null;
  const map = {
    saving: { label: 'Saving‚Ä¶',  color: C.orange },
    saved:  { label: '‚úì Saved',  color: C.green  },
    error:  { label: '‚ö† Sync error', color: '#FF7070' },
  };
  const s = map[status];
  return (
    <span style={{ fontSize: 10, color: s.color, fontFamily: "JetBrains Mono, monospace", background: C.surf, border: `0.5px solid ${C.bdr}`, padding: "2px 8px", borderRadius: 4 }}>
      {s.label}
    </span>
  );
}

function StatusPill({ stage, done, analyzing }) {
  if (analyzing) return <span style={{ fontSize: 10, color: C.orange, fontFamily: "JetBrains Mono, monospace" }}>Scanning‚Ä¶</span>;
  if (done.includes(5)) return <span style={{ fontSize: 10, color: C.green }}>‚úì Done</span>;
  if (stage === 0 && !done.length) return <span style={{ fontSize: 10, color: C.muted }}>Ready</span>;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
      <div style={{ width: 5, height: 5, borderRadius: "50%", background: C.orange, animation: "pulse 1.4s infinite" }} />
      <span style={{ fontSize: 10, color: C.orange, fontFamily: "JetBrains Mono, monospace" }}>{STAGES[stage - 1] || "Running"}</span>
    </div>
  );
}

/* ‚îÄ‚îÄ‚îÄ Sidebar ‚îÄ‚îÄ‚îÄ */
function Sidebar({ sessions, activeId, analyzing, user, onSelect, onAdd, onRemove, onDuplicate, onLogout, collapsed, onToggle }) {
  const [adding, setAdding] = useState(false);
  const [newUrl, setNewUrl] = useState("");
  const [newInd, setNewInd] = useState("");

  const submit = () => {
    if (!newUrl.trim()) return;
    onAdd(newUrl.trim(), newInd.trim());
    setNewUrl(""); setNewInd(""); setAdding(false);
  };

  const w = collapsed ? 52 : 264;
  return (
    <div style={{ width: w, minWidth: w, height: "100vh", background: C.sidebar, borderRight: `1px solid ${C.bdr}`, display: "flex", flexDirection: "column", transition: "width .2s, min-width .2s", overflow: "hidden", flexShrink: 0, zIndex: 10 }}>
      <div style={{ height: 54, display: "flex", alignItems: "center", justifyContent: "space-between", padding: collapsed ? "0 11px" : "0 14px", borderBottom: `1px solid ${C.bdr}`, flexShrink: 0 }}>
        {!collapsed && (
          <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
            <div style={{ width: 22, height: 22, borderRadius: 5, background: C.accent, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, color: "#fff" }}>C</div>
            <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: "-.2px" }}>URL Sessions</span>
            <span style={{ fontSize: 9, color: C.muted, background: C.card, border: `0.5px solid ${C.bdr}`, padding: "1px 5px", borderRadius: 3, fontFamily: "JetBrains Mono, monospace" }}>{sessions.length}</span>
          </div>
        )}
        <button onClick={onToggle} style={{ background: "transparent", border: `0.5px solid ${C.bdr}`, borderRadius: 6, color: C.muted, cursor: "pointer", padding: "5px 7px", fontSize: 12 }}>
          {collapsed ? "‚Ä∫" : "‚Äπ"}
        </button>
      </div>

      {!collapsed && (
        <>
          <div style={{ padding: "10px 12px", borderBottom: `1px solid ${C.bdr}`, flexShrink: 0 }}>
            {adding ? (
              <div style={{ animation: "fadeUp .2s ease" }}>
                <input autoFocus value={newUrl} onChange={e => setNewUrl(e.target.value)} placeholder="yourdomain.com"
                  onKeyDown={e => { if (e.key === "Enter") submit(); if (e.key === "Escape") setAdding(false); }}
                  style={{ width: "100%", padding: "7px 10px", background: C.card, border: `1px solid ${C.accent}`, borderRadius: 6, color: C.text, fontSize: 12, outline: "none", marginBottom: 6 }} />
                <input value={newInd} onChange={e => setNewInd(e.target.value)} placeholder="Industry / niche (optional)"
                  onKeyDown={e => { if (e.key === "Enter") submit(); if (e.key === "Escape") setAdding(false); }}
                  style={{ width: "100%", padding: "7px 10px", background: C.card, border: `0.5px solid ${C.bdr}`, borderRadius: 6, color: C.text, fontSize: 12, outline: "none", marginBottom: 8 }} />
                <div style={{ display: "flex", gap: 6 }}>
                  <button onClick={submit} style={{ flex: 1, padding: "6px", background: C.accent, color: "#fff", border: "none", borderRadius: 6, fontSize: 11, fontWeight: 500, cursor: "pointer" }}>Add</button>
                  <button onClick={() => { setAdding(false); setNewUrl(""); setNewInd(""); }} style={{ flex: 1, padding: "6px", background: "transparent", color: C.muted, border: `0.5px solid ${C.bdr}`, borderRadius: 6, fontSize: 11, cursor: "pointer" }}>Cancel</button>
                </div>
              </div>
            ) : (
              <button onClick={() => setAdding(true)} style={{ width: "100%", padding: "7px", background: C.accentS, border: `0.5px dashed ${C.accent}`, borderRadius: 7, color: C.accent, fontSize: 11, fontWeight: 500, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 5 }}>
                <span style={{ fontSize: 14 }}>+</span> Add URL
              </button>
            )}
          </div>

          <div style={{ flex: 1, overflowY: "auto", padding: "8px 0" }}>
            {sessions.map((s, idx) => {
              const isActive = s.id === activeId;
              const isAnalyzing = analyzing === s.id;
              return (
                <div key={s.id} onClick={() => onSelect(s.id)}
                  style={{ margin: "0 8px 4px", borderRadius: 8, padding: "10px 10px 8px", background: isActive ? C.accentS : "transparent", border: `0.5px solid ${isActive ? C.accentB : "transparent"}`, cursor: "pointer", transition: "all .15s", animation: "slideIn .2s ease" }}
                  onMouseEnter={e => { if (!isActive) e.currentTarget.style.background = C.card; }}
                  onMouseLeave={e => { if (!isActive) e.currentTarget.style.background = "transparent"; }}>
                  <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 6 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 3 }}>
                        <span style={{ fontSize: 9, fontFamily: "JetBrains Mono, monospace", fontWeight: 500, color: isActive ? C.accent : C.muted, background: isActive ? C.accentB : C.dim, padding: "1px 5px", borderRadius: 3, flexShrink: 0 }}>#{String(idx + 1).padStart(2, "0")}</span>
                        <span style={{ fontSize: 12, fontWeight: 500, color: isActive ? C.text : "#AAA", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.url || "‚Äî"}</span>
                      </div>
                      {s.ind && <div style={{ fontSize: 10, color: C.muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginBottom: 4 }}>{s.ind}</div>}
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        <StatusPill stage={s.stage} done={s.done} analyzing={isAnalyzing} />
                        {s.topics && <span style={{ fontSize: 9, color: C.muted, fontFamily: "JetBrains Mono, monospace" }}>{s.topics.length} gaps</span>}
                      </div>
                      {s.stage > 0 && (
                        <div style={{ marginTop: 6, display: "flex", gap: 2 }}>
                          {STAGES.map((_, i) => (
                            <div key={i} style={{ flex: 1, height: 2, borderRadius: 2, background: s.done.includes(i + 1) ? C.green : s.stage === i + 1 ? C.orange : C.bdr, transition: "background .3s" }} />
                          ))}
                        </div>
                      )}
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 3, flexShrink: 0 }}>
                      <button onClick={e => { e.stopPropagation(); onDuplicate(s.id); }} title="Duplicate" style={{ background: "transparent", border: `0.5px solid ${C.bdr}`, borderRadius: 4, color: C.muted, cursor: "pointer", padding: "2px 5px", fontSize: 10 }}>‚ßâ</button>
                      {sessions.length > 1 && <button onClick={e => { e.stopPropagation(); onRemove(s.id); }} title="Remove" style={{ background: "transparent", border: `0.5px solid ${C.bdr}`, borderRadius: 4, color: C.muted, cursor: "pointer", padding: "2px 5px", fontSize: 10 }}>‚úï</button>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* User + Logout */}
          <div style={{ padding: "12px 14px", borderTop: `1px solid ${C.bdr}`, flexShrink: 0 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 11, fontWeight: 500, color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {user?.email}
                </div>
                <div style={{ fontSize: 9, color: C.muted, fontFamily: "JetBrains Mono, monospace", marginTop: 1 }}>
                  ContentGap <span style={{ color: C.accent }}>¬∑</span> Free
                </div>
              </div>
              <button onClick={onLogout} title="Log out"
                style={{ background: "transparent", border: `0.5px solid ${C.bdr}`, borderRadius: 6, color: C.muted, cursor: "pointer", padding: "5px 8px", fontSize: 10, flexShrink: 0, transition: "all .15s" }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = "#FF7070"; e.currentTarget.style.color = "#FF7070"; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = C.bdr; e.currentTarget.style.color = C.muted; }}>
                Log out
              </button>
            </div>
          </div>
        </>
      )}

      {collapsed && (
        <div style={{ flex: 1, overflowY: "auto", padding: "8px 0", display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
          {sessions.map((s, idx) => (
            <div key={s.id} onClick={() => onSelect(s.id)} title={s.url || `Session ${idx + 1}`}
              style={{ width: 30, height: 30, borderRadius: 7, cursor: "pointer", background: s.id === activeId ? C.accentS : C.card, border: `0.5px solid ${s.id === activeId ? C.accentB : C.bdr}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 600, color: s.id === activeId ? C.accent : C.muted, fontFamily: "JetBrains Mono, monospace" }}>
              {idx + 1}
            </div>
          ))}
          <button onClick={onToggle} style={{ width: 30, height: 30, borderRadius: 7, background: "transparent", border: `0.5px dashed ${C.accent}`, color: C.accent, cursor: "pointer", fontSize: 16, display: "flex", alignItems: "center", justifyContent: "center" }}>+</button>
        </div>
      )}
    </div>
  );
}

/* ‚îÄ‚îÄ‚îÄ Pipeline bar ‚îÄ‚îÄ‚îÄ */
function PipelineBar({ stage, done, setStage }) {
  return (
    <div style={{ display: "flex", alignItems: "center", marginBottom: 28 }}>
      {STAGES.map((label, i) => {
        const id = i + 1;
        const isDone = done.includes(id);
        const isActive = stage === id;
        const canClick = isDone || done.includes(id - 1) || id === 1;
        return (
          <div key={id} style={{ display: "flex", alignItems: "center", flex: 1 }}>
            <div onClick={() => canClick && setStage(id)} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 5, flex: 1, padding: "7px 3px", borderRadius: 7, cursor: canClick ? "pointer" : "default" }}>
              <div style={{ width: 34, height: 34, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", border: `1.5px solid ${isDone ? C.green : isActive ? C.orange : C.bdr}`, background: isDone ? C.greenS : isActive ? C.orangeS : C.card, boxShadow: isDone ? `0 0 0 3px ${C.greenS}` : isActive ? `0 0 0 3px ${C.orangeS}` : "none", transition: "all .25s" }}>
                <span style={{ fontSize: isDone ? 14 : 11, fontWeight: 500, color: isDone ? C.green : isActive ? C.orange : C.muted, fontFamily: "JetBrains Mono, monospace" }}>{isDone ? "‚úì" : String(i + 1).padStart(2, "0")}</span>
              </div>
              <span style={{ fontSize: 10, fontWeight: isActive || isDone ? 500 : 400, color: isDone ? C.green : isActive ? C.orange : C.muted, textAlign: "center", whiteSpace: "nowrap" }}>{label}</span>
            </div>
            {i < STAGES.length - 1 && <div style={{ height: 1.5, width: 14, flexShrink: 0, marginTop: -16, borderRadius: 2, background: isDone ? C.green : C.bdr, transition: "background .3s" }} />}
          </div>
        );
      })}
    </div>
  );
}

function InfoBox({ children }) {
  return <div style={{ background: C.accentS, border: `0.5px solid rgba(217,119,87,0.2)`, borderRadius: 8, padding: "10px 14px", fontSize: 12.5, color: C.muted, lineHeight: 1.65, marginBottom: 16 }}>{children}</div>;
}

function TopicBanner({ topic }) {
  return (
    <div style={{ background: C.accentS, border: `0.5px solid rgba(217,119,87,0.2)`, borderRadius: 8, padding: "11px 15px", marginBottom: 14, display: "flex", gap: 10, alignItems: "flex-start" }}>
      <span style={{ color: C.accent, fontSize: 15 }}>‚ú¶</span>
      <div>
        <div style={{ fontSize: 10, color: C.accent, fontFamily: "JetBrains Mono, monospace", textTransform: "uppercase", letterSpacing: 1, marginBottom: 3 }}>Selected topic</div>
        <div style={{ fontSize: 13, fontWeight: 500, color: C.text, lineHeight: 1.45 }}>{topic.title}</div>
        {topic.keyword && <div style={{ fontSize: 10, color: C.muted, fontFamily: "JetBrains Mono, monospace", marginTop: 3 }}>{topic.keyword}</div>}
      </div>
    </div>
  );
}

function EditablePanel({ content, onSave, label, status, loading, loadingMsg }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState("");
  return (
    <div style={{ background: C.card, border: `0.5px solid ${C.bdr}`, borderRadius: 10, overflow: "hidden", marginTop: 12 }}>
      <div style={{ padding: "9px 13px", borderBottom: `0.5px solid ${C.bdr}`, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
          {loading && <span style={{ width: 5, height: 5, borderRadius: "50%", background: C.accent, display: "inline-block", animation: "pulse 1.4s infinite" }} />}
          <span style={{ fontSize: 10, fontWeight: 500, color: C.muted, fontFamily: "JetBrains Mono, monospace", textTransform: "uppercase", letterSpacing: .8 }}>{label}</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
          {status && !loading && <span style={{ fontSize: 10, color: C.green, fontFamily: "JetBrains Mono, monospace" }}>{status}</span>}
          {content && !loading && !editing && <button onClick={() => { setVal(content); setEditing(true); }} style={{ padding: "2px 9px", borderRadius: 5, background: "transparent", color: C.muted, border: `0.5px solid ${C.bdr}`, fontSize: 10, cursor: "pointer" }}>Edit</button>}
          {editing && <>
            <button onClick={() => setEditing(false)} style={{ padding: "2px 9px", borderRadius: 5, background: "transparent", color: C.muted, border: `0.5px solid ${C.bdr}`, fontSize: 10, cursor: "pointer" }}>Cancel</button>
            <button onClick={() => { onSave(val); setEditing(false); }} style={{ padding: "2px 9px", borderRadius: 5, background: C.accent, color: "#fff", border: "none", fontSize: 10, cursor: "pointer", fontWeight: 500 }}>Save</button>
          </>}
        </div>
      </div>
      {loading ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 40, gap: 10 }}>
          <Spinner />
          <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: 11, color: C.muted }}>{loadingMsg}</span>
        </div>
      ) : editing ? (
        <>
          <textarea autoFocus value={val} onChange={e => setVal(e.target.value)} style={{ width: "100%", padding: "14px", background: C.surf, border: "none", borderTop: `1.5px solid ${C.accent}`, color: C.text, fontSize: 12.5, lineHeight: 1.8, outline: "none", resize: "vertical", minHeight: 240 }} />
          <div style={{ padding: "9px 13px", borderTop: `0.5px solid ${C.bdr}`, display: "flex", justifyContent: "flex-end", gap: 7 }}>
            <button onClick={() => setEditing(false)} style={{ padding: "5px 12px", borderRadius: 6, background: "transparent", color: C.muted, border: `0.5px solid ${C.bdr}`, cursor: "pointer", fontSize: 11 }}>Cancel</button>
            <button onClick={() => { onSave(val); setEditing(false); }} style={{ padding: "5px 12px", borderRadius: 6, background: C.accent, color: "#fff", border: "none", cursor: "pointer", fontSize: 11, fontWeight: 500 }}>Save</button>
          </div>
        </>
      ) : (
        <div style={{ padding: "14px", fontSize: 13, lineHeight: 1.85, color: C.text, whiteSpace: "pre-wrap", minHeight: 90, maxHeight: 340, overflowY: "auto" }}>{content}</div>
      )}
    </div>
  );
}

function ScanningCard({ url, compCount, step }) {
  const steps = [`Crawling ${url}‚Ä¶`, `Reading your existing posts‚Ä¶`, `Scanning ${compCount} competitor site${compCount !== 1 ? "s" : ""}‚Ä¶`, `Identifying keyword gaps‚Ä¶`, `Ranking by opportunity‚Ä¶`, `Building topic list‚Ä¶`];
  return (
    <div style={{ background: C.card, border: `0.5px solid ${C.bdr}`, borderRadius: 10, padding: "32px 24px", display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
      <Spinner size={36} />
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: 15, fontWeight: 500, marginBottom: 8 }}>Running live gap analysis</div>
        <div style={{ fontSize: 12, color: C.muted, fontFamily: "JetBrains Mono, monospace", animation: "pulse 1.5s infinite" }}>{steps[step % steps.length]}</div>
      </div>
      <div style={{ width: "100%", maxWidth: 320 }}>
        {steps.map((s, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "5px 0" }}>
            <div style={{ width: 16, height: 16, borderRadius: "50%", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: i < step ? C.greenS : i === step ? C.orangeS : C.dim, border: `1px solid ${i < step ? C.green : i === step ? C.orange : C.bdr}`, fontSize: 9, color: i < step ? C.green : i === step ? C.orange : C.muted }}>
              {i < step ? "‚úì" : i === step ? <div style={{ width: 5, height: 5, borderRadius: "50%", background: C.orange, animation: "pulse 1s infinite" }} /> : ""}
            </div>
            <span style={{ fontSize: 11, color: i < step ? C.green : i === step ? C.text : C.muted }}>{s}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ‚îÄ‚îÄ‚îÄ ContentGap pipeline (per session) ‚îÄ‚îÄ‚îÄ */
function ContentGapMain({ session, updateSession, setAnalyzing, showToast }) {
  const { stage, done, url, ind, comps, topics, topic, brief, draft, pol, expert } = session;
  const [loading, setLoading] = useState(false);
  const [scanStep, setScanStep] = useState(0);
  const scanTimer = useRef(null);

  const upd = useCallback((patch) => updateSession(session.id, patch), [session.id, updateSession]);
  const go  = n => upd({ stage: n });

  const inp  = { width: "100%", padding: "9px 11px", background: C.surf, border: `0.5px solid ${C.bdr}`, borderRadius: 7, color: C.text, fontSize: 12.5, outline: "none", transition: "border-color .15s" };
  const btnP = { background: C.accent, color: "#fff", border: "none", padding: "8px 18px", borderRadius: 8, fontSize: 12.5, fontWeight: 500, cursor: "pointer" };
  const btnG = { background: "transparent", color: C.muted, border: `0.5px solid ${C.bdr}`, padding: "7px 14px", borderRadius: 8, fontSize: 12.5, cursor: "pointer" };

  const runGap = async () => {
    if (!url.trim()) return;
    setAnalyzing(session.id);
    setScanStep(0);
    upd({ topics: null, gapAnalysisRaw: "", done: [], stage: 1, label: url });
    let step = 0;
    scanTimer.current = setInterval(() => { step++; setScanStep(step); }, 2200);
    try {
      const competitorList = comps.filter(Boolean);
      const compStr = competitorList.length ? competitorList.join(", ") : "top competitors in the same niche";
      const prompt = `You are an expert SEO content strategist. Perform a REAL-TIME content gap analysis.\n\nMY WEBSITE: ${url}\nINDUSTRY / NICHE: ${ind || "(infer from the website)"}\nCOMPETITORS: ${compStr}\n\nTASK:\n1. Use web search to crawl ${url} and identify what blog posts, articles, and content pages currently exist there.\n2. Search for content that competitors (${compStr}) are ranking for that ${url} does NOT currently cover.\n3. Search Google for high-volume, relevant keywords in this niche that have little or no coverage on ${url}.\n4. Identify 12-16 specific content gap topics ‚Äî real opportunities based on what you actually find.\n\nReturn ONLY a valid JSON array (no markdown, no extra text) in this exact format:\n[\n  {\n    "title": "Exact blog post title you should write",\n    "keyword": "primary target keyword phrase",\n    "comp": "which competitor covers this",\n    "pri": "HIGH",\n    "cat": "category name"\n  }\n]\n\nPriority: HIGH = strong volume + gap; MEDIUM = moderate; STRATEGIC = high conversion, lower volume.\nBase everything on what you actually find by searching.`;
      const raw = await callClaude(prompt, "You are an SEO analyst. Always return valid JSON only ‚Äî no preamble, no markdown fences, no explanation.", true);
      clearInterval(scanTimer.current);
      setScanStep(6);
      const parsed = parseTopics(raw);
      upd({ topics: parsed.length ? parsed : [], gapAnalysisRaw: raw, done: [1], stage: 1 });
    } catch (err) {
      clearInterval(scanTimer.current);
      upd({ topics: [], gapAnalysisRaw: `Error: ${err.message}`, done: [], stage: 1 });
    }
    setAnalyzing(null);
    setScanStep(0);
  };

  const startBrief = async (t) => {
    // Stage 2 marked done only AFTER brief is generated
    upd({ topic: t, brief: "", draft: "", pol: "", expert: "", done: [...new Set([...done, 1])], stage: 2 });
    setLoading(true);
    try {
      const r = await callClaude(
        `Create a detailed SEO content brief for the following real content gap:\n\nTITLE: "${t.title}"\nKEYWORD: ${t.keyword}\nCOMPETITOR COVERING THIS: ${t.comp}\nINDUSTRY: ${ind || "inferred from " + url}\nWEBSITE: ${url}\n\nSearch the web to understand:\n- What the competitor's version of this content covers\n- What angle is missing or underserved\n- What questions real users are asking about this topic\n\nThen create a brief including:\n1. TARGET AUDIENCE\n2. SEARCH INTENT\n3. UNIQUE ANGLE (different from competitor)\n4. 5 KEY QUESTIONS TO ANSWER\n5. RECOMMENDED H2/H3 STRUCTURE\n6. PROOF POINTS & DATA TO INCLUDE\n7. CALL TO ACTION\n8. LSI & SEMANTIC KEYWORDS`,
        "You are an expert SEO content strategist. Be specific and actionable.", true
      );
      upd({ brief: r, done: [...new Set([...done, 1, 2])] });
    } catch { upd({ brief: "Error generating brief. Please try again." }); }
    setLoading(false);
  };

  const genDraft = async () => {
    // Stage 3 marked done only AFTER draft is generated
    upd({ draft: "", done: [...new Set([...done, 2])], stage: 3 });
    setLoading(true);
    try {
      const r = await callClaude(
        `Write a full blog post for ${url}:\n\nTITLE: ${topic.title}\nKEYWORD: ${topic.keyword}\nINDUSTRY: ${ind || "inferred"}\n\nBRIEF:\n${brief}\n\nInstructions:\n- 950-1100 words\n- Strong hook (NOT "In today's digital age")\n- Vary sentence lengths throughout\n- Use concrete examples and data\n- Specific subheadings that match search intent\n- End with a clear, specific CTA relevant to ${url}\n- Write like a confident subject-matter expert, not an AI`,
        "You are a senior B2B content writer. Write like a confident industry insider. Avoid AI clich√©s."
      );
      upd({ draft: r, done: [...new Set([...done, 2, 3])] });
    } catch { upd({ draft: "Error generating draft. Please try again." }); }
    setLoading(false);
  };

  const humanise = async () => {
    upd({ pol: "" });
    setLoading(true);
    const ep = expert ? `EXPERT INPUT ‚Äî weave this in naturally:\n${expert}\n\n` : "";
    try {
      const r = await callClaude(
        `${ep}Rewrite this draft so it sounds like a real expert wrote it ‚Äî not AI.\n\nSpecifically:\n- Replace generic opener with something direct and confident\n- Break up any long uniform sentences\n- Add a specific, grounded example or observation\n- Remove: "leverage", "delve", "it's worth noting", em-dashes decoratively, "in conclusion"\n- Keep the structure but make it feel lived-in\n\nDRAFT:\n${draft}`,
        "You are a world-class editor who removes AI patterns from B2B content."
      );
      upd({ pol: r, done: [...new Set([...done, 4, 5])] });
    } catch { upd({ pol: "Error. Please try again." }); }
    setLoading(false);
  };

  const exportContent = (type) => {
    const content = pol || draft;
    if (type === "copy") { navigator.clipboard.writeText(content); showToast("Copied!"); }
    else if (type === "txt") { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([content], { type: "text/plain" })); a.download = `${topic?.title?.slice(0, 40) || "blog"}.txt`; a.click(); showToast("Downloaded!"); }
    else if (type === "doc") { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([content], { type: "application/msword" })); a.download = `${topic?.title?.slice(0, 40) || "blog"}.doc`; a.click(); showToast("Downloaded!"); }
    else showToast(`${type} ‚Äî coming soon!`);
  };

  const cats = topics ? [...new Set(topics.map(t => t.cat))] : [];

  return (
    <div style={{ height: "100%", overflowY: "auto", padding: "32px 28px 80px" }}>
      {stage > 0 && <PipelineBar stage={stage} done={done} setStage={n => { const ok = done.includes(n) || done.includes(n - 1) || n === 1; if (ok) go(n); }} />}

      {stage === 0 && (
        <div style={{ animation: "fadeUp .4s ease" }}>
          <div style={{ fontSize: 10, fontFamily: "JetBrains Mono, monospace", color: C.accent, letterSpacing: 1.5, textTransform: "uppercase", marginBottom: 10 }}>Real-time SEO content gap analysis</div>
          <h1 style={{ fontSize: 30, fontWeight: 600, letterSpacing: "-1.5px", lineHeight: 1.1, marginBottom: 12 }}>Close your content gaps.<br /><span style={{ color: C.accent }}>From your actual URLs.</span></h1>
          <p style={{ fontSize: 13.5, color: C.muted, lineHeight: 1.7, maxWidth: 500, marginBottom: 28 }}>Enter your website and competitors. Claude will crawl the live sites, find what topics your competitors rank for that you're missing, and build you a prioritised gap list.</p>
          <div style={{ background: C.card, border: `0.5px solid ${C.bdr}`, borderRadius: 10, padding: 20, marginBottom: 18 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 16 }}>
              <div>
                <label style={{ display: "block", fontSize: 11, color: C.muted, marginBottom: 5 }}>Your website URL <span style={{ color: C.accent }}>*</span></label>
                <input value={url} onChange={e => upd({ url: e.target.value, label: e.target.value || "New session" })} placeholder="yourdomain.com" style={inp} onFocus={e => e.target.style.borderColor = C.accent} onBlur={e => e.target.style.borderColor = C.bdr} />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 11, color: C.muted, marginBottom: 5 }}>Industry / niche</label>
                <input value={ind} onChange={e => upd({ ind: e.target.value })} placeholder="e.g. eSign SaaS India" style={inp} onFocus={e => e.target.style.borderColor = C.accent} onBlur={e => e.target.style.borderColor = C.bdr} />
              </div>
            </div>
            <div>
              <label style={{ display: "block", fontSize: 11, color: C.muted, marginBottom: 7 }}>Competitor URLs</label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7 }}>
                {comps.map((c, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ fontSize: 10, color: C.muted, fontFamily: "JetBrains Mono, monospace", width: 14, textAlign: "right", flexShrink: 0 }}>{i + 1}</span>
                    <input value={c} onChange={e => { const n = [...comps]; n[i] = e.target.value; upd({ comps: n }); }} placeholder={`competitor${i + 1}.com`} style={inp} onFocus={e => e.target.style.borderColor = C.accent} onBlur={e => e.target.style.borderColor = C.bdr} />
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <button onClick={runGap} disabled={!url.trim()} style={{ ...btnP, padding: "10px 24px", fontSize: 13.5, borderRadius: 9, opacity: url.trim() ? 1 : 0.45, cursor: url.trim() ? "pointer" : "not-allowed" }}>Run live gap analysis ‚Üí</button>
            <span style={{ fontSize: 11, color: C.muted }}>Crawls live sites ¬∑ ~30‚Äì60s</span>
          </div>
        </div>
      )}

      {stage === 1 && (
        <div style={{ animation: "fadeUp .35s ease" }}>
          <div style={{ fontSize: 10, fontFamily: "JetBrains Mono, monospace", color: C.muted, letterSpacing: 1, textTransform: "uppercase", marginBottom: 7 }}>01 ‚Äî Gap analysis</div>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 16, flexWrap: "wrap", gap: 10 }}>
            <div>
              <h2 style={{ fontSize: 24, fontWeight: 500, letterSpacing: "-1px", marginBottom: 4 }}>Content gaps for <span style={{ color: C.accent }}>{url}</span></h2>
              <p style={{ fontSize: 13, color: C.muted }}>Topics your competitors cover that you're missing ‚Äî found via live web search.</p>
            </div>
            <button onClick={() => upd({ stage: 0, topics: null, done: [] })} style={{ ...btnG, fontSize: 11 }}>‚Ü∫ Re-run</button>
          </div>
          {!topics && <ScanningCard url={url} compCount={comps.filter(Boolean).length || 2} step={scanStep} />}
          {topics && topics.length === 0 && (
            <div style={{ background: C.card, border: `0.5px solid ${C.bdr}`, borderRadius: 10, padding: 24 }}>
              <div style={{ fontSize: 13, color: C.muted, marginBottom: 12 }}>Could not parse topics. Raw output:</div>
              <pre style={{ fontSize: 11, color: C.text, whiteSpace: "pre-wrap", maxHeight: 300, overflowY: "auto", fontFamily: "JetBrains Mono, monospace", lineHeight: 1.6 }}>{session.gapAnalysisRaw}</pre>
            </div>
          )}
          {topics && topics.length > 0 && (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 8, marginBottom: 18 }}>
                {[{ n: topics.length, l: "Gap topics found" }, { n: comps.filter(Boolean).length || "?", l: "Competitors scanned" }, { n: topics.filter(t => t.pri === "HIGH").length, l: "High priority" }, { n: topics.filter(t => t.pri === "STRATEGIC").length, l: "Strategic" }].map(s => (
                  <div key={s.l} style={{ background: C.card, border: `0.5px solid ${C.bdr}`, borderRadius: 8, padding: "11px 13px" }}>
                    <div style={{ fontSize: 26, fontWeight: 500, color: C.text, lineHeight: 1, marginBottom: 3 }}>{s.n}</div>
                    <div style={{ fontSize: 11, color: C.muted }}>{s.l}</div>
                  </div>
                ))}
              </div>
              <InfoBox>Click <strong style={{ color: C.accent }}>Create brief</strong> on any topic to start the full pipeline.</InfoBox>
              {cats.map(cat => (
                <div key={cat} style={{ marginBottom: 18 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 7 }}>
                    <div style={{ width: 6, height: 6, borderRadius: "50%", background: CAT_COLORS[cat] || C.accent }} />
                    <span style={{ fontSize: 11, fontWeight: 500, color: CAT_COLORS[cat] || C.accent }}>{cat}</span>
                  </div>
                  {topics.filter(t => t.cat === cat).map(t => (
                    <div key={t.id} style={{ background: C.card, border: `0.5px solid ${C.bdr}`, borderRadius: 8, padding: "11px 13px", display: "flex", alignItems: "flex-start", gap: 9, marginBottom: 5, transition: "background .15s" }} onMouseEnter={e => e.currentTarget.style.background = "#1E1E1E"} onMouseLeave={e => e.currentTarget.style.background = C.card}>
                      <span style={{ padding: "2px 6px", borderRadius: 4, fontSize: 9, fontFamily: "JetBrains Mono, monospace", fontWeight: 500, flexShrink: 0, marginTop: 2, background: t.pri === "HIGH" ? "rgba(217,119,87,0.12)" : t.pri === "STRATEGIC" ? "rgba(76,175,130,0.12)" : "rgba(240,160,80,0.12)", color: t.pri === "HIGH" ? C.accent : t.pri === "STRATEGIC" ? C.green : C.orange, border: `0.5px solid ${t.pri === "HIGH" ? "rgba(217,119,87,0.3)" : t.pri === "STRATEGIC" ? C.greenB : "rgba(240,160,80,0.3)"}` }}>{t.pri}</span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 500, color: C.text, marginBottom: 3, lineHeight: 1.4 }}>{t.title}</div>
                        <div style={{ fontSize: 10, color: C.muted, fontFamily: "JetBrains Mono, monospace", marginBottom: 2 }}>{t.keyword}</div>
                        {t.comp && t.comp !== "None" && <div style={{ fontSize: 10, color: C.muted }}>Covered by: <span style={{ color: "#AAA" }}>{t.comp}</span></div>}
                      </div>
                      <button onClick={() => startBrief(t)} disabled={loading} style={{ ...btnP, padding: "5px 12px", fontSize: 10.5, borderRadius: 6, flexShrink: 0 }}>Create brief</button>
                    </div>
                  ))}
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {stage === 2 && topic && (
        <div style={{ animation: "fadeUp .35s ease" }}>
          <div style={{ fontSize: 10, fontFamily: "JetBrains Mono, monospace", color: C.muted, letterSpacing: 1, textTransform: "uppercase", marginBottom: 7 }}>02 ‚Äî Content brief</div>
          <h2 style={{ fontSize: 24, fontWeight: 500, letterSpacing: "-1px", marginBottom: 14 }}>Strategic <span style={{ color: C.accent }}>brief</span></h2>
          <TopicBanner topic={topic} />
          <InfoBox><strong>Review and edit</strong> before generating the draft.</InfoBox>
          <EditablePanel content={brief} onSave={b => upd({ brief: b })} label="Content brief" status={brief && !loading ? "‚úì Ready" : ""} loading={loading} loadingMsg="Researching competitor content & crafting brief‚Ä¶" />
          <div style={{ marginTop: 16, display: "flex", justifyContent: "space-between" }}>
            <button onClick={() => go(1)} style={btnG}>‚Üê Back</button>
            {brief && !loading && <button onClick={genDraft} style={btnP}>Generate first draft ‚Üí</button>}
          </div>
        </div>
      )}

      {stage === 3 && topic && (
        <div style={{ animation: "fadeUp .35s ease" }}>
          <div style={{ fontSize: 10, fontFamily: "JetBrains Mono, monospace", color: C.muted, letterSpacing: 1, textTransform: "uppercase", marginBottom: 7 }}>03 ‚Äî First draft</div>
          <h2 style={{ fontSize: 24, fontWeight: 500, letterSpacing: "-1px", marginBottom: 14 }}>First <span style={{ color: C.accent }}>draft</span></h2>
          <TopicBanner topic={topic} />
          <InfoBox><strong>Read and edit</strong> anything before humanising.</InfoBox>
          <EditablePanel content={draft} onSave={d => upd({ draft: d })} label="First draft" status={draft && !loading ? "~950‚Äì1100 words" : ""} loading={loading} loadingMsg="Writing your first draft‚Ä¶" />
          <div style={{ marginTop: 16, display: "flex", justifyContent: "space-between" }}>
            <button onClick={() => go(2)} style={btnG}>‚Üê Back</button>
            {draft && !loading && <button onClick={() => go(4)} style={btnP}>Make it yours ‚Üí</button>}
          </div>
        </div>
      )}

      {stage === 4 && topic && (
        <div style={{ animation: "fadeUp .35s ease" }}>
          <div style={{ fontSize: 10, fontFamily: "JetBrains Mono, monospace", color: C.muted, letterSpacing: 1, textTransform: "uppercase", marginBottom: 7 }}>04 ‚Äî Make it yours</div>
          <h2 style={{ fontSize: 24, fontWeight: 500, letterSpacing: "-1px", marginBottom: 14 }}>Make it <span style={{ color: C.accent }}>yours</span></h2>
          <InfoBox><strong>Your secret weapon.</strong> Add a client story, real stat, or strong opinion.</InfoBox>
          <div style={{ marginBottom: 12 }}>
            <label style={{ display: "block", fontSize: 11, color: C.muted, marginBottom: 5 }}>Expert input <span style={{ color: C.bdr }}>‚Äî optional but powerful</span></label>
            <textarea value={expert} onChange={e => upd({ expert: e.target.value })} rows={4} placeholder="E.g. We had a client who cut contract TAT from 3 days to 4 hours‚Ä¶" style={{ width: "100%", padding: "11px", background: C.surf, border: `0.5px solid ${C.bdr}`, borderRadius: 8, color: C.text, fontSize: 12.5, lineHeight: 1.75, outline: "none", resize: "vertical" }} onFocus={e => e.target.style.borderColor = C.accent} onBlur={e => e.target.style.borderColor = C.bdr} />
          </div>
          <button onClick={humanise} disabled={loading} style={{ ...btnP, marginBottom: 16 }}>{pol ? "Re-humanise ‚Ü∫" : "Humanise draft ‚Üí"}</button>
          {(loading || pol) && <EditablePanel content={pol} onSave={p => upd({ pol: p })} label="Humanised version" status={pol && !loading ? "‚úì Publish ready" : ""} loading={loading} loadingMsg="Removing AI patterns‚Ä¶" />}
          <div style={{ marginTop: 16, display: "flex", justifyContent: "space-between" }}>
            <button onClick={() => go(3)} style={btnG}>‚Üê Back</button>
            {pol && !loading && <button onClick={() => upd({ done: [...new Set([...done, 5])], stage: 5 })} style={btnP}>Export & publish ‚Üí</button>}
          </div>
        </div>
      )}

      {stage === 5 && (
        <div style={{ animation: "fadeUp .35s ease" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
            <div>
              <div style={{ fontSize: 10, fontFamily: "JetBrains Mono, monospace", color: C.muted, letterSpacing: 1, textTransform: "uppercase", marginBottom: 7 }}>05 ‚Äî Export</div>
              <h2 style={{ fontSize: 24, fontWeight: 500, letterSpacing: "-1px" }}>Export & <span style={{ color: C.green }}>publish</span></h2>
            </div>
            <button onClick={() => go(4)} style={btnG}>‚Üê Back</button>
          </div>
          <div style={{ background: C.card, border: `0.5px solid ${C.bdr}`, borderRadius: 10, overflow: "hidden", marginBottom: 18 }}>
            <div style={{ padding: "9px 13px", borderBottom: `0.5px solid ${C.bdr}`, display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontSize: 10, fontFamily: "JetBrains Mono, monospace", color: C.muted, textTransform: "uppercase" }}>Final preview</span>
              <span style={{ fontSize: 10, fontFamily: "JetBrains Mono, monospace", color: C.green }}>‚úì Publish ready</span>
            </div>
            <div style={{ padding: "14px", fontSize: 13, lineHeight: 1.85, color: C.text, whiteSpace: "pre-wrap", maxHeight: 280, overflowY: "auto" }}>{pol || draft}</div>
          </div>
          <div style={{ fontSize: 10, fontFamily: "JetBrains Mono, monospace", color: C.muted, textTransform: "uppercase", letterSpacing: .8, marginBottom: 9 }}>Export options</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 7 }}>
            {[{ k: "copy", icon: "‚åò", n: "Copy", d: "Paste anywhere" }, { k: "txt", icon: "‚Üì", n: "Download .txt", d: "Plain text file" }, { k: "doc", icon: "‚Üì", n: "Download .doc", d: "Open in Word" }, { k: "wp", icon: "‚Üó", n: "WordPress", d: "Publish as draft" }, { k: "wf", icon: "‚Üó", n: "Webflow", d: "Publish to CMS" }, { k: "new", icon: "+", n: "New topic", d: "Back to gap list" }].map(o => (
              <div key={o.k} onClick={() => o.k === "new" ? upd({ topic: null, brief: "", draft: "", pol: "", stage: 1 }) : exportContent(o.k)} style={{ background: C.card, border: `0.5px solid ${C.bdr}`, borderRadius: 8, padding: "13px 11px", textAlign: "center", cursor: "pointer", transition: "all .15s" }} onMouseEnter={e => { e.currentTarget.style.borderColor = C.green; e.currentTarget.style.background = "#1E1E1E"; }} onMouseLeave={e => { e.currentTarget.style.borderColor = C.bdr; e.currentTarget.style.background = C.card; }}>
                <div style={{ fontSize: 16, marginBottom: 5, color: C.muted }}>{o.icon}</div>
                <div style={{ fontSize: 11.5, fontWeight: 500, color: C.text, marginBottom: 2 }}>{o.n}</div>
                <div style={{ fontSize: 10, color: C.muted }}>{o.d}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ‚îÄ‚îÄ‚îÄ Root ‚îÄ‚îÄ‚îÄ */
export default function ContentGapTester({ user }) {
  const {
    sessions, activeId, activeSession, setActiveId,
    addSession, removeSession, duplicateSession, updateSession,
    loading: sessionsLoading, syncStatus,
  } = useSessions(user);

  const [sideCollapsed, setSideCollapsed] = useState(false);
  const [analyzing, setAnalyzing]         = useState(null);
  const [toast, setToast]                 = useState("");

  const showToast = m => { setToast(m); setTimeout(() => setToast(""), 3000); };

  const handleLogout = async () => {
    await supabase.auth.signOut();
  };

  if (sessionsLoading) {
    return (
      <div style={{ minHeight: "100vh", background: C.bg, display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 12 }}>
        <Spinner size={32} />
        <span style={{ fontSize: 12, color: C.muted, fontFamily: "JetBrains Mono, monospace" }}>Loading your sessions‚Ä¶</span>
      </div>
    );
  }

  return (
    <>
      <style>{G}</style>
      <div style={{ display: "flex", height: "100vh", overflow: "hidden" }}>
        <Sidebar
          sessions={sessions} activeId={activeId} analyzing={analyzing} user={user}
          onSelect={setActiveId} onAdd={addSession} onRemove={removeSession}
          onDuplicate={duplicateSession} onLogout={handleLogout}
          collapsed={sideCollapsed} onToggle={() => setSideCollapsed(p => !p)}
        />

        <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", minWidth: 0 }}>
          {/* Top bar */}
          <div style={{ height: 54, padding: "0 20px", display: "flex", alignItems: "center", gap: 12, borderBottom: `1px solid ${C.bdr}`, background: "rgba(15,15,15,0.97)", flexShrink: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
              <div style={{ width: 24, height: 24, borderRadius: 6, background: C.accent, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, color: "#fff" }}>C</div>
              <span style={{ fontSize: 14, fontWeight: 500, letterSpacing: "-.3px" }}>Content<span style={{ color: C.accent }}>Gap</span></span>
              <span style={{ fontSize: 9, color: C.muted, fontFamily: "JetBrains Mono, monospace", background: C.surf, border: `0.5px solid ${C.bdr}`, padding: "2px 6px", borderRadius: 4 }}>live</span>
            </div>

            {/* Session tabs */}
            <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 4, overflowX: "auto", padding: "0 4px" }}>
              {sessions.map((s, idx) => (
                <div key={s.id} onClick={() => setActiveId(s.id)}
                  style={{ display: "flex", alignItems: "center", gap: 6, padding: "5px 10px", borderRadius: 7, cursor: "pointer", background: s.id === activeId ? C.accentS : "transparent", border: `0.5px solid ${s.id === activeId ? C.accentB : C.bdr}`, whiteSpace: "nowrap", fontSize: 11, fontWeight: s.id === activeId ? 500 : 400, color: s.id === activeId ? C.text : C.muted, flexShrink: 0, transition: "all .15s" }}>
                  <span style={{ fontSize: 9, fontFamily: "JetBrains Mono, monospace", color: s.id === activeId ? C.accent : C.dim }}>#{idx + 1}</span>
                  <span style={{ maxWidth: 140, overflow: "hidden", textOverflow: "ellipsis" }}>{s.url || "New session"}</span>
                  {analyzing === s.id && <Spinner size={10} color={C.orange} />}
                  {s.done.includes(5) && !analyzing && <span style={{ color: C.green, fontSize: 10 }}>‚úì</span>}
                  {s.topics && s.topics.length > 0 && !s.done.includes(5) && <span style={{ fontSize: 9, color: C.muted, fontFamily: "JetBrains Mono, monospace" }}>{s.topics.length}g</span>}
                </div>
              ))}
              <button onClick={() => addSession("", "")} style={{ padding: "5px 9px", background: "transparent", border: `0.5px dashed ${C.bdr}`, borderRadius: 7, color: C.muted, cursor: "pointer", fontSize: 11, flexShrink: 0 }}>+ New</button>
            </div>

            {/* Sync status */}
            <SyncBadge status={syncStatus} />
          </div>

          <div style={{ flex: 1, overflow: "hidden" }}>
            {activeSession && (
              <ContentGapMain key={activeId} session={activeSession} updateSession={updateSession} setAnalyzing={setAnalyzing} showToast={showToast} />
            )}
          </div>
        </div>

        {toast && (
          <div style={{ position: "fixed", bottom: 22, right: 22, background: C.card, border: `0.5px solid ${C.bdr}`, color: C.text, padding: "9px 16px", borderRadius: 8, fontSize: 12.5, fontWeight: 500, zIndex: 1000, animation: "slideUp .25s ease", display: "flex", alignItems: "center", gap: 7, boxShadow: "0 8px 24px rgba(0,0,0,0.4)" }}>
            <span style={{ color: C.green }}>‚úì</span> {toast}
          </div>
        )}
      </div>
    </>
  );
}

