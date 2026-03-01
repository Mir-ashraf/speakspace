import { useState, useEffect, useCallback } from "react";

// ============================================================
// STORAGE HELPERS
// ============================================================
const KEYS = {
  users: "als:users",
  letters: "als:letters",
  deliveries: "als:deliveries",
  applauds: "als:applauds",
  reports: "als:reports",
};

async function load(key) {
  try {
    const r = await window.storage.get(key, false);
    return r ? JSON.parse(r.value) : null;
  } catch {
    return null;
  }
}

async function save(key, data) {
  try {
    await window.storage.set(key, JSON.stringify(data), false);
  } catch (e) {
    console.error("storage error", e);
  }
}

function uuid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function wordCount(text) {
  return text.trim() === "" ? 0 : text.trim().split(/\s+/).length;
}

// ============================================================
// DB LAYER
// ============================================================
async function getDB() {
  const [users, letters, deliveries, applauds, reports] = await Promise.all([
    load(KEYS.users),
    load(KEYS.letters),
    load(KEYS.deliveries),
    load(KEYS.applauds),
    load(KEYS.reports),
  ]);
  return {
    users: users || [],
    letters: letters || [],
    deliveries: deliveries || [],
    applauds: applauds || [],
    reports: reports || [],
  };
}

async function saveDB(db) {
  await Promise.all([
    save(KEYS.users, db.users),
    save(KEYS.letters, db.letters),
    save(KEYS.deliveries, db.deliveries),
    save(KEYS.applauds, db.applauds),
    save(KEYS.reports, db.reports),
  ]);
}

// Returns { error?, user, letter } 
async function submitLetter(email, text) {
  const db = await getDB();
  const normalEmail = email.trim().toLowerCase();

  let user = db.users.find((u) => u.email === normalEmail);
  if (!user) {
    user = { id: uuid(), email: normalEmail, status: "active", created_at: Date.now() };
    db.users.push(user);
  }

  if (user.status === "banned") {
    return { error: "Access denied. Your account has been suspended." };
  }

  const letter = {
    id: uuid(),
    text: text.trim(),
    word_count: wordCount(text),
    created_by_user_id: user.id,
    status: "active",
    applaud_count: 0,
    created_at: Date.now(),
  };
  db.letters.push(letter);

  // Find eligible letter
  const delivered = new Set(
    db.deliveries.filter((d) => d.user_id === user.id).map((d) => d.letter_id)
  );
  const bannedUsers = new Set(db.users.filter((u) => u.status === "banned").map((u) => u.id));

  const eligible = db.letters.filter(
    (l) =>
      l.status === "active" &&
      l.id !== letter.id &&
      l.created_by_user_id !== user.id &&
      !delivered.has(l.id) &&
      !bannedUsers.has(l.created_by_user_id)
  );

  let delivered_letter = null;
  if (eligible.length > 0) {
    delivered_letter = eligible[Math.floor(Math.random() * eligible.length)];
    db.deliveries.push({
      id: uuid(),
      user_id: user.id,
      letter_id: delivered_letter.id,
      delivered_at: Date.now(),
    });
  }

  await saveDB(db);
  return { user, submitted_letter: letter, delivered_letter };
}

async function applaudLetter(user_id, letter_id) {
  const db = await getDB();
  const exists = db.applauds.find((a) => a.user_id === user_id && a.letter_id === letter_id);
  if (exists) return { error: "Already applauded" };
  db.applauds.push({ id: uuid(), user_id, letter_id, created_at: Date.now() });
  const letter = db.letters.find((l) => l.id === letter_id);
  if (letter) letter.applaud_count++;
  await saveDB(db);
  return { success: true, applaud_count: letter?.applaud_count };
}

async function reportLetter(user_id, letter_id, reason, comment) {
  const db = await getDB();
  const exists = db.reports.find((r) => r.user_id === user_id && r.letter_id === letter_id);
  if (exists) return { error: "Already reported" };
  db.reports.push({ id: uuid(), user_id, letter_id, reason, comment, created_at: Date.now() });
  await saveDB(db);
  return { success: true };
}

async function adminAction(action, payload) {
  const db = await getDB();
  if (action === "ban_user") {
    const u = db.users.find((u) => u.id === payload.user_id);
    if (u) u.status = "banned";
  } else if (action === "unban_user") {
    const u = db.users.find((u) => u.id === payload.user_id);
    if (u) u.status = "active";
  } else if (action === "remove_letter") {
    const l = db.letters.find((l) => l.id === payload.letter_id);
    if (l) l.status = "removed";
  } else if (action === "restore_letter") {
    const l = db.letters.find((l) => l.id === payload.letter_id);
    if (l) l.status = "active";
  }
  await saveDB(db);
  return { success: true, db };
}

// ============================================================
// STYLES
// ============================================================
const STYLE = `
  @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,600;1,400&family=Crimson+Pro:ital,wght@0,300;0,400;1,300&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  :root {
    --bg: #0d0b09;
    --surface: #161310;
    --surface2: #1e1a15;
    --border: #2e2720;
    --accent: #c8a96e;
    --accent2: #8b6f47;
    --text: #e8dcc8;
    --muted: #7a6e5f;
    --danger: #b05050;
    --success: #5a8a6a;
    --font-display: 'Playfair Display', Georgia, serif;
    --font-body: 'Crimson Pro', Georgia, serif;
  }

  body { background: var(--bg); color: var(--text); font-family: var(--font-body); font-size: 18px; line-height: 1.7; min-height: 100vh; }

  .app { max-width: 720px; margin: 0 auto; padding: 40px 24px 80px; }

  /* NAV */
  .nav { display: flex; justify-content: space-between; align-items: center; padding: 20px 0 40px; border-bottom: 1px solid var(--border); margin-bottom: 60px; }
  .nav-title { font-family: var(--font-display); font-size: 1.1rem; letter-spacing: 0.15em; color: var(--accent); text-transform: uppercase; cursor: pointer; }
  .nav-links { display: flex; gap: 20px; }
  .nav-link { background: none; border: none; color: var(--muted); font-family: var(--font-body); font-size: 0.9rem; letter-spacing: 0.1em; cursor: pointer; text-transform: uppercase; transition: color 0.2s; }
  .nav-link:hover { color: var(--accent); }

  /* HERO */
  .hero { text-align: center; margin-bottom: 64px; }
  .hero-eyebrow { font-family: var(--font-body); font-size: 0.85rem; letter-spacing: 0.25em; color: var(--accent2); text-transform: uppercase; margin-bottom: 16px; }
  .hero h1 { font-family: var(--font-display); font-size: clamp(2.2rem, 5vw, 3.2rem); font-weight: 400; line-height: 1.2; color: var(--text); margin-bottom: 20px; }
  .hero h1 em { color: var(--accent); font-style: italic; }
  .hero p { color: var(--muted); font-size: 1.05rem; max-width: 480px; margin: 0 auto 32px; }

  /* DECORATIVE LINE */
  .divider { display: flex; align-items: center; gap: 16px; margin: 40px 0; }
  .divider::before, .divider::after { content: ''; flex: 1; height: 1px; background: var(--border); }
  .divider span { color: var(--accent); font-size: 0.8rem; letter-spacing: 0.3em; text-transform: uppercase; }

  /* FORM */
  .form-card { background: var(--surface); border: 1px solid var(--border); border-radius: 2px; padding: 40px; position: relative; }
  .form-card::before { content: ''; position: absolute; top: -1px; left: 40px; width: 60px; height: 2px; background: var(--accent); }

  .form-label { display: block; font-size: 0.8rem; letter-spacing: 0.2em; text-transform: uppercase; color: var(--accent2); margin-bottom: 8px; }
  .form-input { width: 100%; background: var(--bg); border: 1px solid var(--border); color: var(--text); font-family: var(--font-body); font-size: 1rem; padding: 12px 16px; border-radius: 1px; outline: none; transition: border-color 0.2s; }
  .form-input:focus { border-color: var(--accent2); }
  .form-input::placeholder { color: var(--muted); }
  .form-textarea { resize: vertical; min-height: 180px; }
  .form-group { margin-bottom: 24px; }
  .word-counter { text-align: right; font-size: 0.85rem; color: var(--muted); margin-top: 6px; transition: color 0.2s; }
  .word-counter.over { color: var(--danger); }

  /* BUTTONS */
  .btn { display: inline-flex; align-items: center; gap: 8px; padding: 12px 28px; border: none; font-family: var(--font-body); font-size: 1rem; letter-spacing: 0.05em; cursor: pointer; border-radius: 1px; transition: all 0.2s; }
  .btn-primary { background: var(--accent); color: #1a1208; font-weight: 600; }
  .btn-primary:hover { background: #d4b87a; }
  .btn-primary:disabled { background: var(--border); color: var(--muted); cursor: not-allowed; }
  .btn-ghost { background: transparent; border: 1px solid var(--border); color: var(--muted); }
  .btn-ghost:hover:not(:disabled) { border-color: var(--accent2); color: var(--text); }
  .btn-ghost:disabled { opacity: 0.4; cursor: not-allowed; }
  .btn-danger { background: transparent; border: 1px solid var(--border); color: var(--danger); }
  .btn-danger:hover:not(:disabled) { background: rgba(176,80,80,0.1); border-color: var(--danger); }
  .btn-danger:disabled { opacity: 0.4; cursor: not-allowed; }
  .btn-sm { padding: 6px 14px; font-size: 0.85rem; }
  .btn-full { width: 100%; justify-content: center; }

  /* LETTER DISPLAY */
  .letter-card { background: var(--surface); border: 1px solid var(--border); padding: 48px 48px 36px; position: relative; }
  .letter-card::after { content: ''; position: absolute; bottom: 0; right: 40px; width: 1px; height: 40px; background: var(--border); }
  .letter-eyebrow { font-size: 0.75rem; letter-spacing: 0.3em; text-transform: uppercase; color: var(--accent2); margin-bottom: 24px; }
  .letter-text { font-family: var(--font-display); font-size: 1.05rem; font-weight: 400; line-height: 1.9; color: var(--text); white-space: pre-wrap; }
  .letter-actions { display: flex; gap: 12px; margin-top: 32px; padding-top: 24px; border-top: 1px solid var(--border); flex-wrap: wrap; align-items: center; }
  .applaud-count { margin-left: auto; font-size: 0.85rem; color: var(--muted); }

  /* REPORT MODAL */
  .overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.75); display: flex; align-items: center; justify-content: center; z-index: 100; padding: 24px; }
  .modal { background: var(--surface); border: 1px solid var(--border); padding: 36px; max-width: 440px; width: 100%; border-radius: 2px; }
  .modal h3 { font-family: var(--font-display); font-size: 1.3rem; font-weight: 400; margin-bottom: 20px; }
  .radio-group { display: flex; flex-direction: column; gap: 10px; margin-bottom: 20px; }
  .radio-opt { display: flex; align-items: center; gap: 10px; cursor: pointer; font-size: 0.95rem; }
  .radio-opt input { accent-color: var(--accent); }

  /* ADMIN */
  .admin-tabs { display: flex; gap: 0; border-bottom: 1px solid var(--border); margin-bottom: 36px; }
  .admin-tab { background: none; border: none; border-bottom: 2px solid transparent; padding: 10px 20px; font-family: var(--font-body); font-size: 0.9rem; letter-spacing: 0.1em; text-transform: uppercase; color: var(--muted); cursor: pointer; margin-bottom: -1px; transition: all 0.2s; }
  .admin-tab.active { color: var(--accent); border-bottom-color: var(--accent); }
  .admin-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 16px 0; border-bottom: 1px solid var(--border); }
  .admin-row:last-child { border-bottom: none; }
  .admin-meta { font-size: 0.8rem; color: var(--muted); margin-top: 4px; }
  .badge { display: inline-block; padding: 2px 8px; font-size: 0.7rem; letter-spacing: 0.1em; text-transform: uppercase; border-radius: 2px; }
  .badge-active { background: rgba(90,138,106,0.2); color: var(--success); }
  .badge-banned, .badge-removed { background: rgba(176,80,80,0.15); color: var(--danger); }
  .admin-actions { display: flex; gap: 8px; flex-shrink: 0; }

  /* ALERTS */
  .alert { padding: 14px 18px; border-left: 2px solid; margin-bottom: 20px; font-size: 0.95rem; }
  .alert-error { border-color: var(--danger); background: rgba(176,80,80,0.08); color: #d07070; }
  .alert-info { border-color: var(--accent2); background: rgba(139,111,71,0.08); color: var(--accent); }
  .alert-success { border-color: var(--success); background: rgba(90,138,106,0.08); color: #7ab88a; }

  /* MISC */
  .text-muted { color: var(--muted); }
  .text-center { text-align: center; }
  .mt-8 { margin-top: 8px; }
  .mt-16 { margin-top: 16px; }
  .mt-24 { margin-top: 24px; }
  .mt-40 { margin-top: 40px; }
  .mb-8 { margin-bottom: 8px; }
  .spinner { display: inline-block; width: 16px; height: 16px; border: 2px solid rgba(200,169,110,0.3); border-top-color: var(--accent); border-radius: 50%; animation: spin 0.7s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }

  .empty-state { text-align: center; padding: 60px 20px; color: var(--muted); }
  .empty-state .icon { font-size: 2rem; margin-bottom: 16px; opacity: 0.4; }

  .section-title { font-family: var(--font-display); font-size: 1.6rem; font-weight: 400; color: var(--text); margin-bottom: 8px; }
  .section-sub { color: var(--muted); margin-bottom: 32px; }

  @media (max-width: 520px) {
    .form-card, .letter-card { padding: 24px 20px; }
    .letter-actions { flex-direction: column; align-items: flex-start; }
    .applaud-count { margin-left: 0; }
  }
`;

// ============================================================
// COMPONENTS
// ============================================================

function Alert({ type = "info", children }) {
  return <div className={`alert alert-${type}`}>{children}</div>;
}

function Nav({ page, setPage, setAdminAuth }) {
  return (
    <nav className="nav">
      <span className="nav-title" onClick={() => setPage("home")}>✉ Letterbox</span>
      <div className="nav-links">
        <button className="nav-link" onClick={() => setPage("write")}>Write</button>
        <button className="nav-link" onClick={() => { setAdminAuth(false); setPage("admin-login"); }}>Admin</button>
      </div>
    </nav>
  );
}

// ============================================================
// HOME
// ============================================================
function HomePage({ setPage }) {
  return (
    <div>
      <div className="hero">
        <p className="hero-eyebrow">Anonymous · Honest · Human</p>
        <h1>Say what you've never<br /><em>dared to say</em></h1>
        <p>Write an anonymous letter from the heart. In return, receive one written by a stranger. No names. No judgment. Just words.</p>
        <button className="btn btn-primary" onClick={() => setPage("write")}>
          Write a Letter →
        </button>
      </div>

      <div className="divider"><span>How it works</span></div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "32px", textAlign: "center" }}>
        {[
          { n: "01", title: "Write", desc: "Pour your thoughts into 200 words or fewer. Completely anonymous." },
          { n: "02", title: "Receive", desc: "Instantly receive a letter from someone you'll never meet." },
          { n: "03", title: "React", desc: "Applaud what moves you. Report what shouldn't be here." },
        ].map(({ n, title, desc }) => (
          <div key={n}>
            <div style={{ fontFamily: "var(--font-display)", fontSize: "2rem", color: "var(--accent)", opacity: 0.4, marginBottom: 8 }}>{n}</div>
            <div style={{ fontFamily: "var(--font-display)", fontSize: "1.1rem", marginBottom: 8 }}>{title}</div>
            <div style={{ fontSize: "0.9rem", color: "var(--muted)", lineHeight: 1.6 }}>{desc}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================
// WRITE + READ
// ============================================================
function WritePage({ setPage, setCurrentLetter, setCurrentUser }) {
  const [email, setEmail] = useState("");
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const words = wordCount(text);
  const over = words > 200;

  async function handleSubmit() {
    if (!email.trim()) return setError("Please enter your email.");
    if (!text.trim()) return setError("Please write something.");
    if (over) return setError("Please keep your letter under 200 words.");
    setError("");
    setLoading(true);
    const result = await submitLetter(email, text);
    setLoading(false);
    if (result.error) return setError(result.error);
    setCurrentUser(result.user);
    setCurrentLetter(result.delivered_letter);
    setPage("read");
  }

  return (
    <div>
      <h2 className="section-title">Write a Letter</h2>
      <p className="section-sub">Share something true. Something you've held too long.</p>

      {error && <Alert type="error">{error}</Alert>}

      <div className="form-card">
        <div className="form-group">
          <label className="form-label">Your Email</label>
          <input
            className="form-input"
            type="email"
            placeholder="only used to identify you, never shown"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="form-group">
          <label className="form-label">Your Letter</label>
          <textarea
            className="form-input form-textarea"
            placeholder="Dear stranger…"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className={`word-counter${over ? " over" : ""}`}>{words} / 200 words</div>
        </div>
        <button className="btn btn-primary btn-full" onClick={handleSubmit} disabled={loading || over}>
          {loading ? <><span className="spinner" /> Sending…</> : "Submit & Receive a Letter"}
        </button>
      </div>
    </div>
  );
}

function ReportModal({ onClose, onSubmit }) {
  const [reason, setReason] = useState("harassment");
  const [comment, setComment] = useState("");
  const reasons = ["harassment", "hate", "sexual", "spam", "other"];

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>Report this Letter</h3>
        <div className="radio-group">
          {reasons.map((r) => (
            <label key={r} className="radio-opt">
              <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} />
              {r.charAt(0).toUpperCase() + r.slice(1)}
            </label>
          ))}
        </div>
        <div className="form-group">
          <label className="form-label">Additional context (optional)</label>
          <textarea
            className="form-input form-textarea"
            style={{ minHeight: 80 }}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Tell us more…"
          />
        </div>
        <div style={{ display: "flex", gap: 12, justifyContent: "flex-end" }}>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-danger" onClick={() => onSubmit(reason, comment)}>Submit Report</button>
        </div>
      </div>
    </div>
  );
}

function ReadPage({ letter, user, setPage }) {
  const [applauded, setApplauded] = useState(false);
  const [reported, setReported] = useState(false);
  const [applaudCount, setApplaudCount] = useState(letter?.applaud_count || 0);
  const [showReport, setShowReport] = useState(false);
  const [msg, setMsg] = useState("");

  if (!letter) {
    return (
      <div>
        <h2 className="section-title">Your letter was sent</h2>
        <Alert type="info">
          No unread letters are available yet. Check back after more people write in.
        </Alert>
        <button className="btn btn-ghost mt-24" onClick={() => setPage("write")}>Write Another</button>
      </div>
    );
  }

  async function handleApplaud() {
    const r = await applaudLetter(user.id, letter.id);
    if (r.error) return;
    setApplauded(true);
    setApplaudCount(r.applaud_count);
    setMsg("Your applause was recorded.");
  }

  async function handleReport(reason, comment) {
    const r = await reportLetter(user.id, letter.id, reason, comment);
    setShowReport(false);
    if (r.error) return;
    setReported(true);
    setMsg("Report submitted. Thank you.");
  }

  return (
    <div>
      <h2 className="section-title">A Letter for You</h2>
      <p className="section-sub">Written by a stranger, chosen at random.</p>

      {msg && <Alert type="success">{msg}</Alert>}

      <div className="letter-card">
        <p className="letter-eyebrow">Anonymous · Received just now</p>
        <p className="letter-text">{letter.text}</p>

        <div className="letter-actions">
          <button className="btn btn-ghost" onClick={handleApplaud} disabled={applauded}>
            {applauded ? "✓ Applauded" : "👏 Applaud"}
          </button>
          <button className="btn btn-danger" onClick={() => setShowReport(true)} disabled={reported}>
            {reported ? "✓ Reported" : "⚑ Report"}
          </button>
          <span className="applaud-count">{applaudCount} applause{applaudCount !== 1 ? "s" : ""}</span>
        </div>
      </div>

      <div className="mt-24">
        <button className="btn btn-ghost" onClick={() => setPage("write")}>Write Another Letter</button>
      </div>

      {showReport && <ReportModal onClose={() => setShowReport(false)} onSubmit={handleReport} />}
    </div>
  );
}

// ============================================================
// ADMIN
// ============================================================
const ADMIN_PASSWORD = "letterbox2025";

function AdminLogin({ setAdminAuth, setPage }) {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");

  function attempt() {
    if (pw === ADMIN_PASSWORD) { setAdminAuth(true); setPage("admin"); }
    else setErr("Incorrect password.");
  }

  return (
    <div style={{ maxWidth: 360, margin: "0 auto" }}>
      <h2 className="section-title">Admin Access</h2>
      <p className="section-sub">Restricted area.</p>
      {err && <Alert type="error">{err}</Alert>}
      <div className="form-card">
        <div className="form-group">
          <label className="form-label">Password</label>
          <input className="form-input" type="password" value={pw} onChange={(e) => setPw(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && attempt()} placeholder="Enter admin password" />
        </div>
        <button className="btn btn-primary btn-full" onClick={attempt}>Enter</button>
      </div>
    </div>
  );
}

function AdminDashboard() {
  const [tab, setTab] = useState("reports");
  const [db, setDB] = useState(null);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    setLoading(true);
    const d = await getDB();
    setDB(d);
    setLoading(false);
  }

  useEffect(() => { refresh(); }, []);

  async function act(action, payload) {
    await adminAction(action, payload);
    await refresh();
  }

  if (loading) return <div style={{ textAlign: "center", padding: 60 }}><span className="spinner" /></div>;

  const reports = db.reports.map((r) => ({
    ...r,
    letter: db.letters.find((l) => l.id === r.letter_id),
    reporter: db.users.find((u) => u.id === r.user_id),
    letter_author: db.users.find((u) => u.id === db.letters.find((l) => l.id === r.letter_id)?.created_by_user_id),
  }));

  return (
    <div>
      <h2 className="section-title">Admin Dashboard</h2>
      <p className="section-sub">Manage reports, users, and letters.</p>

      <div className="admin-tabs">
        {["reports", "users", "letters"].map((t) => (
          <button key={t} className={`admin-tab${tab === t ? " active" : ""}`} onClick={() => setTab(t)}>
            {t.charAt(0).toUpperCase() + t.slice(1)}
            {t === "reports" && db.reports.length > 0 && <span style={{ marginLeft: 6, background: "var(--danger)", color: "#fff", borderRadius: 10, padding: "1px 6px", fontSize: "0.7rem" }}>{db.reports.length}</span>}
          </button>
        ))}
      </div>

      {tab === "reports" && (
        reports.length === 0 ? (
          <div className="empty-state"><div className="icon">🗂</div>No reports yet.</div>
        ) : (
          reports.map((r) => (
            <div className="admin-row" key={r.id}>
              <div style={{ flex: 1 }}>
                <div><strong>{r.reason}</strong> {r.comment && <span className="text-muted">— {r.comment}</span>}</div>
                <div className="admin-meta">Reporter: {r.reporter?.email} · Letter: "{r.letter?.text?.slice(0, 60)}…"</div>
                <div className="admin-meta">Author: {r.letter_author?.email} <span className={`badge badge-${r.letter_author?.status}`}>{r.letter_author?.status}</span></div>
              </div>
              <div className="admin-actions">
                {r.letter?.status === "active" && (
                  <button className="btn btn-danger btn-sm" onClick={() => act("remove_letter", { letter_id: r.letter_id })}>Remove Letter</button>
                )}
                {r.letter_author?.status === "active" && (
                  <button className="btn btn-danger btn-sm" onClick={() => act("ban_user", { user_id: r.letter_author.id })}>Ban Author</button>
                )}
              </div>
            </div>
          ))
        )
      )}

      {tab === "users" && (
        db.users.length === 0 ? (
          <div className="empty-state"><div className="icon">👤</div>No users yet.</div>
        ) : (
          db.users.map((u) => (
            <div className="admin-row" key={u.id}>
              <div>
                <div>{u.email} <span className={`badge badge-${u.status}`}>{u.status}</span></div>
                <div className="admin-meta">Joined {new Date(u.created_at).toLocaleDateString()}</div>
              </div>
              <div className="admin-actions">
                {u.status === "active" ? (
                  <button className="btn btn-danger btn-sm" onClick={() => act("ban_user", { user_id: u.id })}>Ban</button>
                ) : (
                  <button className="btn btn-ghost btn-sm" onClick={() => act("unban_user", { user_id: u.id })}>Unban</button>
                )}
              </div>
            </div>
          ))
        )
      )}

      {tab === "letters" && (
        db.letters.length === 0 ? (
          <div className="empty-state"><div className="icon">✉</div>No letters yet.</div>
        ) : (
          db.letters.map((l) => {
            const author = db.users.find((u) => u.id === l.created_by_user_id);
            return (
              <div className="admin-row" key={l.id}>
                <div style={{ flex: 1 }}>
                  <div style={{ color: "var(--text)", fontSize: "0.9rem", lineHeight: 1.5 }}>"{l.text.slice(0, 100)}{l.text.length > 100 ? "…" : ""}"</div>
                  <div className="admin-meta">By: {author?.email} · {l.word_count}w · 👏 {l.applaud_count} · <span className={`badge badge-${l.status}`}>{l.status}</span></div>
                </div>
                <div className="admin-actions">
                  {l.status === "active" ? (
                    <button className="btn btn-danger btn-sm" onClick={() => act("remove_letter", { letter_id: l.id })}>Remove</button>
                  ) : (
                    <button className="btn btn-ghost btn-sm" onClick={() => act("restore_letter", { letter_id: l.id })}>Restore</button>
                  )}
                </div>
              </div>
            );
          })
        )
      )}
    </div>
  );
}

// ============================================================
// APP
// ============================================================
export default function App() {
  const [page, setPage] = useState("home");
  const [currentLetter, setCurrentLetter] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [adminAuth, setAdminAuth] = useState(false);

  return (
    <>
      <style>{STYLE}</style>
      <div className="app">
        <Nav page={page} setPage={setPage} setAdminAuth={setAdminAuth} />

        {page === "home" && <HomePage setPage={setPage} />}
        {page === "write" && (
          <WritePage setPage={setPage} setCurrentLetter={setCurrentLetter} setCurrentUser={setCurrentUser} />
        )}
        {page === "read" && (
          <ReadPage letter={currentLetter} user={currentUser} setPage={setPage} />
        )}
        {page === "admin-login" && <AdminLogin setAdminAuth={setAdminAuth} setPage={setPage} />}
        {page === "admin" && adminAuth && <AdminDashboard />}
        {page === "admin" && !adminAuth && <AdminLogin setAdminAuth={setAdminAuth} setPage={setPage} />}
      </div>
    </>
  );
}
