const DASHBOARD = "dashboard.html";
const KEY = "tm_users";
let mem = [];
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return mem; } };
const save = u => { mem = u; try { localStorage.setItem(KEY, JSON.stringify(u)); } catch (e) {} };
const hash = async s => {
  try {
    const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
  } catch (e) { return s; }
};
const $ = s => document.querySelector(s);
const ADMIN = { email: "admin@tutormar.com", pass: "TutorMar2026*", flag: "tm_admin_v2" };
const seedReady = (async () => {
  const u = load();
  const h = await hash(ADMIN.pass);
  let i = u.findIndex(x => x.email === ADMIN.email);
  if (i < 0) { u.push({ name: "Administrador", email: ADMIN.email, pass: h, role: "Administrador", estado: "Activo" }); save(u); }
  else {
    let hecho = false; try { hecho = localStorage.getItem(ADMIN.flag) === "1"; } catch (e) {}
    if (!hecho) { u[i].pass = h; u[i].role = "Administrador"; u[i].estado = "Activo"; save(u); }
  }
  try { localStorage.setItem(ADMIN.flag, "1"); } catch (e) {}
})();
const okMail = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

function show(form, type, text, bad = []) {
  const a = form.querySelector(".alert");
  clear(form);
  a.className = "alert " + type;
  a.textContent = text;
  a.hidden = false;
  bad.filter(Boolean).forEach(el => el.classList.add("bad"));
  if (type === "err") { a.classList.add("shake"); }
}
function clear(form) {
  form.querySelector(".alert").hidden = true;
  form.querySelectorAll(".bad").forEach(el => el.classList.remove("bad"));
}
document.querySelectorAll("form").forEach(f => f.addEventListener("input", () => clear(f)));

// Mostrar / ocultar contraseña
document.querySelectorAll(".eye").forEach(b => b.addEventListener("click", () => {
  const i = b.parentNode.querySelector("input");
  i.type = i.type === "password" ? "text" : "password";
}));

// ===== LOGIN =====
$("#fl").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, [mail, pass] = f.querySelectorAll("input"), role = f.querySelector("select");
  await seedReady;
  const email = mail.value.trim().toLowerCase();
  if (!email || !pass.value)
    return show(f, "err", "Completa tu correo y tu contraseña para continuar.", [!email && mail, !pass.value && pass]);
  if (!okMail(email))
    return show(f, "err", "Escribe un correo válido, por ejemplo nombre@universidad.edu.ec.", [mail]);
  const u = load().find(x => x.email === email);
  if (!u)
    return show(f, "err", "No encontramos una cuenta con ese correo. Regístrate primero.", [mail]);
  if (u.pass !== await hash(pass.value))
    return show(f, "err", "Contraseña incorrecta. Inténtalo de nuevo.", [pass]);
  if (u.role !== role.value)
    return show(f, "err", `Esta cuenta está registrada como ${u.role}. Cambia el rol e inténtalo otra vez.`, [role]);
  if (u.estado === "Inactivo") return show(f, "err", "Tu cuenta está inactiva. Contacta al administrador.", [mail]);
  try { localStorage.setItem("tm_session", JSON.stringify({ name: u.name, email: u.email, role: u.role })); } catch (e) {}
  show(f, "ok", `¡Bienvenido, ${u.name.split(" ")[0]}! Inicio de sesión exitoso.`);
  f.reset();
  if (DASHBOARD) setTimeout(() => { location.href = DASHBOARD; }, 1200);
});

// ===== REGISTRO =====
$("#fr").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, [name, mail, pass] = f.querySelectorAll(".in input"), terms = $("#terms");
  const email = mail.value.trim().toLowerCase();
  if (!name.value.trim() || !email || !pass.value)
    return show(f, "err", "Completa todos los campos para crear tu cuenta.", [!name.value.trim() && name, !email && mail, !pass.value && pass]);
  if (name.value.trim().length < 3)
    return show(f, "err", "Escribe tu nombre completo.", [name]);
  if (!/^\p{L}+(?: \p{L}+)*$/u.test(name.value.trim()))
    return show(f, "err", "El nombre solo puede tener letras y espacios (sin números ni signos).", [name]);
  if (!okMail(email))
    return show(f, "err", "Escribe un correo válido, por ejemplo nombre@universidad.edu.ec.", [mail]);
  if (!/@(hotmail\.com|gmail\.com|([a-z0-9-]+\.)*edu\.ec)$/i.test(email))
    return show(f, "err", "Usa un correo @gmail.com, @hotmail.com o institucional (.edu.ec).", [mail]);
  if (pass.value.length < 6)
    return show(f, "err", "La contraseña debe tener al menos 6 caracteres.", [pass]);
  if (!terms.checked)
    return show(f, "err", "Debes aceptar los términos y condiciones para registrarte.", [$("#chk")]);
  const users = load();
  if (users.some(x => x.email === email))
    return show(f, "err", "Este correo ya está registrado. Inicia sesión.", [mail]);
  users.push({ name: name.value.trim(), email, pass: await hash(pass.value), role: "Estudiante", estado: "Activo" });
  save(users);
  f.reset();
  show(f, "ok", "¡Cuenta creada con éxito! Te llevamos al inicio de sesión…");
  setTimeout(() => {
    clear(f);
    $("#tg").checked = false;
    show($("#fl"), "ok", "Tu cuenta está lista. Ya puedes iniciar sesión.");
  }, 1700);
});

// ===== TÉRMINOS =====
const tm = $("#tm");
$("#openT").addEventListener("click", e => { e.preventDefault(); tm.hidden = false; });
$("#closeT").addEventListener("click", () => { tm.hidden = true; });
$("#okT").addEventListener("click", () => { $("#terms").checked = true; clear($("#fr")); tm.hidden = true; });
tm.addEventListener("click", e => { if (e.target === tm) tm.hidden = true; });
document.addEventListener("keydown", e => { if (e.key === "Escape") tm.hidden = true; });
