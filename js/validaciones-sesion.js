/* ==========================================================================
   TutorMar · Validaciones del formulario "Registrar sesión"
   Módulo 3 · Seguimiento académico (sesion-nueva.html)
   --------------------------------------------------------------------------
   Se carga DESPUÉS de dashboard.js. Valida los campos con JavaScript:
   al escribir / cambiar / salir de un campo y, sobre todo, al pulsar
   "Guardar sesión": si hay errores se impide el guardado.
   ========================================================================== */
(function () {
  "use strict";

  const sec = document.getElementById("sesion-nueva");
  const btn = sec && sec.querySelector("[data-save='sesiones']");
  if (!btn) return;

  /* ---------- Datos de apoyo (localStorage) ---------- */
  const leer = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const ses = leer("tm_session", null);
  if (!ses) return;

  const hoy = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const campo = n => sec.querySelector("[data-f='" + n + "']");
  const CAMPOS = ["materia", "fecha", "estudiante", "asistencia", "temas", "observaciones"];

  /* ---------- Reglas de negocio ---------- */
  const ASISTENCIAS = ["Asistió", "Faltó", "Justificada"];
  const MIN_TEXTO = 10;          // mínimo de caracteres útiles en temas / motivo
  const MAX_TEXTO = 300;         // máximo de caracteres en temas y observaciones

  /* ---------- Expresiones regulares ---------- */
  // Solo letras (con tildes), números, espacios y signos de puntuación comunes.
  const TEXTO_VALIDO = /^[\p{L}\p{N}\s.,;:()¿?¡!%+\-\/"'“”]*$/u;
  // Debe haber al menos una palabra real (3 letras seguidas), no solo números o símbolos.
  const TIENE_PALABRA = /\p{L}{3,}/u;
  // Rechaza relleno tipo "aaaaaaa" o "......." (6 o más caracteres iguales seguidos).
  const REPETIDO = /(.)\1{5,}/u;

  /* ---------- Consultas a los datos guardados ---------- */
  const misMaterias = () => ((leer("tm_users", []).find(u => u.email === ses.email) || {}).materias) || [];
  const horarioDe = id => leer("tm_horarios", []).find(h => h.id === id);
  const inscritos = mat => leer("tm_reservas", [])
    .filter(r => r.estado !== "Cancelada" && r.docenteEmail === ses.email && r.materia === mat)
    .map(r => r.estudiante);

  /* ---------- Validación de textos libres ---------- */
  function validarTexto(valor, etiqueta, { obligatorio, minimo }) {
    const t = valor.trim();
    if (!t) return obligatorio ? "Escribe " + etiqueta + "." : "";
    if (t.length < minimo) return "Escribe al menos " + minimo + " caracteres (tienes " + t.length + ").";
    if (t.length > MAX_TEXTO) return "Máximo " + MAX_TEXTO + " caracteres (tienes " + t.length + ").";
    if (!TEXTO_VALIDO.test(t)) return "Hay caracteres no permitidos: solo letras, números y signos de puntuación comunes.";
    if (!TIENE_PALABRA.test(t)) return "Escribe palabras reales, no solo números o símbolos.";
    if (REPETIDO.test(t)) return "Evita repetir el mismo carácter varias veces seguidas.";
    return "";
  }

  /* ---------- Una función de validación por campo ---------- */
  const reglas = {
    materia(v) {
      if (!v.materia) return "Elige la materia.";
      if (!misMaterias().includes(v.materia)) return "Esa materia no está asignada a tu cuenta.";
      return "";
    },
    fecha(v) {
      if (!v.materia) return "";
      if (!v.fecha) return "Esa materia no tiene horarios publicados: publícalo primero en Horarios.";
      const h = horarioDe(v.fecha);
      if (!h) {
        // Al editar una sesión antigua, el valor puede ser el texto del horario (ya no es un id).
        const op = campo("fecha").selectedOptions[0];
        return op && op.value === op.text ? "" : "Elige un horario válido de tus horarios publicados.";
      }
      if (h.docenteEmail !== ses.email || h.materia !== v.materia) return "Ese horario no corresponde a tu materia.";
      if (h.fecha > hoy) return "No puedes registrar una sesión con fecha futura (" + h.fecha.split("-").reverse().join("/") + ").";
      return "";
    },
    estudiante(v) {
      if (!v.materia) return "";
      if (!v.estudiante) return "No hay estudiantes inscritos en esa materia.";
      if (!inscritos(v.materia).includes(v.estudiante)) return "Ese estudiante no tiene una reserva activa en la materia.";
      return "";
    },
    asistencia(v) {
      if (!v.asistencia) return "Indica la asistencia del estudiante.";
      if (!ASISTENCIAS.includes(v.asistencia)) return "Elige una opción de asistencia válida.";
      return "";
    },
    temas(v) {
      // Si el estudiante asistió, los temas son obligatorios; si no, son opcionales.
      return validarTexto(v.temas, "los temas tratados", { obligatorio: v.asistencia === "Asistió", minimo: MIN_TEXTO });
    },
    observaciones(v) {
      // Una falta justificada exige explicar el motivo.
      const just = v.asistencia === "Justificada";
      return validarTexto(v.observaciones, just ? "el motivo de la justificación" : "las observaciones", { obligatorio: just, minimo: MIN_TEXTO });
    }
  };

  /* ---------- Lectura de valores y manejo visual de errores ---------- */
  const valores = () => { const o = {}; CAMPOS.forEach(n => { const e = campo(n); o[n] = e ? e.value : ""; }); return o; };

  CAMPOS.forEach(n => {
    const e = campo(n);
    if (!e) return;
    const aviso = document.createElement("small");
    aviso.className = "err"; aviso.id = "err-" + n; aviso.setAttribute("role", "alert");
    e.parentElement.appendChild(aviso);
    e.setAttribute("aria-describedby", aviso.id);
    if (n === "temas" || n === "observaciones") {
      const c = document.createElement("small");
      c.className = "cnt"; c.id = "cnt-" + n;
      e.parentElement.appendChild(c);
    }
  });

  function mostrar(n, msg) {
    const e = campo(n), a = document.getElementById("err-" + n);
    if (!e || !a) return;
    a.textContent = msg;
    e.classList.toggle("bad", !!msg);
    e.setAttribute("aria-invalid", msg ? "true" : "false");
  }

  function contar(n) {
    const e = campo(n), c = document.getElementById("cnt-" + n);
    if (e && c) c.textContent = e.value.trim().length + "/" + MAX_TEXTO;
  }

  function validarCampo(n) { const msg = reglas[n](valores()); mostrar(n, msg); return msg; }

  function validarTodo() {
    const v = valores(), errores = {};
    CAMPOS.forEach(n => { const m = reglas[n](v); mostrar(n, m); if (m) errores[n] = m; });
    return errores;
  }

  function limpiar() {
    CAMPOS.forEach(n => { mostrar(n, ""); contar(n); });
    resumen("");
  }

  /* ---------- Mensaje resumen sobre los botones ---------- */
  const caja = document.createElement("div");
  caja.className = "vmsg"; caja.setAttribute("role", "alert"); caja.hidden = true;
  btn.parentElement.insertAdjacentElement("beforebegin", caja);
  function resumen(t) { caja.textContent = t; caja.hidden = !t; }

  /* ---------- Eventos ---------- */
  CAMPOS.forEach(n => {
    const e = campo(n);
    if (!e) return;
    e.addEventListener("input", () => { contar(n); if (e.classList.contains("bad")) validarCampo(n); });
    e.addEventListener("blur", () => validarCampo(n));
    e.addEventListener("change", () => validarCampo(n));
  });

  // Cambiar la materia vuelve a cargar horarios y estudiantes: se revisan de nuevo.
  campo("materia").addEventListener("change", () => { validarCampo("fecha"); validarCampo("estudiante"); });
  // Cambiar la asistencia cambia qué campos son obligatorios.
  campo("asistencia").addEventListener("change", () => { validarCampo("temas"); validarCampo("observaciones"); });

  // Cancelar: se borran los errores y los contadores.
  sec.querySelectorAll(".btn.g").forEach(b => b.addEventListener("click", () => setTimeout(limpiar, 0)));

  /* ---------- Guardar: si hay errores se impide el envío ---------- */
  // Este listener está en el propio botón, por lo que se ejecuta antes que el
  // manejador de dashboard.js (que escucha en document). Con stopImmediatePropagation()
  // el guardado no continúa mientras existan datos incorrectos.
  btn.addEventListener("click", e => {
    const errores = validarTodo(), claves = Object.keys(errores);
    if (claves.length) {
      e.stopImmediatePropagation();
      window.TM_OK = null;
      resumen("⚠ Corrige " + claves.length + (claves.length === 1 ? " campo" : " campos") + " antes de guardar.");
      campo(claves[0]).focus();
      return;
    }
    const v = valores(), h = horarioDe(v.fecha);
    resumen("");
    // Mensaje de confirmación que dashboard.js mostrará al guardar correctamente.
    window.TM_OK = { sesiones: "✔ Sesión registrada: " + v.materia + " · " + v.estudiante + " (" + v.asistencia + ")" + (h ? " · " + h.fecha.split("-").reverse().join("/") : "") };
  });

  CAMPOS.forEach(contar);
})();
