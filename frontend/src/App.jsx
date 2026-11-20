import { useCallback, useEffect, useMemo, useState } from "react";
import { io } from "socket.io-client";
import logo from "./jss-logo.png";
import BrandedLoader from "./BrandedLoader.jsx";

const API = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://127.0.0.1:5050/api" : "/api");
const SOCKET = import.meta.env.VITE_SOCKET_URL || (API.startsWith("http") ? API.replace(/\/api\/?$/, "") : window.location.origin);
const COLUMNS = ["To Do", "In Progress", "In Review", "Done"];
const DEPARTMENTS = ["BCA", "BSc", "MCA"];
const ASSIGNABLE_ROLES = { admin: ["faculty", "hod", "student"], hod: ["faculty", "student"], faculty: ["student"] };
const ROLE_LABELS = { student: "Student", faculty: "Faculty", hod: "HOD" };
const idOf = (value) => String(value?._id || value || "");
const canSeeTask = (task, user, department) => task.department === department && (["admin", "hod"].includes(user?.role) || idOf(task.createdBy) === idOf(user?._id) || task.assignees?.some((person) => idOf(person) === idOf(user?._id)));

async function request(path, token, options = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || `Request failed (${response.status})`);
  return data;
}

function Brand({ small = false }) {
  return <div className={`brand ${small ? "brand-small" : ""}`}><img src={logo} alt="JSS Science and Technology University" /><span><b>JSS Workplace</b><small>Science &amp; Technology University</small></span></div>;
}

function AuthScreen({ onLogin }) {
  const [mode, setMode] = useState("login");
  const [adminMode, setAdminMode] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "student", department: "BCA" });
  const [resetCode, setResetCode] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const [resetCodeSent, setResetCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const change = (key) => (event) => setForm((old) => ({ ...old, [key]: event.target.value }));

  async function submit(event) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      if (mode === "forgot" && !resetCodeSent) {
        const data = await request("/auth/forgot-password", null, { method: "POST", body: JSON.stringify({ email: form.email }) });
        setResetCodeSent(true); setMessage(data.message);
      } else if (mode === "forgot") {
        const data = await request("/auth/reset-password", null, { method: "POST", body: JSON.stringify({ email: form.email, code: resetCode, password: resetPassword }) });
        setMessage(data.message); setForm((old) => ({ ...old, password: "" })); setResetCode(""); setResetPassword(""); setResetCodeSent(false); setMode("login");
      } else if (mode === "register") {
        const data = await request("/auth/register", null, { method: "POST", body: JSON.stringify(form) });
        setMessage(data.message); setMode("login");
      } else {
        const data = await request("/auth/login", null, { method: "POST", body: JSON.stringify({ email: form.email, password: form.password }) });
        const expectedRole = adminMode ? "admin" : form.role;
        if (data.user.role !== expectedRole) throw new Error(adminMode ? "Use the regular sign-in option for this account." : `This account is registered as ${data.user.role}. Select that account type to sign in.`);
        onLogin(data);
      }
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  async function resendCode() {
    setBusy(true); setError(""); setMessage("");
    try { const data = await request("/auth/forgot-password", null, { method: "POST", body: JSON.stringify({ email: form.email }) }); setMessage(data.message); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  return <main className="auth-shell">
    <div className="auth-side"><div className="auth-orb orb-one" /><div className="auth-orb orb-two" /><Brand />
      <div className="auth-promise"><span className="eyebrow">ACADEMIC WORK, IN SYNC</span><h1>One workplace.<br /><em>Every department.</em></h1><p>Plan tasks, coordinate teams and keep projects moving across JSS STU.</p>
        <div className="auth-stats"><span><b>4</b><small>clear stages</small></span><span><b>3</b><small>departments</small></span><span><b>Live</b><small>team updates</small></span></div>
      </div><div className="auth-foot">JSS Science and Technology University · Mysuru</div>
    </div>
    <section className="auth-main"><div className="auth-card"><div className="mobile-brand"><Brand /></div>
      <span className="eyebrow orange">{mode === "login" ? adminMode ? "ADMINISTRATOR" : "WELCOME BACK" : mode === "register" ? "GET STARTED" : "ACCOUNT RECOVERY"}</span>
      <h2>{mode === "login" ? adminMode ? "Admin sign in" : "Sign in to your workspace" : mode === "register" ? "Request an account" : "Reset your password"}</h2>
      <p className="muted">{mode === "login" ? adminMode ? "For the JSS Workplace administrator." : "Choose your account type and sign in." : mode === "register" ? "New accounts are reviewed by an administrator." : "We’ll email a one-time code to your account address."}</p>
      {message && <div className="notice success">{message}</div>}{error && <div className="notice error">{error}</div>}
      <form onSubmit={submit} className="form-stack">
        {mode === "login" && !adminMode && <div className="auth-role-picker" role="group" aria-label="Choose account type">{[["student", "Student"], ["faculty", "Faculty"], ["hod", "HOD"]].map(([value, label]) => <button type="button" key={value} className={form.role === value ? "selected" : ""} aria-pressed={form.role === value} onClick={() => setForm((old) => ({ ...old, role: value }))}>{label}</button>)}</div>}
        {mode === "register" && <label>Full name<input required value={form.name} onChange={change("name")} placeholder="Your name" autoComplete="name" /></label>}
        <label>University email<input required type="email" value={form.email} onChange={change("email")} placeholder="name@jssstu.ac.in" autoComplete="username" /></label>
        {mode !== "forgot" && <label>Password<input required type="password" minLength={mode === "register" ? 10 : undefined} value={form.password} onChange={change("password")} placeholder={mode === "register" ? "At least 10 characters" : "Your password"} autoComplete={mode === "login" ? "current-password" : "new-password"} /></label>}
        {mode === "forgot" && resetCodeSent && <><label>8-digit code from your email<input required inputMode="numeric" pattern="[0-9]{8}" maxLength={8} value={resetCode} onChange={(event) => setResetCode(event.target.value.replace(/\D/g, "").slice(0, 8))} autoComplete="one-time-code" /></label><label>New password<input required type="password" minLength={10} value={resetPassword} onChange={(event) => setResetPassword(event.target.value)} autoComplete="new-password" placeholder="At least 10 characters" /></label><button type="button" className="auth-link-button" disabled={busy} onClick={resendCode}>Send a new code</button></>}
        {mode === "register" && <div className="form-row"><label>Department<select value={form.department} onChange={change("department")}>{DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}</select></label><label>Role<select value={form.role} onChange={change("role")}><option value="student">Student</option><option value="faculty">Faculty</option><option value="hod">HOD</option></select></label></div>}
        <button className="button button-primary button-wide" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? adminMode ? "Admin sign in" : "Sign in" : mode === "register" ? "Request account" : resetCodeSent ? "Update password" : "Email me a reset code"}<span>→</span></button>
      </form>
      {mode === "login" && <div className="auth-admin-row"><button type="button" onClick={() => { setMode("forgot"); setResetCodeSent(false); setError(""); setMessage(""); setAdminMode(false); }}>Forgot password?</button><button type="button" onClick={() => { setAdminMode((old) => !old); setError(""); setMessage(""); }}>{adminMode ? "← Regular sign in" : "Admin sign in"}</button></div>}
      <p className="auth-toggle">{mode === "login" ? "New to JSS Workplace?" : "Already have an account?"}<button type="button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setAdminMode(false); setResetCodeSent(false); setResetCode(""); setResetPassword(""); setError(""); setMessage(""); }}>{mode === "login" ? "Request access" : "Sign in"}</button></p>
      <p className="auth-security">Student, Faculty, and HOD accounts require administrator approval.</p>
    </div></section>
  </main>;
}

function TaskCard({ task, canManage, onMove, onEdit, onDelete, busy }) {
  const due = task.dueDate ? new Date(task.dueDate).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : null;
  return <article className="task-card"><div className="task-top"><span className={`priority priority-${task.priority.toLowerCase()}`}><i />{task.priority}</span>{canManage && <div className="task-actions"><button title="Edit task" onClick={() => onEdit(task)}>···</button></div>}</div>
    <h4>{task.title}</h4>{task.description && <p className="task-description">{task.description}</p>}
    <div className="assignee-list">{(task.assignees || []).map((u) => <span className="avatar" title={u.name} key={u._id}>{u.name?.split(/\s+/).map((x) => x[0]).join("").slice(0, 2).toUpperCase()}</span>)}{task.assignees?.length ? <span className="assigned-label">{ROLE_LABELS[task.assigneeRole] || "Student"}: {task.assignees.map((u) => u.name).join(", ")}</span> : <span className="unassigned">Unassigned</span>}</div>
    <div className="task-footer"><span>{due ? `Due ${due}` : task.department}</span><select aria-label={`Move ${task.title}`} disabled={busy} value={task.status} onChange={(e) => onMove(task, e.target.value)}>{COLUMNS.map((s) => <option key={s}>{s}</option>)}</select></div>
    {canManage && <button className="delete-task" onClick={() => onDelete(task)}>Delete task</button>}
  </article>;
}

function App() {
  const [token, setToken] = useState(() => localStorage.getItem("jss_token"));
  const [user, setUser] = useState(() => { try { return JSON.parse(localStorage.getItem("jss_user") || "null"); } catch { return null; } });
  const [ready, setReady] = useState(false);
  const [department, setDepartment] = useState("BCA");
  const [tasks, setTasks] = useState([]);
  const [members, setMembers] = useState([]);
  const [pending, setPending] = useState([]);
  const [approvalHistory, setApprovalHistory] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [approvalTab, setApprovalTab] = useState("pending");
  const [page, setPage] = useState("board");
  const [assistantMessages, setAssistantMessages] = useState([{ from: "assistant", text: "Hi! I can summarize your JSS Workplace tasks, find deadlines, and draft a grievance. I only use task information currently available in this app." }]);
  const [assistantQuestion, setAssistantQuestion] = useState("");
  const [assistantBusy, setAssistantBusy] = useState(false);
  const [modal, setModal] = useState(null);
  const [taskForm, setTaskForm] = useState({ title: "", description: "", priority: "Medium", assigneeRole: "student", assignees: [], dueDate: "" });
  const [busyTask, setBusyTask] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => { if (user?.role !== "admin") setDepartment(user?.department || "BCA"); }, [user]);
  const run = useCallback(async () => {
    if (!token || !user) { setReady(true); return; }
    setError("");
    try {
      const query = user.role === "admin" ? `?department=${department}` : "";
      const data = await request(`/tasks${query}`, token);
      setTasks(data.tasks);
      const noticeData = await request("/notifications", token).catch(() => ({ notifications: [], unreadCount: 0 }));
      setNotifications(noticeData.notifications || []); setUnreadCount(noticeData.unreadCount || 0);
      if (["admin", "faculty", "hod"].includes(user.role)) {
        const roster = await request(`/tasks/members?department=${department}`, token);
        setMembers(roster.users);
      }
      if (user.role === "admin") {
        const approvals = await request("/admin/pending", token);
        setPending(approvals.users);
        const history = await request(`/admin/approval-history${query}`, token);
        setApprovalHistory(history.entries || []);
      }
    } catch (err) { setError(err.message); if (/session|sign in/i.test(err.message)) logout(); }
    finally { setReady(true); }
  }, [token, user, department]);

  useEffect(() => { run(); }, [run]);
  useEffect(() => {
    if (!token || !user) return undefined;
    const socket = io(SOCKET, { auth: { token }, transports: ["websocket", "polling"] });
    socket.on("connect", () => socket.emit("department:join", department));
    socket.on("task:created", ({ task }) => { if (canSeeTask(task, user, department)) setTasks((old) => [task, ...old.filter((t) => t._id !== task._id)]); });
    socket.on("task:updated", ({ task }) => setTasks((old) => canSeeTask(task, user, department) ? old.map((t) => t._id === task._id ? task : t) : old.filter((t) => t._id !== task._id)));
    socket.on("task:deleted", ({ id }) => setTasks((old) => old.filter((t) => t._id !== id)));
    socket.on("notification:new", ({ notification }) => { setNotifications((old) => [notification, ...old.filter((item) => item._id !== notification._id)].slice(0, 50)); setUnreadCount((count) => count + 1); });
    socket.on("members:changed", ({ department: changedDepartment }) => {
      if (changedDepartment === department && ASSIGNABLE_ROLES[user.role]) request(`/tasks/members?department=${department}`, token).then(({ users }) => setMembers(users)).catch((err) => setError(err.message));
    });
    return () => socket.disconnect();
  }, [token, user, department]);

  function logout() { localStorage.removeItem("jss_token"); localStorage.removeItem("jss_user"); setToken(null); setUser(null); setTasks([]); setReady(true); }
  function signedIn(data) { localStorage.setItem("jss_token", data.token); localStorage.setItem("jss_user", JSON.stringify(data.user)); setToken(data.token); setUser(data.user); setReady(false); }
  function toast(text) { setNotice(text); window.setTimeout(() => setNotice(""), 3000); }
  const visibleTasks = useMemo(() => tasks, [tasks]);
  async function markAllNotificationsRead() { try { await request("/notifications/read-all", token, { method: "PATCH" }); setNotifications((old) => old.map((item) => ({ ...item, readAt: item.readAt || new Date().toISOString() }))); setUnreadCount(0); } catch (err) { setError(err.message); } }
  async function openNotification(item) { if (!item.readAt) { try { await request(`/notifications/${item._id}/read`, token, { method: "PATCH" }); setNotifications((old) => old.map((row) => row._id === item._id ? { ...row, readAt: new Date().toISOString() } : row)); setUnreadCount((count) => Math.max(0, count - 1)); } catch (err) { setError(err.message); } } setPage("board"); }

  async function moveTask(task, status) {
    setBusyTask(task._id); setError("");
    const before = task.status; setTasks((old) => old.map((item) => item._id === task._id ? { ...item, status } : item));
    try { const data = await request(`/tasks/${task._id}/status`, token, { method: "PATCH", body: JSON.stringify({ status }) }); setTasks((old) => old.map((item) => item._id === task._id ? data.task : item)); }
    catch (err) { setTasks((old) => old.map((item) => item._id === task._id ? { ...item, status: before } : item)); setError(err.message); }
    finally { setBusyTask(""); }
  }

  function openTask(task = null) { setTaskForm(task ? { title: task.title, description: task.description || "", priority: task.priority, assigneeRole: task.assigneeRole || task.assignees?.[0]?.role || "student", assignees: task.assignees?.map((u) => u._id) || [], dueDate: task.dueDate?.slice(0, 10) || "" } : { title: "", description: "", priority: "Medium", assigneeRole: ASSIGNABLE_ROLES[user.role]?.[0] || "student", assignees: [], dueDate: "" }); setModal(task || {}); if (ASSIGNABLE_ROLES[user.role]) request(`/tasks/members?department=${department}`, token).then(({ users }) => setMembers(users)).catch((err) => setError(err.message)); }
  async function saveTask(event) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const editing = Boolean(modal?._id);
      const path = editing ? `/tasks/${modal._id}` : "/tasks";
      const data = await request(path, token, { method: editing ? "PATCH" : "POST", body: JSON.stringify({ ...taskForm, department }) });
      setTasks((old) => editing ? old.map((t) => t._id === data.task._id ? data.task : t) : [data.task, ...old]);
      setModal(null); toast(editing ? "Task updated" : "Task added to the board");
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  async function deleteTask(task) {
    if (!window.confirm(`Delete “${task.title}”?`)) return;
    try { await request(`/tasks/${task._id}`, token, { method: "DELETE" }); setTasks((old) => old.filter((t) => t._id !== task._id)); toast("Task deleted"); }
    catch (err) { setError(err.message); }
  }
  async function approve(userId, status) {
    const reason = status === "rejected" ? (window.prompt("Optional: add a reason for the rejection (visible in approval history).", "") || "").trim().slice(0, 500) : "";
    try { await request(`/admin/users/${userId}/approval`, token, { method: "PATCH", body: JSON.stringify({ status, reason }) }); setPending((old) => old.filter((u) => u._id !== userId)); const history = await request(`/admin/approval-history?department=${encodeURIComponent(department)}`, token); setApprovalHistory(history.entries || []); toast(status === "approved" ? "Account approved" : "Registration decision saved to history"); }
    catch (err) { setError(err.message); }
  }

  async function askAssistant(question = assistantQuestion) {
    const text = question.trim();
    if (!text || assistantBusy) return;
    setAssistantQuestion("");
    setAssistantMessages((old) => [...old, { from: "you", text }]);
    setAssistantBusy(true);
    try {
      const data = await request("/assistant/chat", token, { method: "POST", body: JSON.stringify({ question: text, department }) });
      setAssistantMessages((old) => [...old, { from: "assistant", text: data.answer, source: data.source }]);
    } catch (err) { setAssistantMessages((old) => [...old, { from: "assistant", text: err.message }]); }
    finally { setAssistantBusy(false); }
  }

  if (!token || !user) return <AuthScreen onLogin={signedIn} />;
  if (!ready) return <BrandedLoader label="Loading your department…" />;
  const canManage = ["admin", "faculty", "hod"].includes(user.role);
  const assignableRoles = ASSIGNABLE_ROLES[user.role] || [];
  const eligibleMembers = members.filter((member) => member.role === taskForm.assigneeRole);

  return <div className="app-shell">
    <aside className="sidebar"><Brand small /><div className="side-label">WORKSPACE</div>
      {user.role === "admin" && <label className="side-select">Department<select value={department} onChange={(e) => setDepartment(e.target.value)}>{DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}</select></label>}
      <button className={`nav-item ${page === "board" ? "active" : ""}`} onClick={() => setPage("board")}><span>▦</span>Kanban board</button>
      <button className={`nav-item ${page === "completed" ? "active" : ""}`} onClick={() => setPage("completed")}><span>✓</span>Completed tasks</button>
      <button className={`nav-item ${page === "notifications" ? "active" : ""}`} onClick={() => { setPage("notifications"); markAllNotificationsRead(); }}><span>♧</span>Notifications {unreadCount > 0 && <b className="nav-count">{unreadCount}</b>}</button>
      {user.role === "admin" && <button className={`nav-item ${page === "approvals" ? "active" : ""}`} onClick={() => setPage("approvals")}><span>✓</span>Approvals <b className="nav-count">{pending.length}</b></button>}
      <button className={`nav-item ${page === "assistant" ? "active" : ""}`} onClick={() => setPage("assistant")}><span>✦</span>JSS Assistant</button>
      <div className="sidebar-bottom"><div className="user-chip"><span className="avatar avatar-user">{user.name?.split(/\s+/).map((x) => x[0]).join("").slice(0, 2).toUpperCase()}</span><span><b>{user.name}</b><small>{user.role} · {user.department}</small></span><button title="Sign out" onClick={logout}>↗</button></div></div>
    </aside>
    <main className="main-area"><header className="topbar"><div><span className="crumb">JSS Workplace <i>/</i> {page === "approvals" ? "Approvals" : page === "assistant" ? "Assistant" : page === "completed" ? "Completed tasks" : page === "notifications" ? "Notifications" : department}</span><h1>{page === "approvals" ? "Account approvals" : page === "assistant" ? "JSS Smart Assistant" : page === "completed" ? "Completed tasks" : page === "notifications" ? "Notifications" : `${department} task board`}</h1></div><div className="top-actions"><button className="notification-trigger" aria-label={`Notifications, ${unreadCount} unread`} onClick={() => { setPage("notifications"); markAllNotificationsRead(); }}><span className="bell-outline" aria-hidden="true" />{unreadCount > 0 && <b>{unreadCount > 9 ? "9+" : unreadCount}</b>}</button><span className="live-pill"><i /> Live sync</span>{canManage && page === "board" && <button className="button button-primary" onClick={() => openTask()}>＋ Create task</button>}</div></header>
      {error && <div className="notice error page-notice">{error}</div>}{notice && <div className="notice success page-notice">{notice}</div>}
      {page === "notifications" ? <section className="approval-wrap"><div className="section-head"><div><span className="eyebrow orange">YOUR WORKSPACE</span><h2>Task notifications</h2><p>New task assignments and updates sent to your account.</p></div><button className="button button-quiet" onClick={markAllNotificationsRead}>Mark all read</button></div>{notifications.length ? <div className="approval-list">{notifications.map((item) => <button type="button" className={`notification-card ${item.readAt ? "read" : "unread"}`} key={item._id} onClick={() => openNotification(item)}><span className="notification-mark">✓</span><span><b>{item.title}</b><small>{item.message} · {new Date(item.createdAt).toLocaleString()}</small></span></button>)}</div> : <div className="empty-state"><div className="empty-icon">♧</div><h3>You are all caught up</h3><p>Task assignments and updates will appear here.</p></div>}</section> : page === "completed" ? <section className="approval-wrap"><div className="section-head"><div><span className="eyebrow orange">TASK ARCHIVE</span><h2>Completed tasks</h2><p>Finished tasks are kept here so your active board stays clear.</p></div><span className="count-badge">{visibleTasks.filter((task) => task.status === "Done").length} completed</span></div><div className="completed-list">{visibleTasks.filter((task) => task.status === "Done").map((task) => <TaskCard key={task._id} task={task} canManage={user.role === "admin" || idOf(task.createdBy) === idOf(user)} onMove={moveTask} onEdit={openTask} onDelete={deleteTask} busy={busyTask === task._id} />)}{visibleTasks.every((task) => task.status !== "Done") && <div className="empty-state"><h3>No completed tasks yet</h3><p>When tasks are marked done, they will move here.</p></div>}</div></section> : page === "approvals" && user.role === "admin" ? <section className="approval-wrap"><div className="section-head"><div><span className="eyebrow orange">ACCESS CONTROL</span><h2>Account requests</h2><p>Review incoming requests and keep a record of every approval decision.</p></div><span className="count-badge">{pending.length} pending</span></div>
        <div className="approval-tabs"><button className={approvalTab === "pending" ? "selected" : ""} onClick={() => setApprovalTab("pending")}>Pending ({pending.length})</button><button className={approvalTab === "history" ? "selected" : ""} onClick={() => setApprovalTab("history")}>Decision history ({approvalHistory.length})</button></div>
        {approvalTab === "pending" ? (pending.length === 0 ? <div className="empty-state"><div className="empty-icon">✓</div><h3>All caught up</h3><p>There are no accounts waiting for approval.</p></div> : <div className="approval-list">{pending.map((item) => <article className="approval-card" key={item._id}><span className="avatar">{item.name?.slice(0, 1).toUpperCase()}</span><div className="approval-info"><b>{item.name}</b><span>{item.email}</span></div><span className="dept-tag">{item.department}</span><span className="role-tag">{item.role === "hod" ? "HOD" : item.role}</span><div className="approval-actions"><button className="button button-quiet" onClick={() => approve(item._id, "rejected")}>Reject</button><button className="button button-primary" onClick={() => approve(item._id, "approved")}>Approve</button></div></article>)}</div>) : approvalHistory.length === 0 ? <div className="empty-state"><div className="empty-icon">◷</div><h3>No decisions recorded yet</h3><p>Approved and rejected requests will appear here.</p></div> : <div className="approval-list">{approvalHistory.map((entry) => <article className="approval-card approval-history-card" key={entry._id}><span className={`decision-mark ${entry.decision}`}>{entry.decision === "approved" ? "✓" : "×"}</span><div className="approval-info"><b>{entry.name} <span className={`decision-label ${entry.decision}`}>{entry.decision}</span></b><span>{entry.email}</span>{entry.reason && <span>Reason: {entry.reason}</span>}</div><span className="dept-tag">{entry.department}</span><span className="role-tag">{entry.role === "hod" ? "HOD" : entry.role}</span><div className="approval-reviewed">Reviewed by {entry.reviewerName}<small>{new Date(entry.createdAt).toLocaleString()}</small></div></article>)}</div>}</section> : page === "assistant" ? <section className="assistant-wrap"><div className="assistant-intro"><span className="eyebrow orange">GROUNDED IN YOUR WORKSPACE</span><h2>Your JSS helper</h2><p>Ask about tasks and deadlines, or get a grievance draft. It only uses information available in JSS Workplace.</p></div><div className="assistant-chat">{assistantMessages.map((message, index) => <div className={`assistant-message ${message.from}`} key={`${message.from}-${index}`}><b>{message.from === "you" ? "You" : "JSS Assistant"}</b><p>{message.text}</p>{message.source && <small>Source: {message.source}</small>}</div>)}{assistantBusy && <div className="assistant-message assistant"><b>JSS Assistant</b><p>Checking your workspace…</p></div>}</div><div className="assistant-suggestions">{["Summarize my tasks", "What is due next?", "Show overdue tasks", "Draft a grievance"].map((suggestion) => <button key={suggestion} className="button button-quiet" disabled={assistantBusy} onClick={() => askAssistant(suggestion)}>{suggestion}</button>)}</div><form className="assistant-input" onSubmit={(event) => { event.preventDefault(); askAssistant(); }}><input value={assistantQuestion} onChange={(event) => setAssistantQuestion(event.target.value)} maxLength={1000} placeholder="Ask about your JSS tasks…" aria-label="Ask JSS Assistant"/><button className="button button-primary" disabled={assistantBusy || !assistantQuestion.trim()}>{assistantBusy ? "Thinking…" : "Ask"}</button></form><p className="assistant-limits">Official notices, exam schedules, and classroom or lab availability are not connected yet. Verify important academic information with your department.</p></section> : <section className="board-section"><div className="board-heading"><div><span className="eyebrow orange">TEAM WORKFLOW</span><h2>Tasks in progress <button type="button" className="text-action" onClick={() => setPage("completed")}>Completed ({visibleTasks.filter((t) => t.status === "Done").length})</button></h2><p>{user.role === "student" ? "Tasks assigned to you in " : user.role === "admin" ? "All department tasks for " : "Tasks assigned to you or created by you in "}<b>{department}</b></p></div><div className="board-summary"><span><b>{visibleTasks.length}</b><small>tasks</small></span><span><b>{visibleTasks.filter((t) => t.status === "Done").length}</b><small>completed</small></span></div></div>
        <div className="kanban">{COLUMNS.filter((column) => column !== "Done").map((column, idx) => { const set = visibleTasks.filter((task) => task.status === column); return <section className={`kanban-column col-${idx}`} key={column}><div className="column-head"><div><span className="column-dot" /><h3>{column}</h3></div><span className="column-count">{set.length}</span></div><div className="column-body">{set.map((task) => <TaskCard key={task._id} task={task} canManage={user.role === "admin" || idOf(task.createdBy) === idOf(user)} onMove={moveTask} onEdit={openTask} onDelete={deleteTask} busy={busyTask === task._id} />)}{set.length === 0 && <div className="column-empty">No tasks here yet</div>}</div>{canManage && <button className="add-task" onClick={() => openTask()}>＋ Add a task</button>}</section>; })}</div>
      </section>}
      {page === "board" && <button type="button" className="assistant-fab" aria-label="Open JSS Assistant" onClick={() => setPage("assistant")}><span className="assistant-bot" aria-hidden="true"><i className="bot-antenna" /><i className="bot-head"><b className="bot-face"><em /><em /><small /></b></i><i className="bot-body" /></span><span>Ask JSS AI</span></button>}\n    </main>
    {modal && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setModal(null); }}><form className="task-modal" onSubmit={saveTask}><div className="modal-head"><div><span className="eyebrow orange">{modal?._id ? "TASK DETAILS" : "NEW TASK"}</span><h2>{modal?._id ? "Edit task" : "Create a task"}</h2></div><button type="button" className="modal-close" onClick={() => setModal(null)}>×</button></div>
      <label>Task title<input required maxLength="160" value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} placeholder="e.g. Prepare project proposal" /></label><label>Description<textarea rows="3" value={taskForm.description} onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })} placeholder="Add a few details…" /></label><div className="form-row"><label>Priority<select value={taskForm.priority} onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}>{["Low", "Medium", "High", "Urgent"].map((x) => <option key={x}>{x}</option>)}</select></label><label>Due date<input type="date" value={taskForm.dueDate} onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })} /></label></div>
      <div className="form-row"><label>Assign account type<select value={taskForm.assigneeRole} onChange={(e) => setTaskForm({ ...taskForm, assigneeRole: e.target.value, assignees: [] })}>{assignableRoles.map((role) => <option key={role} value={role}>{ROLE_LABELS[role]}</option>)}</select></label><div className="assignee-picker"><div className="assignee-picker-head"><span>Choose people · {taskForm.assignees.length} selected</span><button type="button" onClick={() => setTaskForm((old) => ({ ...old, assignees: old.assignees.length === eligibleMembers.length ? [] : eligibleMembers.map((member) => member._id) }))}>{taskForm.assignees.length === eligibleMembers.length ? "Clear all" : "Select all"}</button></div><div className="assignee-options">{eligibleMembers.map((member) => <label key={member._id}><input type="checkbox" checked={taskForm.assignees.includes(member._id)} onChange={() => setTaskForm((old) => ({ ...old, assignees: old.assignees.includes(member._id) ? old.assignees.filter((id) => id !== member._id) : [...old.assignees, member._id] }))} />{member.name} · {member.email}</label>)}</div><small className="field-hint">Only approved {ROLE_LABELS[taskForm.assigneeRole]} accounts in this department appear.</small></div></div>
      <div className="modal-actions"><button type="button" className="button button-quiet" onClick={() => setModal(null)}>Cancel</button><button className="button button-primary" disabled={busy}>{busy ? "Saving…" : modal?._id ? "Save changes" : "Create task"}</button></div>
    </form></div>}
  </div>;
}

export default App;

