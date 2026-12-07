(function () {
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const get = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const ses = get("tm_session", null);
if (!ses) { location.replace("login.html"); return; }

const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const hash = async s => { try { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join(""); } catch (e) { return s; } };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const K = { usuarios: "tm_users", materias: "tm_materias", horarios: "tm_horarios", reservas: "tm_reservas", sesiones: "tm_sesiones", evaluaciones: "tm_evaluaciones", avisos: "tm_avisos" };
const D = n => get(K[n], []), W = (n, v) => put(K[n], v);

// ===== Reglas del sistema =====
const CUPO = 40, H_MIN = "07:00", H_MAX = "22:00";
// Códigos predeterminados por materia (si la materia no está aquí se genera: 3 letras + número)
const CAT = { "Cálculo I": "MAT101", "Álgebra Lineal": "MAT102", "Bioestadística": "EST201", "Estadística": "EST101", "Programación Web": "INF301", "Base de Datos": "INF302", "Física I": "FIS101", "Química General": "QUI101", "Inglés IV": "ING401" };
// Calificar tutoría: reglas del formulario (Módulo 4)
const RE_PUNTAJE = /^[1-5](\s|$|·)/, RE_TEXTO_VALIDO = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9\s.,;:¿?¡!()\-_"'%+\/]+$/, RE_TRES_LETRAS = /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ].*[A-Za-zÁÉÍÓÚÜÑáéíóúüñ].*[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/, RE_REPETIDO = /(.)\1{4,}/;
const COM_MIN = 10, COM_MIN_BAJO = 30, COM_MAX = 300, PUNTAJE_BAJO = 2;
// Materia (Módulo 5): reglas
const RE_CODIGO = /^[A-Z]{3}[0-9]{3}$/, RE_NOMBRE_MAT = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9][A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 .\-]*$/;
const MAT_NOM_MIN = 3, MAT_NOM_MAX = 40, MAT_DESC_MIN = 10, MAT_DESC_MAX = 150;
// Aviso (Módulo 5): reglas
const AV_MIN = 10, AV_MAX = 200, RE_MAYUS = /[A-ZÁÉÍÓÚÑ]{6,}/, RE_DOS_PALABRAS = /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9]+\s+[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9]+/;
function marcar(sec, campo, msg) {
  const f = $("#" + sec + " [data-f=" + campo + "]"); if (!f) return msg;
  f.classList.add("bad");
  let e = f.parentElement.querySelector(".err"); if (!e) { e = document.createElement("small"); e.className = "err"; f.parentElement.appendChild(e); }
  e.textContent = msg; return msg;
}
function limpiarErr(sec) { $$("#" + sec + " .bad").forEach(x => x.classList.remove("bad")); $$("#" + sec + " .err").forEach(x => x.remove()); }
const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

if (localStorage.getItem(K.materias) === null) W("materias", [
  { id: uid(), codigo: "MAT101", nombre: "Cálculo I", descripcion: "Límites, derivadas e integrales" },
  { id: uid(), codigo: "EST201", nombre: "Bioestadística", descripcion: "Estadística aplicada a la salud" },
  { id: uid(), codigo: "INF301", nombre: "Programación Web", descripcion: "HTML, CSS y bases de JS" }]);
// Las reservas ya no necesitan aprobación del docente
{ const rs = D("reservas"); if (rs.some(r => r.estado === "Pendiente")) { rs.forEach(r => { if (r.estado === "Pendiente") r.estado = "Confirmada"; }); W("reservas", rs); } }

const hoy = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const ahora = () => { const d = new Date(); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
const fd = f => f ? f.split("-").reverse().join("/") : "";
const role = ses.role, isAdm = role === "Administrador", isDoc = role === "Docente", isEst = role === "Estudiante";
const rid = (n, r) => n === "usuarios" ? r.email : r.id;

function toast(t) { const e = $("#toast"); e.textContent = t; e.classList.add("on"); clearTimeout(window._t); window._t = setTimeout(() => e.classList.remove("on"), 2600); }

// ===== Permisos y menú por rol =====
const FORMS = { perfil: "usuarios", "sesion-nueva": "sesiones", "evaluacion-nueva": "evaluaciones", "materia-nueva": "materias" };
const FORMROLE = { perfil: "Administrador", "materia-nueva": "Administrador", "sesion-nueva": "Docente", "evaluacion-nueva": "Estudiante" };
const ALLOW = isEst ? ["dashboard", "horarios", "reservas", "seguimiento", "evaluaciones", "notificaciones"]
  : isDoc ? ["dashboard", "horarios", "reservas", "sesiones", "seguimiento", "evaluaciones", "materias", "notificaciones"]
  : ["dashboard", "usuarios", "horarios", "reservas", "sesiones", "seguimiento", "evaluaciones", "materias", "notificaciones"];
const PAGE = (document.querySelector(".pg") || {}).id || "dashboard";
if (!ALLOW.includes(FORMS[PAGE] || PAGE) || (FORMROLE[PAGE] && FORMROLE[PAGE] !== role)) { location.replace("dashboard.html"); return; }

// ===== Datos de apoyo =====
const usr = () => D("usuarios");
const me = () => usr().find(u => u.email === ses.email) || {};
const myMats = () => me().materias || [];
const mine = r => r.docenteEmail ? r.docenteEmail === ses.email : r.docente === ses.name;
const ofMe = r => r.estudianteEmail ? r.estudianteEmail === ses.email : r.estudiante === ses.name;
const act = r => r.estado !== "Cancelada";
const inMat = m => new Set(D("reservas").filter(r => act(r) && r.materia === m).map(r => r.email)).size;
// Estudiantes inscritos con este docente (opcionalmente en una materia)
const students = mat => { const m = new Map(); D("reservas").filter(r => act(r) && mine(r) && (!mat || r.materia === mat)).forEach(r => m.set(r.email, { name: r.estudiante, email: r.email })); return [...m.values()]; };

function scoped(n) {
  let l = D(n);
  if (n === "horarios") l = isDoc ? l.filter(mine) : isEst ? l.filter(h => h.fecha >= hoy) : l;
  else if (n === "reservas") l = isEst ? l.filter(r => r.email === ses.email) : isDoc ? l.filter(mine) : l;
  else if (n === "sesiones") l = isDoc ? l.filter(mine) : isEst ? l.filter(ofMe) : l;
  else if (n === "evaluaciones") l = isEst ? l.filter(r => r.email === ses.email) : isDoc ? l.filter(mine) : l;
  else if (n === "materias" && isDoc) l = l.filter(m => myMats().includes(m.nombre));
  return l;
}

// Código de materia predeterminado
function codeFor(nombre, skipId) {
  const k = norm(nombre); if (!k) return "";
  for (const c in CAT) if (norm(c) === k) return CAT[c];
  const l = D("materias").filter(m => m.id !== skipId), f = l.find(m => norm(m.nombre) === k);
  if (f) return f.codigo;
  const pre = (k.replace(/[^a-z ]/g, "").split(" ").filter(Boolean)[0] || "MAT").slice(0, 3).toUpperCase().padEnd(3, "X"), used = new Set(l.map(m => m.codigo));
  let n = 101; while (used.has(pre + n)) n++;
  return pre + n;
}

// ===== Tablas =====
const tag = (t, p) => `<span class="tag${p ? " p" : ""}">${esc(t)}</span>`;
const hm = r => fd(r.fecha) + " · " + r.hora;
const E = {
  usuarios: { list: "usuarios", form: "perfil", rows: r => [esc(r.name), esc(r.email), esc(r.role), esc(r.role === "Docente" ? ((r.materias || []).join(", ") || "Sin materias") : "—"), tag(r.estado || "Activo", r.estado === "Inactivo")] },
  materias: { list: "materias", form: "materia-nueva", rows: r => [esc(r.codigo), esc(r.nombre), esc(r.descripcion)] },
  horarios: { list: "horarios", form: "horarios", rows: r => [esc(r.docente), esc(r.materia), fd(r.fecha), esc(r.hora), tag(inMat(r.materia) + "/" + CUPO, inMat(r.materia) >= CUPO)] },
  reservas: { list: "reservas", rows: r => [esc(r.materia), esc(r.docente), hm(r), esc(r.estudiante), tag(r.estado, r.estado !== "Confirmada")] },
  sesiones: { list: "sesiones", form: "sesion-nueva", rows: r => [fd(r.fecha), esc(r.materia), esc(r.estudiante), tag(r.asistencia, r.asistencia === "Faltó")] },
  evaluaciones: { list: "evaluaciones", form: "evaluacion-nueva", rows: r => [esc(r.tutoria), esc(r.docente || "—"), esc(r.autor), "⭐".repeat(r.puntaje), esc(r.comentario), esc(r.respuesta || "—")] }
};
const bt = (a, n, i, ic, t, c = "") => `<button type="button" class="act ${c}" data-a="${a}" data-n="${n}" data-i="${esc(i)}" title="${t}">${ic}</button>`;
function acts(n, r) {
  const i = rid(n, r), B = (a, ic, t, c) => bt(a, n, i, ic, t, c);
  const ED = () => B("edit", "✏️", "Editar") + B("del", "🗑", "Eliminar", "del");
  let h = B("view", "👁", "Ver");
  if ((n === "usuarios" || n === "materias") && isAdm) h += ED();
  else if (n === "horarios") { if (isEst) h += B("res", "🔖", "Reservar"); else if (isDoc && mine(r)) h += ED(); }
  else if (n === "reservas") { if (act(r) && (isEst ? r.email === ses.email : isDoc && mine(r))) h += B("canc", "✖️", "Cancelar"); }
  else if (n === "sesiones") { if (isDoc && mine(r)) h += ED(); }
  else if (n === "evaluaciones") {
    if (isEst && r.email === ses.email) h += ED();
    if (isDoc && mine(r)) h += B("resp", "💬", "Responder comentario");
    if (isAdm) h += B("del", "🗑", "Eliminar", "del");
  }
  return h;
}
const empty = c => `<tr><td colspan="${c}" style="text-align:center;opacity:.6">Aún no hay registros</td></tr>`;

// ===== Selects dinámicos =====
function fillV(s, items) { const v = s.value; s.innerHTML = items.map(([a, t]) => `<option value="${esc(a)}">${esc(t)}</option>`).join(""); if (items.some(x => x[0] === v)) s.value = v; }
const fill = (s, a) => fillV(s, a.map(x => [x, x]));
// Evaluaciones: solo materias a las que el estudiante asistió, con el nombre de su docente
function tutorias() {
  const m = new Map();
  D("sesiones").filter(x => ofMe(x) && x.asistencia === "Asistió").forEach(x => m.set(x.materia + "|" + (x.docenteEmail || ""), [x.materia + "|" + (x.docenteEmail || ""), x.materia + " — " + (x.docente || "Docente")]));
  return [...m.values()];
}
// Registrar sesión: la fecha sale de los horarios del docente para la materia elegida
function depSes() {
  if (!$("#sesion-nueva")) return;
  const mat = $("#sesion-nueva [data-f=materia]").value;
  const hs = D("horarios").filter(h => mine(h) && h.materia === mat).sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
  fillV($("#sesion-nueva [data-f=fecha]"), hs.map(h => [h.id, hm(h)]));
  fill($("#sesion-nueva [data-f=estudiante]"), students(mat).map(s => s.name));
}
function selects() {
  const all = D("materias").map(x => x.nombre), m = isDoc ? all.filter(n => myMats().includes(n)) : all;
  $$("[data-f=materia]").forEach(s => fill(s, m));
  depSes();
  $$("[data-f=tutoria]").forEach(s => fillV(s, tutorias()));
  const dm = $("#docMats");
  if (dm) { const sel = new Set($$("#docMats input:checked").map(c => c.value)); dm.innerHTML = D("materias").map(x => `<label><input type="checkbox" value="${esc(x.nombre)}"${sel.has(x.nombre) ? " checked" : ""}> ${esc(x.nombre)}</label>`).join("") || "<small>Primero crea materias.</small>"; }
  const ds = $("#send-card [data-f=destinatario]");
  if (ds && isDoc) fill(ds, ["Mis estudiantes", ...myMats().map(x => "Estudiantes de " + x)]);
}

// ===== Avance, avisos, panel =====
function prog(est, doc) {
  const m = {};
  D("sesiones").filter(s => (!est || s.estudiante === est) && (!doc || s.docenteEmail === doc)).forEach(s => { const x = m[s.materia] || (m[s.materia] = [0, 0]); x[1]++; if (s.asistencia !== "Faltó") x[0]++; });
  return Object.entries(m).map(([k, v]) => [k, Math.round(v[0] * 100 / v[1])]);
}
const bars = a => a.length ? a.map(([k, p]) => `<div class="prog"><div><span>${esc(k)}</span><b>${p}%</b></div><div class="bar"><i style="width:${p}%"></i></div></div>`).join("") : '<p style="opacity:.6">Sin sesiones registradas todavía.</p>';
// Quién ve cada aviso: el administrador ve todo; el resto solo lo dirigido a su cuenta
// (los estudiantes: avisos de sus docentes, respuestas a sus comentarios y avisos del administrador)
const vis = a => isAdm || (a.manual && a.fromEmail === ses.email) || (a.to ? a.to.includes(ses.email) : isEst ? (a.from === "Administrador" && (a.para === "Todos" || a.para === role)) : (a.para === "Todos" || a.para === role));
const aviso = (t, d, p, to, manual) => { const l = D("avisos"); l.unshift({ id: uid(), t, d, para: p || "Todos", to: to || null, manual: !!manual, from: role, fromEmail: ses.email, read: [ses.email] }); W("avisos", l.slice(0, 100)); };
const note = a => `<div class="note"><span class="dot${a.read.includes(ses.email) ? " c" : ""}"></span><div><b>${esc(a.t)}</b><small>${esc(a.d)}</small></div></div>`;
function bell() {
  const n = D("avisos").filter(a => vis(a) && !a.read.includes(ses.email)).length;
  $$(".bell").forEach(b => { b.textContent = n; b.hidden = !n; });
}
function mark() {
  const l = D("avisos"); let ch = 0;
  l.forEach(a => { if (vis(a) && !a.read.includes(ses.email)) { a.read.push(ses.email); ch = 1; } });
  if (ch) W("avisos", l); bell();
}
function render() {
  for (const n in E) {
    const tb = $("#tb-" + n); if (!tb) continue;
    const l = scoped(n);
    if (n === "horarios" || n === "reservas") l.sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
    if (n === "sesiones") l.sort((a, b) => b.fecha.localeCompare(a.fecha));
    tb.innerHTML = l.length ? l.map(r => "<tr>" + E[n].rows(r).map(c => "<td>" + c + "</td>").join("") + "<td>" + acts(n, r) + "</td></tr>").join("") : empty(tb.closest("table").querySelectorAll("th").length);
  }
  selects();
  // panel (cada elemento existe solo en su página)
  const set = (q, f) => { const e = $(q); if (e) f(e); };
  const lab = (q, t) => { const p = $(q).previousElementSibling; if (p) p.textContent = t; };
  const R = scoped("reservas"), S = scoped("sesiones"), V = scoped("evaluaciones");
  set("#st1", e => {
    e.textContent = R.filter(r => act(r) && r.fecha === hoy).length;
    $("#sp1").textContent = R.filter(r => act(r) && r.fecha >= hoy).length + " próximas";
    if (isAdm) { lab("#st2", "Estudiantes activos"); $("#st2").textContent = usr().filter(u => u.role === "Estudiante" && u.estado !== "Inactivo").length; $("#sp2").textContent = usr().filter(u => u.role === "Docente").length + " docentes"; }
    else if (isDoc) { lab("#st2", "Mis estudiantes"); $("#st2").textContent = students().length; $("#sp2").textContent = "inscritos"; }
    else { lab("#st2", "Mis materias"); $("#st2").textContent = new Set(R.filter(act).map(r => r.materia)).size; $("#sp2").textContent = "reservadas"; }
    $("#st3").textContent = S.length; $("#sp3").textContent = "en total";
    $("#st4").textContent = V.length ? (V.reduce((a, x) => a + x.puntaje, 0) / V.length).toFixed(1) : "—";
    $("#sp4").textContent = V.length + " evaluaciones";
  });
  set("#tb-dashboard", e => {
    const up = R.filter(r => act(r) && r.fecha >= hoy).sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora)).slice(0, 5);
    e.innerHTML = up.length ? up.map(r => `<tr><td>${esc(r.materia)}</td><td>${esc(r.docente)}</td><td>${hm(r)}</td><td>${tag(r.estado, r.estado !== "Confirmada")}</td></tr>`).join("") : empty(4);
  });
  set("#dash-prog", e => { e.innerHTML = bars(isEst ? prog(ses.name) : isDoc ? prog(null, ses.email) : prog()); });
  const av = D("avisos").filter(vis);
  set("#dash-avisos", e => { e.innerHTML = av.slice(0, 2).map(note).join("") || '<p style="opacity:.6">Sin avisos.</p>'; });
  set("#av-list", e => { e.innerHTML = av.map(note).join("") || '<p style="opacity:.6">Sin avisos.</p>'; });
  set("#seg-box", e => {
    const names = isEst ? [ses.name] : isDoc ? [...new Set([...students().map(s => s.name), ...S.map(x => x.estudiante)])] : usr().filter(u => u.role === "Estudiante").map(u => u.name);
    e.innerHTML = names.length ? names.map(n => `<div class="card"><h3 class="t">${esc(n)}</h3>${bars(prog(n, isDoc ? ses.email : null))}</div>`).join("") : '<div class="card"><p>No hay estudiantes para mostrar.</p></div>';
  });
  bell();
}

// ===== Formularios =====
const ed = {};
const vals = sec => { const o = {}; $$("#" + sec + " [data-f]").forEach(i => o[i.dataset.f] = i.value.trim()); return o; };
const syncRol = () => { const r = $("#perfil [data-f=rol]"), b = $("#docBox"); if (r && b) b.hidden = r.value !== "Docente"; };
const codeUI = () => {
  const n = $("#materia-nueva [data-f=nombre]"), c = $("#materia-nueva [data-f=codigo]"); if (!n || !c) return;
  const cur = D("materias").find(m => m.id === ed.materias);
  c.value = cur && norm(cur.nombre) === norm(n.value) ? cur.codigo : codeFor(n.value, cur && cur.id);
};
const clearF = sec => {
  $$("#" + sec + " [data-f]").forEach(i => { if (i.tagName === "SELECT") i.selectedIndex = 0; else i.value = ""; });
  $$("#" + sec + " #docMats input").forEach(c => { c.checked = false; });
  syncRol(); depSes();
};
const setF = (sec, o) => $$("#" + sec + " [data-f]").forEach(i => {
  let v = o[i.dataset.f]; v = v == null ? "" : String(v);
  if (i.tagName === "SELECT") { const op = [...i.options].find(x => x.text === v || x.text.startsWith(v + " ")); if (op) i.value = op.value; else if (v) { i.add(new Option(v)); i.value = v; } }
  else i.value = v;
});
const L = {
  usuarios: r => ({ nombres: r.nombres || r.name, apellidos: r.apellidos || "", correo: r.email, rol: r.role, estado: r.estado || "Activo", pass: "" }),
  evaluaciones: r => ({ tutoria: r.tutoria + " — " + (r.docente || "Docente"), puntaje: r.puntaje, comentario: r.comentario }),
  sesiones: r => ({ materia: r.materia, fecha: hm(r), estudiante: r.estudiante, asistencia: r.asistencia, temas: r.temas, observaciones: r.observaciones })
};
function loadForm(f, n, r) {
  const o = L[n] ? L[n](r) : r;
  if (f === "sesion-nueva") { setF(f, { materia: o.materia }); depSes(); }
  setF(f, o);
  if (f === "perfil") { $$("#docMats input").forEach(c => { c.checked = (r.materias || []).includes(c.value); }); syncRol(); }
  if (f === "materia-nueva") codeUI();
}

const SV = {
  async usuarios(v) {
    if (!v.nombres || !v.correo) return "Completa nombres y correo.";
    const em = v.correo.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) return "Escribe un correo válido.";
    const u = D("usuarios"), i = u.findIndex(x => x.email === ed.usuarios);
    if (u.some((x, j) => x.email === em && j !== i)) return "Ese correo ya está registrado.";
    if ((i < 0 || v.pass) && v.pass.length < 6) return "La contraseña debe tener al menos 6 caracteres.";
    const mats = v.rol === "Docente" ? $$("#docMats input:checked").map(c => c.value) : [];
    if (v.rol === "Docente" && !mats.length) return "Asigna al menos una materia al docente.";
    const r = { name: (v.nombres + " " + v.apellidos).trim(), nombres: v.nombres, apellidos: v.apellidos, email: em, role: v.rol, estado: v.estado, materias: mats, pass: v.pass ? await hash(v.pass) : u[i].pass };
    if (i < 0) u.push(r); else u[i] = r;
    W("usuarios", u);
    if (ed.usuarios === ses.email) { ses.name = r.name; ses.email = r.email; ses.role = r.role; put("tm_session", ses); }
  },
  materias(v) {
    const sec = "materia-nueva"; limpiarErr(sec);
    const n = (v.nombre || "").replace(/\s+/g, " ").trim(), d = (v.descripcion || "").replace(/\s+/g, " ").trim();
    // V1-V2: nombre obligatorio, con longitud y caracteres válidos
    if (!n) return marcar(sec, "nombre", "Nombre: es obligatorio.");
    if (n.length < MAT_NOM_MIN || n.length > MAT_NOM_MAX) return marcar(sec, "nombre", `Nombre: debe tener de ${MAT_NOM_MIN} a ${MAT_NOM_MAX} caracteres (tienes ${n.length}).`);
    if (!RE_NOMBRE_MAT.test(n)) return marcar(sec, "nombre", "Nombre: solo letras, números, espacios, punto y guion.");
    // V3-V4: descripción obligatoria, con longitud y caracteres válidos
    if (!d) return marcar(sec, "descripcion", "Descripción: es obligatoria.");
    if (d.length < MAT_DESC_MIN || d.length > MAT_DESC_MAX) return marcar(sec, "descripcion", `Descripción: debe tener de ${MAT_DESC_MIN} a ${MAT_DESC_MAX} caracteres (tienes ${d.length}).`);
    if (!RE_TEXTO_VALIDO.test(d)) return marcar(sec, "descripcion", "Descripción: contiene caracteres no permitidos (< > { } @ $ o emojis).");
    v = { ...v, nombre: n, descripcion: d };
    const l = D("materias"), i = l.findIndex(x => x.id === ed.materias), cur = i >= 0 ? l[i] : null;
    const codigo = cur && norm(cur.nombre) === norm(v.nombre) ? cur.codigo : codeFor(v.nombre, cur && cur.id);
    // V5: el código asignado debe tener formato AAA999
    if (!RE_CODIGO.test(codigo)) return marcar(sec, "nombre", "Código: el código generado no tiene el formato AAA999; usa un nombre que empiece con letras.");
    // V6: sin duplicados (nombre o código)
    if (l.some((x, j) => j !== i && norm(x.nombre) === norm(v.nombre))) return marcar(sec, "nombre", "Nombre: ya existe una materia con ese nombre.");
    if (l.some((x, j) => j !== i && x.codigo.toLowerCase() === codigo.toLowerCase())) return marcar(sec, "nombre", "Código: ya existe una materia con el código " + codigo + ".");
    if (cur && cur.nombre !== v.nombre) { // propagar el cambio de nombre
      const ren = o => { if (o.materia === cur.nombre) o.materia = v.nombre; };
      ["horarios", "reservas", "sesiones"].forEach(n => { const a = D(n); a.forEach(ren); W(n, a); });
      const ev = D("evaluaciones"); ev.forEach(x => { if (x.tutoria === cur.nombre) x.tutoria = v.nombre; }); W("evaluaciones", ev);
      const us = usr(); us.forEach(x => { if (x.materias) x.materias = x.materias.map(m => m === cur.nombre ? v.nombre : m); }); W("usuarios", us);
    }
    const r = { nombre: v.nombre, descripcion: v.descripcion, codigo };
    if (i < 0) l.push({ id: uid(), ...r }); else l[i] = { ...l[i], ...r };
    W("materias", l);
  },
  horarios(v) {
    if (!myMats().length) return "El administrador aún no te asignó materias.";
    if (!v.materia || !v.fecha || !v.hora) return "Completa materia, fecha y hora.";
    if (!myMats().includes(v.materia)) return "Esa materia no está asignada a tu cuenta.";
    if (v.hora < H_MIN || v.hora > H_MAX) return "La hora debe estar entre las 7:00 AM y las 10:00 PM.";
    const l = D("horarios"), i = l.findIndex(x => x.id === ed.horarios);
    const cambio = i < 0 || l[i].fecha !== v.fecha || l[i].hora !== v.hora;
    if (cambio && v.fecha < hoy) return "La fecha no puede ser anterior a hoy.";
    if (cambio && v.fecha === hoy && v.hora <= ahora()) return "Esa hora ya pasó. Elige una hora posterior a la actual.";
    if (l.some((x, j) => j !== i && x.docenteEmail === ses.email && x.fecha === v.fecha && x.hora === v.hora)) return "Ya publicaste un horario en esa fecha y hora.";
    if (i < 0) l.push({ id: uid(), docente: ses.name, docenteEmail: ses.email, ...v });
    else l[i] = { ...l[i], ...v };
    W("horarios", l);
  },
  sesiones(v) {
    if (!v.materia) return "Elige la materia.";
    if (!v.fecha) return "Esa materia no tiene horarios publicados: publícalo primero en Horarios.";
    if (!v.estudiante) return "No hay estudiantes inscritos en esa materia.";
    const l = D("sesiones"), i = l.findIndex(x => x.id === ed.sesiones), h = D("horarios").find(x => x.id === v.fecha), old = i >= 0 ? l[i] : null;
    if (!h && !old) return "Elige un horario válido.";
    const em = (students(v.materia).find(s => s.name === v.estudiante) || {}).email || (old && old.estudianteEmail) || "";
    const r = { fecha: h ? h.fecha : old.fecha, hora: h ? h.hora : old.hora, hid: h ? h.id : old.hid, materia: v.materia, estudiante: v.estudiante, estudianteEmail: em, asistencia: v.asistencia, temas: v.temas, observaciones: v.observaciones, docente: ses.name, docenteEmail: ses.email };
    if (l.some((x, j) => j !== i && x.hid === r.hid && x.estudiante === r.estudiante)) return "Ya registraste la sesión de ese estudiante en ese horario.";
    if (i < 0) l.push({ id: uid(), ...r }); else l[i] = { ...l[i], ...r };
    W("sesiones", l);
  },
  evaluaciones(v) {
    const sec = "evaluacion-nueva"; limpiarErr(sec);
    const l = D("evaluaciones"), i = l.findIndex(x => x.id === ed.evaluaciones);
    let mat, dem, dn;
    // V1: solo se califica una tutoría a la que el estudiante asistió
    if (v.tutoria && v.tutoria.includes("|")) { [mat, dem] = v.tutoria.split("|"); dn = (usr().find(u => u.email === dem) || {}).name || (D("sesiones").find(x => x.docenteEmail === dem) || {}).docente || "Docente"; }
    else if (i >= 0) { mat = l[i].tutoria; dem = l[i].docenteEmail; dn = l[i].docente; }
    else return marcar(sec, "tutoria", "Tutoría: solo puedes calificar tutorías a las que asististe.");
    // V2: una sola evaluación por tutoría
    if (l.some((x, j) => j !== i && x.email === ses.email && x.tutoria === mat && x.docenteEmail === dem)) return marcar(sec, "tutoria", "Tutoría: ya calificaste esta tutoría; edita tu evaluación.");
    // V3: puntaje entero de 1 a 5
    if (!RE_PUNTAJE.test(v.puntaje || "")) return marcar(sec, "puntaje", "Puntaje: elige un valor de 1 a 5.");
    const p = parseInt(v.puntaje, 10), c = (v.comentario || "").replace(/\s+/g, " ").trim();
    // V4: comentario obligatorio y con longitud válida
    if (!c) return marcar(sec, "comentario", "Comentario: es obligatorio.");
    if (c.length < COM_MIN) return marcar(sec, "comentario", `Comentario: escribe al menos ${COM_MIN} caracteres (tienes ${c.length}).`);
    if (c.length > COM_MAX) return marcar(sec, "comentario", `Comentario: máximo ${COM_MAX} caracteres (tienes ${c.length}).`);
    // V5: caracteres permitidos y texto con sentido
    if (!RE_TEXTO_VALIDO.test(c)) return marcar(sec, "comentario", "Comentario: contiene caracteres no permitidos (< > { } @ $ o emojis).");
    if (!RE_TRES_LETRAS.test(c)) return marcar(sec, "comentario", "Comentario: debe incluir palabras, no solo números o símbolos.");
    if (RE_REPETIDO.test(c)) return marcar(sec, "comentario", "Comentario: tiene caracteres repetidos sin sentido.");
    // V6: si el puntaje es bajo (1 o 2), el comentario debe explicar el motivo con más detalle
    if (p <= PUNTAJE_BAJO && c.length < COM_MIN_BAJO) return marcar(sec, "comentario", `Comentario: con puntaje ${p} explica el motivo (mínimo ${COM_MIN_BAJO} caracteres, tienes ${c.length}).`);
    const r = { tutoria: mat, docente: dn, docenteEmail: dem, puntaje: p, comentario: c };
    if (i < 0) { l.push({ id: uid(), autor: ses.name, email: ses.email, ...r }); aviso("Nueva calificación", `${ses.name} calificó ${mat} con ${r.puntaje}/5`, "Docente", [dem]); }
    else l[i] = { ...l[i], ...r };
    W("evaluaciones", l);
  },
  avisos(v) {
    const sec = "notificaciones"; limpiarErr(sec);
    const m = (v.mensaje || "").replace(/\s+/g, " ").trim();
    // V1: destinatario válido
    const okDest = isDoc ? ["Mis estudiantes", ...myMats().map(x => "Estudiantes de " + x)] : ["Todos", "Estudiantes", "Docentes"];
    if (!okDest.includes(v.destinatario)) return marcar(sec, "destinatario", "Destinatario: elige una opción de la lista.");
    // V2: mensaje obligatorio y con longitud válida
    if (!m) return marcar(sec, "mensaje", "Mensaje: es obligatorio.");
    if (m.length < AV_MIN) return marcar(sec, "mensaje", `Mensaje: escribe al menos ${AV_MIN} caracteres (tienes ${m.length}).`);
    if (m.length > AV_MAX) return marcar(sec, "mensaje", `Mensaje: máximo ${AV_MAX} caracteres (tienes ${m.length}).`);
    // V3: caracteres permitidos
    if (!RE_TEXTO_VALIDO.test(m)) return marcar(sec, "mensaje", "Mensaje: contiene caracteres no permitidos (< > { } @ $ o emojis).");
    // V4: al menos dos palabras
    if (!RE_DOS_PALABRAS.test(m)) return marcar(sec, "mensaje", "Mensaje: escribe al menos dos palabras.");
    // V5: sin mayúsculas sostenidas
    if (RE_MAYUS.test(m)) return marcar(sec, "mensaje", "Mensaje: no uses mayúsculas sostenidas (palabras de 6 o más letras en MAYÚSCULAS).");
    // V6: sin avisos duplicados del mismo remitente
    if (D("avisos").some(a => a.manual && a.fromEmail === ses.email && norm(a.d) === norm(m))) return marcar(sec, "mensaje", "Mensaje: ya enviaste un aviso con este mismo texto.");
    v = { ...v, mensaje: m };
    if (isDoc) { // solo a los estudiantes inscritos en las materias de este docente
      const mat = v.destinatario.startsWith("Estudiantes de ") ? v.destinatario.slice(15) : null;
      const to = students(mat).map(s => s.email);
      if (!to.length) return "Aún no tienes estudiantes inscritos" + (mat ? " en " + mat : "") + ".";
      aviso("Aviso de " + ses.name + (mat ? " · " + mat : ""), v.mensaje, "Estudiante", to, true);
      return;
    }
    aviso("Aviso de " + ses.name, v.mensaje, v.destinatario === "Estudiantes" ? "Estudiante" : v.destinatario === "Docentes" ? "Docente" : "Todos", null, true);
  }
};

// ===== Clics =====
document.addEventListener("click", async e => {
  if (e.target.closest("#logout")) { e.preventDefault(); try { localStorage.removeItem("tm_session"); } catch (x) {} location.href = "login.html"; return; }
  if (e.target.closest("#mclose") || e.target.id === "modal") { $("#modal").hidden = true; return; }
  const rs = e.target.closest("#rsend");
  if (rs) { // el docente responde un comentario
    const t = $("#rtxt").value.trim(); if (!t) return toast("Escribe la respuesta");
    const l = D("evaluaciones"), r = l.find(x => x.id === rs.dataset.id);
    if (r) { r.respuesta = t; r.rdocente = ses.name; W("evaluaciones", l); aviso("Respuesta a tu comentario", `${ses.name} respondió tu comentario de ${r.tutoria}: ${t}`, "Estudiante", [r.email]); }
    $("#modal").hidden = true; toast("Respuesta enviada"); render(); return;
  }
  const sv = e.target.closest("[data-save]");
  if (sv) {
    const n = sv.dataset.save, sec = sv.closest(".pg").id, err = await SV[n](vals(sec));
    if (err) { toast(err); return; }
    toast("Guardado correctamente"); clearF(sec); ed[n] = null; render();
    if (E[n] && E[n].list !== sec) { const to = E[n].list + ".html"; setTimeout(() => { location.href = to; }, 700); }
    return;
  }
  const c = e.target.closest(".btn.g");
  if (c) { clearF(c.closest(".pg").id); for (const k in ed) ed[k] = null; }
  const b = e.target.closest("[data-a]"); if (!b) return;
  const a = b.dataset.a, n = b.dataset.n, i = b.dataset.i, l = D(n), r = l.find(x => rid(n, x) === i);
  if (!r) return;
  if (a === "view") {
    $("#mt").textContent = "Detalle";
    $("#mbody").innerHTML = Object.entries(r).filter(([k]) => !["id", "pass", "hid", "read", "to", "from", "fromEmail", "email", "docenteEmail", "estudianteEmail", "nombres", "apellidos"].includes(k))
      .map(([k, v]) => `<p><b>${esc(k.charAt(0).toUpperCase() + k.slice(1))}:</b> ${esc(k === "fecha" ? fd(v) : Array.isArray(v) ? v.join(", ") : v)}</p>`).join("");
    $("#modal").hidden = false;
  } else if (a === "resp") {
    $("#mt").textContent = "Responder comentario";
    $("#mbody").innerHTML = `<p><b>${esc(r.autor)}:</b> ${esc(r.comentario)}</p><textarea class="f" id="rtxt" placeholder="Escribe tu respuesta">${esc(r.respuesta || "")}</textarea><button type="button" class="btn" id="rsend" data-id="${esc(r.id)}">Enviar respuesta</button>`;
    $("#modal").hidden = false;
  } else if (a === "edit") {
    const f = E[n].form;
    if (f === PAGE) { ed[n] = i; loadForm(f, n, r); $("#pub-card").scrollIntoView({ behavior: "smooth" }); }
    else { try { sessionStorage.setItem("tm_edit", JSON.stringify({ n, i })); } catch (x) {} location.href = f + ".html"; }
  } else if (a === "res") {
    if (!isEst) return;
    const rv = D("reservas");
    if (rv.some(x => x.hid === i && x.email === ses.email && act(x))) return toast("Ya reservaste este horario");
    const ya = rv.some(x => x.materia === r.materia && x.email === ses.email && act(x));
    if (!ya && inMat(r.materia) >= CUPO) return toast(`Cupo lleno: ${CUPO}/${CUPO} estudiantes en ${r.materia}`);
    rv.push({ id: uid(), hid: i, materia: r.materia, docente: r.docente, docenteEmail: r.docenteEmail, fecha: r.fecha, hora: r.hora, estudiante: ses.name, email: ses.email, estado: "Confirmada" });
    W("reservas", rv); aviso("Nueva reserva", `${ses.name} reservó ${r.materia} el ${fd(r.fecha)}`, "Docente", [r.docenteEmail]);
    toast("Reserva confirmada: ya puedes asistir a la clase"); render(); setTimeout(() => { location.href = "reservas.html"; }, 700);
  } else if (a === "canc") {
    r.estado = "Cancelada"; W(n, l);
    if (isEst) aviso("Reserva cancelada", `${ses.name} canceló ${r.materia} (${hm(r)})`, "Docente", [r.docenteEmail]);
    toast("Reserva cancelada"); render();
  } else if (a === "del") {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "¿Seguro?"; b.classList.add("on"); setTimeout(() => { if (b.isConnected) { b.textContent = "🗑"; b.classList.remove("on"); delete b.dataset.sure; } }, 2500); return; }
    if (n === "usuarios" && i === ses.email) return toast("No puedes eliminar tu propia cuenta");
    W(n, l.filter(x => rid(n, x) !== i)); toast("Registro eliminado"); render();
  }
});

// Quitar el error de un campo apenas el usuario lo corrige
document.addEventListener("input", e => { const f = e.target.closest && e.target.closest(".f.bad"); if (f) { f.classList.remove("bad"); const m = f.parentElement.querySelector(".err"); if (m) m.remove(); } });
document.addEventListener("change", e => { const f = e.target.closest && e.target.closest(".f.bad"); if (f) { f.classList.remove("bad"); const m = f.parentElement.querySelector(".err"); if (m) m.remove(); } });

// Contador de caracteres del comentario (Calificar tutoría)
{ const c = $("#evaluacion-nueva [data-f=comentario]"); if (c) { c.maxLength = 400; const n = document.createElement("small"); n.className = "cnt"; c.parentElement.appendChild(n); const up = () => { n.textContent = c.value.trim().length + " / " + COM_MAX; }; c.addEventListener("input", up); up(); } }

// Materia: muestra el código que se asignará mientras se escribe el nombre
{ const nm = $("#materia-nueva [data-f=nombre]"), cd = $("#materia-nueva [data-f=codigo]"); if (nm && cd) nm.addEventListener("input", () => { const cur = D("materias").find(x => x.id === ed.materias); cd.value = codeFor(nm.value, cur && cur.id); }); }
// Aviso: contador de caracteres
{ const c = $("#notificaciones [data-f=mensaje]"); if (c) { c.maxLength = 300; const n = document.createElement("small"); n.className = "cnt"; c.parentElement.appendChild(n); const up = () => { n.textContent = c.value.trim().length + " / " + AV_MAX; }; c.addEventListener("input", up); up(); } }

// Buscador
$$("[data-search]").forEach(i => i.addEventListener("input", () => { const q = i.value.toLowerCase(); i.closest(".pg").querySelectorAll("tbody tr").forEach(r => { r.style.display = r.textContent.toLowerCase().includes(q) ? "" : "none"; }); }));

// ===== Inicio =====
const first = ses.name.split(" ")[0];
$("#meName").textContent = "Hola, " + first; $("#meRole").textContent = role;
$("#meAv").textContent = ses.name.split(" ").slice(0, 2).map(x => x[0]).join("").toUpperCase();
$$(".side nav a").forEach(a => { const h = a.getAttribute("href").replace(".html", ""); if (h === (FORMS[PAGE] || PAGE)) a.classList.add("cur"); if (!ALLOW.includes(h)) a.style.display = "none"; });
const rm = a => a.remove();
if (!isAdm) $$('a.btn[href="perfil.html"], a.btn[href="materia-nueva.html"]').forEach(rm);
if (!isDoc) { $$('a.btn[href="sesion-nueva.html"]').forEach(rm); const p = $("#pub-card"); if (p) p.remove(); }
if (!isEst) { $$('a.btn[href="evaluacion-nueva.html"]').forEach(rm); $$(".main a[href='horarios.html']").forEach(rm); }
if (isEst) { const s = $("#send-card"); if (s) s.remove(); }
if (isDoc && PAGE === "materias") { const h = $("#materias .top h2"); if (h) h.textContent = "Mis materias"; const p = $("#materias .top p"); if (p) p.textContent = "Materias que el administrador te asignó"; }
Object.keys(FORMS).forEach(id => { const s = $("#" + id + " .search"); if (s) s.remove(); });
// Reglas visibles en los formularios
{ const f = $("#horarios [data-f=fecha]"); if (f && $("#pub-card")) f.min = hoy; const t = $("#horarios [data-f=hora]"); if (t) { t.min = H_MIN; t.max = H_MAX; } }
{ const f = $("#horarios [data-f=fecha]"), t = $("#horarios [data-f=hora]");
if (f && t) { const ajusta = () => { t.min = f.value === hoy ? (ahora() > H_MIN ? ahora() : H_MIN) : H_MIN; }; f.addEventListener("change", ajusta); ajusta(); } }
{ const n = $("#materia-nueva [data-f=nombre]"), c = $("#materia-nueva [data-f=codigo]");
  if (n && c) { c.readOnly = true; c.placeholder = "Se asigna según la materia";
    const dl = document.createElement("datalist"); dl.id = "catMat"; dl.innerHTML = Object.keys(CAT).map(x => `<option value="${esc(x)}">`).join(""); document.body.appendChild(dl); n.setAttribute("list", "catMat");
    n.addEventListener("input", codeUI); } }
{ const m = $("#sesion-nueva [data-f=materia]"); if (m) m.addEventListener("change", depSes); }
{ const r = $("#perfil [data-f=rol]"); if (r) r.addEventListener("change", syncRol); }
render(); syncRol();
// Si venimos de "Editar" en otra página, precargar el formulario
try {
  const pe = JSON.parse(sessionStorage.getItem("tm_edit")); sessionStorage.removeItem("tm_edit");
  if (pe && FORMS[PAGE] === pe.n) { const r = D(pe.n).find(x => rid(pe.n, x) === pe.i); if (r) { ed[pe.n] = pe.i; loadForm(PAGE, pe.n, r); } }
} catch (x) {}
if (PAGE === "notificaciones") mark();
// ===== VALIDACIÓN · Registrar sesión · Paso 1: Temas tratados (longitud) =====
if (PAGE === "sesion-nueva") {
  const TEMAS_MIN = 10, TEMAS_MAX = 300;
  const OBS_MIN = 10, OBS_MAX = 500;
  const RE_TEXTO_VALIDO = /^[\p{L}\d\s.,;:()¿?¡!\-\/+%"'#]+$/u;   // letras (con tildes), números, espacios y signos comunes
  const RE_TRES_LETRAS = /\p{L}[^\p{L}]*\p{L}[^\p{L}]*\p{L}/u;   // al menos 3 letras en el texto
  const RE_REPETIDO = /(.)\1{4,}/u; 
  const temas = $("#sesion-nueva [data-f=temas]"), asistencia = $("#sesion-nueva [data-f=asistencia]"), botonGuardar = $("#sesion-nueva [data-save]");
  const obs = $("#sesion-nueva [data-f=observaciones]");
  let tocado = false, tocadoObs = false;

  // Estilo del mensaje de error (se agrega solo, no hace falta tocar el CSS)
  const estiloVal = document.createElement("style");
  estiloVal.textContent = ".f.bad{border-color:#e5533d!important}.ferr{display:block;margin-top:5px;font-size:12.5px;color:#e5533d}.ferr[hidden]{display:none}.fcount{display:block;margin-top:3px;text-align:right;font-size:11.5px;opacity:.7}";
  document.head.appendChild(estiloVal);

  // Mensaje de error y contador de caracteres debajo del campo
  const avisoTemas = document.createElement("span"); avisoTemas.className = "ferr"; avisoTemas.hidden = true;
  const contadorTemas = document.createElement("span"); contadorTemas.className = "fcount"; contadorTemas.textContent = "0 / " + TEMAS_MAX;
  temas.insertAdjacentElement("afterend", avisoTemas); avisoTemas.insertAdjacentElement("afterend", contadorTemas);

  // Devuelve "" si está correcto o el mensaje de error
  function validarTemas() {
    if (asistencia.value !== "Asistió") return "";                     // solo es obligatorio si asistió
    const v = temas.value.trim();
    if (!v) return "Temas tratados: es obligatorio si el estudiante asistió.";
    if (v.length < TEMAS_MIN) return "Temas tratados: escribe al menos " + TEMAS_MIN + " caracteres (tienes " + v.length + ").";
    if (v.length > TEMAS_MAX) return "Temas tratados: máximo " + TEMAS_MAX + " caracteres (tienes " + v.length + ").";
    if (!RE_TEXTO_VALIDO.test(v)) return "Temas tratados: contiene caracteres no permitidos (por ejemplo < > { } @ $ o emojis).";
    if (!RE_TRES_LETRAS.test(v)) return "Temas tratados: debe incluir palabras, no solo números o símbolos.";
    if (RE_REPETIDO.test(v)) return "Temas tratados: tiene caracteres repetidos sin sentido (ej.: aaaaa).";
    return "";
  }
  function mostrarTemas() {
    const mensaje = validarTemas();
    temas.classList.toggle("bad", !!mensaje);
    avisoTemas.textContent = mensaje; avisoTemas.hidden = !mensaje;
    return !mensaje;
  }

  // Eventos
  temas.addEventListener("input", () => { contadorTemas.textContent = temas.value.length + " / " + TEMAS_MAX; if (tocado) mostrarTemas(); });
  temas.addEventListener("blur", () => { tocado = true; mostrarTemas(); });
  asistencia.addEventListener("change", () => { if (tocado) mostrarTemas(); });

    // ----- Observaciones: obligatorias si faltó o la falta es justificada (de 10 a 500 caracteres) -----
  const avisoObs = document.createElement("span"); avisoObs.className = "ferr"; avisoObs.hidden = true;
  const contadorObs = document.createElement("span"); contadorObs.className = "fcount"; contadorObs.textContent = "0 / " + OBS_MAX;
  obs.insertAdjacentElement("afterend", avisoObs); avisoObs.insertAdjacentElement("afterend", contadorObs);

  function validarObservaciones() {
    const motivoObligatorio = asistencia.value !== "Asistió";            // Faltó o Justificada
    const etiqueta = motivoObligatorio ? "Observaciones (motivo de la inasistencia)" : "Observaciones";
    const v = obs.value.trim();
    if (!v) return motivoObligatorio ? etiqueta + ": es obligatorio." : "";
    if (v.length < OBS_MIN) return etiqueta + ": escribe al menos " + OBS_MIN + " caracteres (tienes " + v.length + ").";
    if (v.length > OBS_MAX) return etiqueta + ": máximo " + OBS_MAX + " caracteres (tienes " + v.length + ").";
    return "";
  }
  function mostrarObs() {
    const mensaje = validarObservaciones();
    obs.classList.toggle("bad", !!mensaje);
    avisoObs.textContent = mensaje; avisoObs.hidden = !mensaje;
    return !mensaje;
  }
  obs.addEventListener("input", () => { contadorObs.textContent = obs.value.length + " / " + OBS_MAX; if (tocadoObs) mostrarObs(); });
  obs.addEventListener("blur", () => { tocadoObs = true; mostrarObs(); });
  asistencia.addEventListener("change", () => { if (tocadoObs) mostrarObs(); });

  // Impide guardar si hay error (se ejecuta antes que el guardado normal)
  document.addEventListener("click", e => {
    if (e.target.closest("[data-save]") !== botonGuardar) return;
    tocado = true; tocadoObs = true;
    const temasOk = mostrarTemas(), obsOk = mostrarObs();
    if (!temasOk || !obsOk) { e.preventDefault(); e.stopImmediatePropagation(); (temasOk ? obs : temas).focus(); }
  }, true);
}
})();
