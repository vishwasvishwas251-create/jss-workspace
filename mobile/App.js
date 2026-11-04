import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { io } from "socket.io-client";

const API = process.env.EXPO_PUBLIC_API_URL || "http://10.0.2.2:5050/api";
const SOCKET = API.replace(/\/api\/?$/, "");
const STATUSES = ["To Do", "In Progress", "In Review", "Done"];
const DEPARTMENTS = ["BCA", "BSc", "MCA"];
const ASSIGNABLE_ROLES = { admin: ["faculty", "hod", "student"], hod: ["faculty", "student"], faculty: ["student"] };
const taskVisibleTo = (task, activeUser, department) => task.department === department && (activeUser?.role === "admin" || String(task.createdBy?._id || task.createdBy || "") === String(activeUser?._id || "") || task.assignees?.some((person) => String(person?._id || person) === String(activeUser?._id || "")));

export default function App() {
  const [token, setToken] = useState(null); const [user, setUser] = useState(null);
  const [mode, setMode] = useState("login"); const [adminMode, setAdminMode] = useState(false); const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: "", email: "", password: "", department: "BCA", role: "student" });
  const [department, setDepartment] = useState("BCA"); const [tasks, setTasks] = useState([]); const [pending, setPending] = useState([]);
  const [title, setTitle] = useState(""); const [description, setDescription] = useState("");
  const [members, setMembers] = useState([]); const [assigneeRole, setAssigneeRole] = useState("student"); const [assigneeId, setAssigneeId] = useState("");

  async function call(path, opts = {}, auth = token) {
    const response = await fetch(`${API}${path}`, { ...opts, headers: { "Content-Type": "application/json", ...(auth ? { Authorization: `Bearer ${auth}` } : {}), ...opts.headers } });
    const data = await response.json().catch(() => ({})); if (!response.ok) throw new Error(data.message || "Request failed"); return data;
  }
  async function loadBoard(activeToken = token, activeUser = user, dept = department) {
    if (!activeToken || !activeUser) return;
    try {
      const query = activeUser.role === "admin" ? `?department=${dept}` : "";
      const data = await call(`/tasks${query}`, {}, activeToken); setTasks(data.tasks);
      if (ASSIGNABLE_ROLES[activeUser.role]) setMembers((await call(`/tasks/members?department=${dept}`, {}, activeToken)).users);
      if (activeUser.role === "admin") setPending((await call("/admin/pending", {}, activeToken)).users);
    } catch (error) { Alert.alert("Could not load the board", error.message); }
  }
  useEffect(() => { (async () => { try { const saved = await AsyncStorage.getItem("jss-session"); if (saved) { const session = JSON.parse(saved); setToken(session.token); setUser(session.user); setDepartment(session.user.department === "ALL" ? "BCA" : session.user.department); await loadBoard(session.token, session.user, session.user.department === "ALL" ? "BCA" : session.user.department); } } catch {} finally { setLoading(false); } })(); }, []);
  useEffect(() => {
    if (!token || !user) return undefined;
    const socket = io(SOCKET, { auth: { token }, transports: ["websocket", "polling"] });
    socket.on("connect", () => socket.emit("department:join", department));
    socket.on("task:created", ({ task }) => { if (taskVisibleTo(task, user, department)) setTasks((old) => [task, ...old.filter((x) => x._id !== task._id)]); });
    socket.on("task:updated", ({ task }) => setTasks((old) => taskVisibleTo(task, user, department) ? old.map((x) => x._id === task._id ? task : x) : old.filter((x) => x._id !== task._id)));
    socket.on("task:deleted", ({ id }) => setTasks((old) => old.filter((x) => x._id !== id)));
    socket.on("members:changed", ({ department: changedDepartment }) => { if (changedDepartment === department && ASSIGNABLE_ROLES[user.role]) call(`/tasks/members?department=${department}`).then(({ users }) => setMembers(users)).catch(() => {}); });
    return () => socket.disconnect();
  }, [token, user, department]);

  async function submitAuth() {
    setLoading(true);
    try {
      if (mode === "register") { const result = await call("/auth/register", { method: "POST", body: JSON.stringify(form) }, null); Alert.alert("Request sent", result.message); setMode("login"); }
      else { const result = await call("/auth/login", { method: "POST", body: JSON.stringify({ email: form.email, password: form.password }) }, null); const expectedRole = adminMode ? "admin" : form.role; if (result.user.role !== expectedRole) throw new Error(adminMode ? "Use regular sign-in for this account." : `This account is registered as ${result.user.role}. Select that account type.`); await AsyncStorage.setItem("jss-session", JSON.stringify(result)); setToken(result.token); setUser(result.user); const dept = result.user.department === "ALL" ? "BCA" : result.user.department; setDepartment(dept); await loadBoard(result.token, result.user, dept); }
    } catch (error) { Alert.alert("JSS Workplace", error.message); } finally { setLoading(false); }
  }
  async function logout() { await AsyncStorage.removeItem("jss-session"); setToken(null); setUser(null); setTasks([]); }
  async function move(task, status) {
    setTasks((old) => old.map((t) => t._id === task._id ? { ...t, status } : t));
    try { const result = await call(`/tasks/${task._id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }); setTasks((old) => old.map((t) => t._id === task._id ? result.task : t)); }
    catch (error) { Alert.alert("Could not move task", error.message); loadBoard(); }
  }
  async function createTask() {
    try { const result = await call("/tasks", { method: "POST", body: JSON.stringify({ title, description, department, assigneeRole, assignees: assigneeId ? [assigneeId] : [] }) }); setTasks((old) => [result.task, ...old]); setTitle(""); setDescription(""); setAssigneeId(""); }
    catch (error) { Alert.alert("Could not create task", error.message); }
  }
  async function approve(item, status) {
    try { await call(`/admin/users/${item._id}/approval`, { method: "PATCH", body: JSON.stringify({ status }) }); setPending((old) => old.filter((x) => x._id !== item._id)); }
    catch (error) { Alert.alert("Approval failed", error.message); }
  }

  if (loading && !token) return <View style={styles.center}><ActivityIndicator color="#f47721" /></View>;
  if (!token || !user) return <View style={styles.auth}><StatusBar barStyle="light-content" backgroundColor="#10263b" /><Image source={require("./assets/jss-logo.png")} style={styles.logo} /><Text style={styles.appName}>JSS Workplace</Text><Text style={styles.university}>Science and Technology University</Text><Text style={styles.authTitle}>{mode === "login" ? adminMode ? "Admin sign in" : "Sign in" : "Request an account"}</Text>
    {mode === "login" && !adminMode && <View style={styles.chips}>{[["student", "Student"], ["faculty", "Faculty"], ["hod", "HOD"]].map(([role, label]) => <Chip key={role} label={label} selected={form.role === role} onPress={() => setForm({ ...form, role })} />)}</View>}
    {mode === "register" && <TextInput style={styles.input} placeholder="Full name" placeholderTextColor="#91a0ae" value={form.name} onChangeText={(name) => setForm({ ...form, name })} />}
    <TextInput style={styles.input} placeholder="University email" placeholderTextColor="#91a0ae" autoCapitalize="none" keyboardType="email-address" value={form.email} onChangeText={(email) => setForm({ ...form, email })} />
    <TextInput style={styles.input} placeholder="Password (10+ characters)" placeholderTextColor="#91a0ae" secureTextEntry value={form.password} onChangeText={(password) => setForm({ ...form, password })} />
    {mode === "register" && <><View style={styles.chips}>{DEPARTMENTS.map((d) => <Chip key={d} label={d} selected={form.department === d} onPress={() => setForm({ ...form, department: d })} />)}</View><View style={styles.chips}><Chip label="Student" selected={form.role === "student"} onPress={() => setForm({ ...form, role: "student" })} /><Chip label="Faculty" selected={form.role === "faculty"} onPress={() => setForm({ ...form, role: "faculty" })} /><Chip label="HOD" selected={form.role === "hod"} onPress={() => setForm({ ...form, role: "hod" })} /></View></>}
    <Pressable style={styles.primary} onPress={submitAuth}><Text style={styles.primaryText}>{mode === "login" ? adminMode ? "Admin sign in" : "Sign in" : "Request access"}</Text></Pressable>
    {mode === "login" && <Pressable onPress={() => setAdminMode((old) => !old)}><Text style={styles.link}>{adminMode ? "← Regular sign in" : "Admin sign in"}</Text></Pressable>}
    <Pressable onPress={() => { setMode(mode === "login" ? "register" : "login"); setAdminMode(false); }}><Text style={styles.link}>{mode === "login" ? "New here? Request access" : "Already approved? Sign in"}</Text></Pressable><Text style={styles.footnote}>Student, Faculty, and HOD accounts require administrator approval.</Text></View>;

  const isAdmin = user.role === "admin"; const canManage = ["admin", "faculty", "hod"].includes(user.role);
  return <View style={styles.screen}><StatusBar barStyle="light-content" backgroundColor="#10263b" /><View style={styles.header}><View><Text style={styles.headerBrand}>JSS Workplace</Text><Text style={styles.headerSub}>{user.name} · {user.role}</Text></View><Pressable onPress={logout}><Text style={styles.logout}>Sign out</Text></Pressable></View>
    {isAdmin && <View style={styles.deptPicker}><Text style={styles.deptLabel}>DEPARTMENT</Text><View style={styles.chips}>{DEPARTMENTS.map((d) => <Chip key={d} label={d} selected={department === d} onPress={() => { setDepartment(d); loadBoard(token, user, d); }} />)}</View></View>}
    <ScrollView contentContainerStyle={styles.content}>
      {isAdmin && <View style={styles.section}><Text style={styles.sectionTitle}>Account approvals · {pending.length}</Text>{pending.map((item) => <View style={styles.approval} key={item._id}><View style={{ flex: 1 }}><Text style={styles.taskTitle}>{item.name}</Text><Text style={styles.meta}>{item.email} · {item.department} · {item.role}</Text></View><Pressable onPress={() => approve(item, "approved")}><Text style={styles.approve}>Approve</Text></Pressable><Pressable onPress={() => approve(item, "rejected")}><Text style={styles.reject}>×</Text></Pressable></View>)}</View>}
      {canManage && <View style={styles.section}><Text style={styles.sectionTitle}>Create task</Text><TextInput style={styles.inputLight} placeholder="Task title" value={title} onChangeText={setTitle} /><TextInput style={styles.inputLight} placeholder="Description" value={description} onChangeText={setDescription} /><Text style={styles.meta}>ASSIGN TO ACCOUNT TYPE</Text><View style={styles.chips}>{(ASSIGNABLE_ROLES[user.role] || []).map((role) => <Chip key={role} label={role === "hod" ? "HOD" : role[0].toUpperCase() + role.slice(1)} selected={assigneeRole === role} onPress={() => { setAssigneeRole(role); setAssigneeId(""); }} />)}</View><Text style={styles.meta}>CHOOSE A PERSON · {assigneeRole.toUpperCase()}</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}><Chip label="Unassigned" selected={!assigneeId} onPress={() => setAssigneeId("")} />{members.filter((member) => member.role === assigneeRole).map((member) => <Chip key={member._id} label={member.name} selected={assigneeId === member._id} onPress={() => setAssigneeId(member._id)} />)}</ScrollView><Pressable style={styles.primaryCompact} onPress={createTask}><Text style={styles.primaryText}>Add task to {department}</Text></Pressable></View>}
      {STATUSES.map((status) => {
        const columnTasks = tasks.filter((task) => task.status === status);
        return (
          <View style={styles.section} key={status}>
            <View style={styles.sectionHead}><Text style={styles.sectionTitle}>{status}</Text><Text style={styles.count}>{columnTasks.length}</Text></View>
            {columnTasks.length === 0 ? <Text style={styles.empty}>No tasks</Text> : columnTasks.map((task) => (
              <View style={styles.task} key={task._id}>
                <Text style={styles.taskTitle}>{task.title}</Text>
                {!!task.description && <Text style={styles.taskDescription}>{task.description}</Text>}
                <Text style={styles.meta}>{task.department} · {task.priority} priority</Text>
                <Text style={styles.meta}>{task.assignees?.map((a) => a.name).join(", ") || "Unassigned"}</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                  {STATUSES.map((next) => <Chip key={next} label={next} selected={next === status} onPress={() => next !== status && move(task, next)} />)}
                </ScrollView>
              </View>
            ))}
          </View>
        );
      })}
    </ScrollView>
  </View>;
}

function Chip({ label, selected, onPress }) { return <Pressable onPress={onPress} style={[styles.chip, selected && styles.chipSelected]}><Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text></Pressable>; }

const styles = StyleSheet.create({ center: { flex: 1, alignItems: "center", justifyContent: "center" }, auth: { flex: 1, backgroundColor: "#10263b", justifyContent: "center", padding: 26 }, logo: { width: 74, height: 74, alignSelf: "center", borderRadius: 40, backgroundColor: "white", marginBottom: 15 }, appName: { color: "white", fontSize: 25, fontWeight: "800", textAlign: "center" }, university: { color: "#b8c7d4", textAlign: "center", marginTop: 4, marginBottom: 32 }, authTitle: { color: "white", fontSize: 20, fontWeight: "700", marginBottom: 15 }, input: { backgroundColor: "white", borderRadius: 10, paddingHorizontal: 14, paddingVertical: 13, marginVertical: 6, color: "#172b42" }, inputLight: { backgroundColor: "#f5f7f9", borderRadius: 9, paddingHorizontal: 12, paddingVertical: 11, marginVertical: 5, color: "#172b42" }, primary: { backgroundColor: "#f47721", borderRadius: 10, padding: 14, alignItems: "center", marginTop: 10 }, primaryCompact: { backgroundColor: "#f47721", borderRadius: 8, padding: 12, alignItems: "center", marginTop: 8 }, primaryText: { color: "white", fontWeight: "800" }, link: { color: "#ffad72", textAlign: "center", padding: 16, fontWeight: "700" }, footnote: { color: "#9cabb8", textAlign: "center", fontSize: 11 }, screen: { flex: 1, backgroundColor: "#f3f5f7" }, header: { backgroundColor: "#10263b", paddingHorizontal: 20, paddingVertical: 17, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, headerBrand: { color: "white", fontSize: 18, fontWeight: "800" }, headerSub: { color: "#b7c5d2", fontSize: 11, marginTop: 3, textTransform: "capitalize" }, logout: { color: "#ffae75", fontWeight: "700" }, deptPicker: { backgroundColor: "white", paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#e5e9ed" }, deptLabel: { color: "#7f8d9b", fontSize: 9, fontWeight: "800", letterSpacing: 1.2 }, content: { padding: 14, paddingBottom: 40 }, section: { backgroundColor: "white", borderRadius: 12, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: "#e4e9ef" }, sectionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, sectionTitle: { color: "#17324d", fontSize: 15, fontWeight: "800", marginBottom: 10 }, count: { backgroundColor: "#fff0e4", color: "#d15d12", overflow: "hidden", borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3, fontSize: 11, fontWeight: "800" }, empty: { color: "#95a1ad", fontSize: 12, paddingVertical: 8 }, task: { borderWidth: 1, borderColor: "#e8edf1", borderRadius: 9, padding: 11, marginTop: 8 }, taskRow: { flexDirection: "row", justifyContent: "space-between" }, taskTitle: { color: "#233b52", fontWeight: "800", fontSize: 13, marginTop: 6 }, meta: { color: "#8190a0", fontSize: 10, marginTop: 4 }, priority: { color: "#c5751c", fontSize: 9, fontWeight: "800", textTransform: "uppercase" }, chips: { flexDirection: "row", gap: 6, marginTop: 9 }, chip: { backgroundColor: "#f1f4f6", paddingVertical: 6, paddingHorizontal: 9, borderRadius: 20, marginRight: 5 }, chipSelected: { backgroundColor: "#fff0e4" }, chipText: { color: "#738294", fontSize: 9, fontWeight: "700" }, chipTextSelected: { color: "#d35f16" }, approval: { flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 8, borderTopWidth: 1, borderColor: "#edf0f3" }, approve: { color: "#d95d0b", fontWeight: "800", fontSize: 11 }, reject: { color: "#a34d45", fontSize: 20, paddingHorizontal: 5 } });
