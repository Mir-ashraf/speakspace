import { useState, useEffect } from "react";
import { createClient } from "@supabase/supabase-js";

// ============================================================
// SUPABASE CLIENT
// ============================================================
const SUPABASE_URL = "https://ncdeszxpzxhgatvukmst.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5jZGVzenhwenhoZ2F0dnVrbXN0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM1NjY0NzUsImV4cCI6MjA4OTE0MjQ3NX0.kDiCEn-PbmuR1di2yQQRtwGhZreuEwGzmoTn30WdyCM";
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ============================================================
// CATEGORIES
// ============================================================
const CATEGORIES = [
  { id: "confession",  label: "Confession",  emoji: "🕯️" },
  { id: "gratitude",   label: "Gratitude",   emoji: "🌿" },
  { id: "heartbreak",  label: "Heartbreak",  emoji: "💔" },
  { id: "advice",      label: "Advice",      emoji: "🧭" },
  { id: "anger",       label: "Anger",       emoji: "🔥" },
  { id: "hope",        label: "Hope",        emoji: "✨" },
  { id: "apology",     label: "Apology",     emoji: "🤍" },
  { id: "unsent",      label: "Unsent",      emoji: "📭" },
];

// ============================================================
// USER ID — persisted in localStorage, no login needed
// ============================================================
function getUserId() {
  let id = localStorage.getItem("als:uid");
  if (!id) {
    id = "u_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem("als:uid", id);
  }
  return id;
}

// ============================================================
// COUNTER
// ============================================================
const SEED = 100;
function getCount() {
  return SEED + parseInt(localStorage.getItem("als:count") || "0");
}
function incrementCount() {
  const n = parseInt(localStorage.getItem("als:count") || "0");
  localStorage.setItem("als:count", n + 1);
}

// ============================================================
// SUPABASE HELPERS
// ============================================================
function wordCount(t) {
  return t.trim() === "" ? 0 : t.trim().split(/\s+/).length;
}

// Submit a letter and get one back
async function submitAndReceive(userId, subject, text, category, wantCategory) {
  // 1. Save the submitted letter
  const { data: newLetter, error: insertError } = await supabase
    .from("letters")
    .insert({ subject, text, category, word_count: wordCount(text) })
    .select()
    .single();

  if (insertError) return { error: insertError.message };

  // 2. Get all letter IDs this user has already received
  const { data: seen } = await supabase
    .from("deliveries")
    .select("letter_id")
    .eq("user_id", userId);

  const seenIds = (seen || []).map(d => d.letter_id);
  // Also exclude the letter they just submitted
  seenIds.push(newLetter.id);

  // 3. Query for eligible letters
  let query = supabase
    .from("letters")
    .select("*")
    .not("id", "in", `(${seenIds.join(",")})`)

  // Try preferred category first
  if (wantCategory && wantCategory !== "any") {
    query = query.eq("category", wantCategory);
  }

  const { data: pool } = await query;

  let eligible = pool || [];

  // Fallback: if preferred category returned nothing, get any unseen letter
  if (eligible.length === 0 && wantCategory !== "any") {
    const { data: fallback } = await supabase
      .from("letters")
      .select("*")
      .not("id", "in", `(${seenIds.join(",")})`);
    eligible = fallback || [];
  }

  // If still nothing (user has seen everything), allow repeats
  if (eligible.length === 0) {
    const { data: any } = await supabase
      .from("letters")
      .select("*")
      .neq("id", newLetter.id);
    eligible = any || [];
  }

  if (eligible.length === 0) {
    return { submitted: newLetter, received: null };
  }

  // 4. Pick a random letter from eligible pool
  const received = eligible[Math.floor(Math.random() * eligible.length)];

  // 5. Record the delivery so they don't get it again
  await supabase
    .from("deliveries")
    .insert({ user_id: userId, letter_id: received.id });

  incrementCount();
  return { submitted: newLetter, received };
}

async function submitReport(userId, letterId, reason, comment) {
  const { error } = await supabase
    .from("reports")
    .upsert({ user_id: userId, letter_id: letterId, reason, comment });
  if (error) return { error: error.message };
  return { success: true };
}

// ============================================================
// STYLES
// ============================================================
const STYLE = `
  @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,600;1,400&family=Crimson+Pro:ital,wght@0,300;0,400;1,300&display=swap');
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  :root {
    --bg:#0c0a08; --surface:#141109; --border:#2a2318;
    --accent:#c8a96e; --accent2:#8b6f47;
    --text:#e8dcc8; --muted:#7a6e5f; --danger:#b05050; --success:#5a8a6a;
    --fd:'Playfair Display',Georgia,serif; --fb:'Crimson Pro',Georgia,serif;
  }
  body { background:var(--bg); color:var(--text); font-family:var(--fb); font-size:18px; line-height:1.7; min-height:100vh; }
  .app { max-width:740px; margin:0 auto; padding:36px 24px 80px; }

  .nav { display:flex; justify-content:space-between; align-items:center; padding-bottom:26px; border-bottom:1px solid var(--border); margin-bottom:50px; }
  .brand { font-family:var(--fd); font-size:1rem; letter-spacing:.18em; color:var(--accent); text-transform:uppercase; cursor:pointer; }
  .nav-links { display:flex; gap:4px; }
  .nav-btn { background:none; border:none; color:var(--muted); font-family:var(--fb); font-size:.82rem; letter-spacing:.12em; cursor:pointer; text-transform:uppercase; padding:6px 12px; border-radius:2px; transition:all .18s; }
  .nav-btn:hover { color:var(--accent); background:rgba(200,169,110,.06); }

  .hero { text-align:center; padding:16px 0 52px; }
  .hero-tag { font-size:.78rem; letter-spacing:.28em; color:var(--accent2); text-transform:uppercase; margin-bottom:16px; }
  .hero h1 { font-family:var(--fd); font-size:clamp(2rem,5vw,2.9rem); font-weight:400; line-height:1.2; margin-bottom:16px; }
  .hero h1 em { color:var(--accent); font-style:italic; }
  .hero p { color:var(--muted); max-width:450px; margin:0 auto 28px; font-size:.98rem; }

  .divider { display:flex; align-items:center; gap:14px; margin:32px 0; }
  .divider::before,.divider::after { content:''; flex:1; height:1px; background:var(--border); }
  .divider span { color:var(--accent); font-size:.72rem; letter-spacing:.3em; text-transform:uppercase; }

  .card { background:var(--surface); border:1px solid var(--border); position:relative; }
  .card::before { content:''; position:absolute; top:-1px; left:34px; width:50px; height:2px; background:var(--accent); }

  .c-field { display:flex; align-items:center; border-bottom:1px solid var(--border); padding:0 22px; }
  .c-label { font-size:.72rem; letter-spacing:.22em; text-transform:uppercase; color:var(--accent2); width:70px; flex-shrink:0; padding:13px 0; }
  .c-input  { flex:1; background:transparent; border:none; outline:none; color:var(--text); font-family:var(--fb); font-size:1rem; padding:13px 0; }
  .c-input::placeholder { color:var(--muted); }
  .c-body   { padding:18px 22px 0; border-top:1px solid var(--border); }
  .c-textarea { width:100%; background:transparent; border:none; outline:none; color:var(--text); font-family:var(--fb); font-size:1rem; line-height:1.85; resize:vertical; min-height:190px; padding:4px 0 18px; }
  .c-textarea::placeholder { color:var(--muted); }
  .c-footer { display:flex; align-items:center; justify-content:space-between; padding:14px 22px; border-top:1px solid var(--border); }
  .wc { font-size:.82rem; color:var(--muted); }
  .wc.over { color:var(--danger); }

  .tag-row { display:flex; gap:7px; flex-wrap:wrap; padding:12px 22px; border-bottom:1px solid var(--border); align-items:center; }
  .tag-lab  { font-size:.72rem; letter-spacing:.22em; text-transform:uppercase; color:var(--accent2); width:70px; flex-shrink:0; }
  .tag { display:inline-flex; align-items:center; gap:5px; padding:4px 11px; border:1px solid var(--border); border-radius:20px; font-size:.78rem; cursor:pointer; background:transparent; color:var(--muted); font-family:var(--fb); transition:all .15s; white-space:nowrap; }
  .tag:hover { border-color:var(--accent2); color:var(--text); }
  .tag.sel { border-color:var(--accent); color:var(--accent); background:rgba(200,169,110,.08); }

  .filter-panel { background:var(--surface); border:1px solid var(--border); border-top:none; padding:16px 22px 20px; }
  .filter-title { font-size:.72rem; letter-spacing:.22em; text-transform:uppercase; color:var(--accent2); margin-bottom:10px; }
  .filter-tags  { display:flex; gap:7px; flex-wrap:wrap; }
  .filter-hint  { font-size:.76rem; color:var(--muted); margin-top:9px; }

  .ltr-head { padding:26px 30px 18px; border-bottom:1px solid var(--border); }
  .ltr-subject { font-family:var(--fd); font-size:1.35rem; font-weight:400; margin-bottom:9px; }
  .ltr-meta { display:flex; align-items:center; gap:10px; font-size:.8rem; color:var(--muted); flex-wrap:wrap; }
  .ltr-cat  { display:inline-flex; align-items:center; gap:4px; padding:2px 9px; border:1px solid var(--border); border-radius:12px; font-size:.74rem; color:var(--accent2); }
  .ltr-body { padding:30px; font-family:var(--fd); font-size:1rem; line-height:1.95; white-space:pre-wrap; }
  .ltr-actions { display:flex; align-items:center; gap:10px; padding:14px 30px; border-top:1px solid var(--border); flex-wrap:wrap; }

  .btn { display:inline-flex; align-items:center; gap:7px; padding:10px 20px; border:none; font-family:var(--fb); font-size:.93rem; cursor:pointer; border-radius:1px; transition:all .18s; letter-spacing:.02em; }
  .btn-p { background:var(--accent); color:#130f08; font-weight:600; }
  .btn-p:hover:not(:disabled) { background:#d4b87a; }
  .btn-p:disabled { background:var(--border); color:var(--muted); cursor:not-allowed; }
  .btn-g { background:transparent; border:1px solid var(--border); color:var(--muted); }
  .btn-g:hover:not(:disabled) { border-color:var(--accent2); color:var(--text); }
  .btn-g:disabled { opacity:.38; cursor:not-allowed; }
  .btn-d { background:transparent; border:1px solid var(--border); color:var(--danger); }
  .btn-d:hover:not(:disabled) { background:rgba(176,80,80,.08); border-color:var(--danger); }
  .btn-d:disabled { opacity:.38; cursor:not-allowed; }
  .btn-full { width:100%; justify-content:center; }

  .alert { padding:11px 15px; border-left:2px solid; margin-bottom:16px; font-size:.92rem; }
  .a-err { border-color:var(--danger);  background:rgba(176,80,80,.07);  color:#cc7070; }
  .a-ok  { border-color:var(--success); background:rgba(90,138,106,.07); color:#7fc490; }
  .a-inf { border-color:var(--accent2); background:rgba(139,111,71,.07); color:var(--accent); }

  .overlay { position:fixed; inset:0; background:rgba(0,0,0,.78); display:flex; align-items:center; justify-content:center; z-index:100; padding:20px; }
  .modal { background:var(--surface); border:1px solid var(--border); padding:30px; max-width:410px; width:100%; }
  .modal h3 { font-family:var(--fd); font-size:1.2rem; font-weight:400; margin-bottom:16px; }
  .rg { display:flex; flex-direction:column; gap:9px; margin-bottom:16px; }
  .ro { display:flex; align-items:center; gap:8px; cursor:pointer; font-size:.92rem; }
  .ro input { accent-color:var(--accent); }
  .mfooter { display:flex; gap:10px; justify-content:flex-end; margin-top:16px; }

  .sec-title { font-family:var(--fd); font-size:1.5rem; font-weight:400; margin-bottom:5px; }
  .sec-sub   { color:var(--muted); margin-bottom:26px; font-size:.94rem; }
  .mt16 { margin-top:16px; } .mt24 { margin-top:24px; }
  .note { font-size:.78rem; color:var(--muted); margin-top:8px; font-style:italic; }
  .spinner { display:inline-block; width:14px; height:14px; border:2px solid rgba(200,169,110,.22); border-top-color:var(--accent); border-radius:50%; animation:spin .65s linear infinite; }
  @keyframes spin { to { transform:rotate(360deg); } }

  @media(max-width:520px){
    .ltr-head,.ltr-body,.ltr-actions { padding-left:18px; padding-right:18px; }
    .c-field,.tag-row,.c-body,.c-footer,.filter-panel { padding-left:14px; padding-right:14px; }
  }
`;

// ============================================================
// SMALL COMPONENTS
// ============================================================
function Alert({ type, children }) {
  const cls = { err:"a-err", ok:"a-ok", inf:"a-inf" }[type] || "a-inf";
  return <div className={`alert ${cls}`}>{children}</div>;
}

function Tag({ cat, selected, onClick }) {
  return (
    <button className={`tag${selected ? " sel" : ""}`} onClick={onClick} type="button">
      {cat.emoji} {cat.label}
    </button>
  );
}

function Nav({ setPage }) {
  return (
    <nav className="nav">
      <span className="brand" onClick={() => setPage("home")}>✉ Letterbox</span>
      <div className="nav-links">
        <button className="nav-btn" onClick={() => setPage("write")}>Write</button>
      </div>
    </nav>
  );
}

// ============================================================
// HOME
// ============================================================
function Home({ setPage }) {
  const [count, setCount] = useState(getCount());

  return (
    <div>
      <div className="hero">
        <p className="hero-tag">Anonymous · Honest · Human</p>
        <h1>Words you've never<br /><em>dared to send</em></h1>
        <p>Write an anonymous letter. Choose a category. Receive one back from a real stranger.</p>

        {/* COUNTER */}
        <div style={{
          display:"inline-flex", alignItems:"center",
          border:"1px solid var(--border)", padding:"16px 40px",
          marginBottom:28, background:"var(--surface)", position:"relative"
        }}>
          <div style={{position:"absolute",top:-1,left:24,width:40,height:2,background:"var(--accent)"}} />
          <div style={{textAlign:"center"}}>
            <div style={{fontFamily:"var(--fd)",fontSize:"2rem",color:"var(--accent)",lineHeight:1}}>
              {count.toLocaleString()}
            </div>
            <div style={{fontSize:".7rem",letterSpacing:".22em",textTransform:"uppercase",color:"var(--muted)",marginTop:5}}>
              letters exchanged
            </div>
          </div>
        </div>
        <br />
        <button className="btn btn-p" onClick={() => setPage("write")}>Write a Letter →</button>
      </div>

      <div className="divider"><span>How it works</span></div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:24,textAlign:"center"}}>
        {[
          {n:"01",t:"Write",d:"Compose up to 200 words. Give it a subject and a category tag."},
          {n:"02",t:"Filter",d:"Choose what kind of letter you want to receive in return."},
          {n:"03",t:"Receive",d:"Get a real letter from a real stranger who felt the same way."},
        ].map(({n,t,d}) => (
          <div key={n}>
            <div style={{fontFamily:"var(--fd)",fontSize:"1.7rem",color:"var(--accent)",opacity:.3,marginBottom:6}}>{n}</div>
            <div style={{fontFamily:"var(--fd)",fontSize:"1rem",marginBottom:7}}>{t}</div>
            <div style={{fontSize:".86rem",color:"var(--muted)",lineHeight:1.55}}>{d}</div>
          </div>
        ))}
      </div>

      <div className="divider"><span>Categories</span></div>
      <div style={{display:"flex",flexWrap:"wrap",gap:9,justifyContent:"center"}}>
        {CATEGORIES.map(c => <span key={c.id} className="tag" style={{cursor:"default"}}>{c.emoji} {c.label}</span>)}
      </div>
    </div>
  );
}

// ============================================================
// WRITE
// ============================================================
function Write({ setPage, setReceivedLetter }) {
  const [subject, setSubject]       = useState("");
  const [text, setText]             = useState("");
  const [sendCat, setSendCat]       = useState(null);
  const [receiveCat, setReceiveCat] = useState("any");
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState("");
  const userId = getUserId();

  function wc(t) { return t.trim() === "" ? 0 : t.trim().split(/\s+/).length; }
  const words = wc(text);

  async function handleSubmit() {
    if (!subject.trim()) return setError("Please add a subject line.");
    if (!sendCat)        return setError("Please tag your letter with a category.");
    if (!text.trim())    return setError("Please write something.");
    if (words > 200)     return setError("Please keep your letter under 200 words.");
    setError("");
    setLoading(true);
    const result = await submitAndReceive(userId, subject, text, sendCat, receiveCat);
    setLoading(false);
    if (result.error) return setError("Something went wrong: " + result.error);
    setReceivedLetter(result.received);
    setPage("read");
  }

  return (
    <div>
      <h2 className="sec-title">Compose</h2>
      <p className="sec-sub">Say what you've held too long. No names. No trace.</p>
      {error && <Alert type="err">{error}</Alert>}

      <div className="card">
        <div className="c-field">
          <span className="c-label">From</span>
          <span className="c-input" style={{color:"var(--muted)",fontStyle:"italic"}}>Anonymous</span>
        </div>

        <div className="tag-row">
          <span className="tag-lab">Tag</span>
          {CATEGORIES.map(c => (
            <Tag key={c.id} cat={c} selected={sendCat===c.id} onClick={() => setSendCat(sendCat===c.id ? null : c.id)} />
          ))}
        </div>

        <div className="c-field">
          <span className="c-label">Subject</span>
          <input className="c-input" placeholder="A line that captures it…"
            value={subject} onChange={e => setSubject(e.target.value)} maxLength={120} />
        </div>

        <div className="c-body">
          <textarea className="c-textarea"
            placeholder={"Dear stranger,\n\nI've been meaning to say this for a long time…"}
            value={text} onChange={e => setText(e.target.value)} />
        </div>

        <div className="c-footer">
          <span className={`wc${words > 200 ? " over" : ""}`}>{words} / 200 words</span>
        </div>
      </div>

      <div className="filter-panel">
        <div className="filter-title">I want to receive a letter tagged as…</div>
        <div className="filter-tags">
          <button className={`tag${receiveCat==="any" ? " sel" : ""}`} onClick={() => setReceiveCat("any")} type="button">
            🎲 Any
          </button>
          {CATEGORIES.map(c => (
            <Tag key={c.id} cat={c} selected={receiveCat===c.id} onClick={() => setReceiveCat(c.id)} />
          ))}
        </div>
        <p className="filter-hint">If no letters exist in that category yet, we'll pull from the full pool.</p>
      </div>

      <div className="mt16">
        <button className="btn btn-p btn-full" onClick={handleSubmit} disabled={loading || words > 200}>
          {loading ? <><span className="spinner" /> Sending…</> : "Send & Receive a Letter"}
        </button>
        <p className="note">Your letter is saved anonymously and may be received by a future stranger.</p>
      </div>
    </div>
  );
}

// ============================================================
// READ
// ============================================================
function ReportModal({ onClose, onSubmit }) {
  const [reason, setReason] = useState("inappropriate");
  const [comment, setComment] = useState("");
  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h3>Report this Letter</h3>
        <div className="rg">
          {["inappropriate","harassment","hate","spam","other"].map(r => (
            <label key={r} className="ro">
              <input type="radio" name="r" value={r} checked={reason===r} onChange={() => setReason(r)} />
              {r.charAt(0).toUpperCase() + r.slice(1)}
            </label>
          ))}
        </div>
        <textarea className="c-textarea"
          style={{border:"1px solid var(--border)",padding:"10px 12px",minHeight:72,borderRadius:1,fontSize:".88rem",background:"var(--bg)"}}
          value={comment} onChange={e => setComment(e.target.value)}
          placeholder="Additional context (optional)…" />
        <div className="mfooter">
          <button className="btn btn-g" onClick={onClose}>Cancel</button>
          <button className="btn btn-d" onClick={() => onSubmit(reason, comment)}>Submit Report</button>
        </div>
      </div>
    </div>
  );
}

function Read({ letter, setPage }) {
  const [reported, setReported]     = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [msg, setMsg]               = useState("");
  const userId = getUserId();
  const cat = letter ? CATEGORIES.find(c => c.id === letter.category) : null;

  async function handleReport(reason, comment) {
    await submitReport(userId, letter.id, reason, comment);
    setShowReport(false);
    setReported(true);
    setMsg("Report noted. Thank you.");
  }

  if (!letter) return (
    <div>
      <h2 className="sec-title">Letter Sent ✓</h2>
      <Alert type="inf">
        Your letter is in the pool! No letters are available to receive yet in that category —
        check back after more people write in.
      </Alert>
      <button className="btn btn-g mt24" onClick={() => setPage("write")}>Write Another</button>
    </div>
  );

  return (
    <div>
      <h2 className="sec-title">A Letter for You</h2>
      <p className="sec-sub">Written by a real stranger. Chosen from the pool.</p>
      {msg && <Alert type="ok">{msg}</Alert>}

      <div className="card">
        <div className="ltr-head">
          <div className="ltr-subject">{letter.subject}</div>
          <div className="ltr-meta">
            <span>From: Anonymous</span>
            {cat && <span className="ltr-cat">{cat.emoji} {cat.label}</span>}
            <span style={{marginLeft:"auto"}}>
              {new Date(letter.created_at).toLocaleDateString("en-US", {month:"short",day:"numeric"})}
            </span>
          </div>
        </div>
        <div className="ltr-body">{letter.text}</div>
        <div className="ltr-actions">
          <button className="btn btn-d" onClick={() => setShowReport(true)} disabled={reported}>
            {reported ? "✓ Reported" : "⚑ Report"}
          </button>
          <button className="btn btn-g" style={{marginLeft:"auto"}} onClick={() => setPage("write")}>
            Write Another →
          </button>
        </div>
      </div>

      {showReport && <ReportModal onClose={() => setShowReport(false)} onSubmit={handleReport} />}
    </div>
  );
}

// ============================================================
// ROOT
// ============================================================
export default function App() {
  const [page, setPage]                     = useState("home");
  const [receivedLetter, setReceivedLetter] = useState(null);

  return (
    <>
      <style>{STYLE}</style>
      <div className="app">
        <Nav setPage={setPage} />
        {page==="home"  && <Home setPage={setPage} />}
        {page==="write" && <Write setPage={setPage} setReceivedLetter={setReceivedLetter} />}
        {page==="read"  && <Read letter={receivedLetter} setPage={setPage} />}
      </div>
    </>
  );
}
