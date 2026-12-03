import { html as h, icon, brand, btn, quiet } from "./design.mjs";
import {
  overview,
  directory,
  tournamentList,
  eventPage,
  workspace,
  fixtureRows,
} from "./pages.mjs";
import { formSpec, payload } from "./forms.mjs";
const root = document.getElementById("fieldline");
let data = null,
  active = null,
  notice = "",
  matchFilter = "All",
  seq = 0;
const filters = { q: "", sport: "", date: "", college: "" };
const route = () =>
  location.hash
    .slice(1)
    .split("/")
    .map((s) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return "";
      }
    });
async function call(path, p) {
  const r = await fetch("/api/" + path, {
    credentials: "same-origin",
    ...(p
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(p),
        }
      : {}),
  });
  let v;
  try {
    v = await r.json();
  } catch {
    throw Error("The tournament service is unavailable. Try refreshing.");
  }
  if (!r.ok) throw Error(v.error || "Request failed.");
  return v;
}
function render() {
  if (!data) return;
  const [r, id, t] = route(),
    page = r || "overview";
  const nav = [
    ["overview", "grid", "Overview"],
    ["tournaments", "cup", "Tournaments"],
    ["matches", "pulse", "Match centre"],
  ];
  if (data.user) nav.push(["workspace", "person", "Workspace"]);
  const header =
    '<header><div class="topbar"><a class="brand" href="#overview" aria-label="Fieldline home">' +
    brand +
    '</a><nav aria-label="Main navigation">' +
    nav
      .map(
        ([key, ico, name]) =>
          '<a href="#' +
          key +
          '" class="' +
          (key === page || (key === "tournaments" && page === "event")
            ? "active"
            : "") +
          '">' +
          icon(ico, 17) +
          name +
          "</a>",
      )
      .join("") +
    '</nav><div class="account">' +
    (data.user
      ? btn(icon("person", 16) + "Sign out", "logout", "", "btn dark")
      : btn("Student registration", "register", "", "btn") +
        btn(icon("person", 16) + "Sign in", "login", "", "btn dark")) +
    "</div></div></header>";
  let body = "";
  if (page === "tournaments")
    body =
      '<div class="intro slim"><div><div class="eyebrow"><span class="eyeline"></span>Competition calendar</div><h1>Tournament directory<span class="period">.</span></h1><p>Find events by sport, college or date.</p></div></div>' +
      directory(data, filters, true);
  else if (page === "matches") {
    const ms = data.matches.filter(
      (m) => matchFilter === "All" || m.status === matchFilter,
    );
    body =
      '<div class="pagehead"><div><div class="eyebrow">Fixtures & results</div><h1>Match centre<span class="period">.</span></h1><p>Follow live scores and upcoming fixtures. All times are in IST.</p></div></div><div class="pills tabs">' +
      ["All", "Live", "Scheduled", "Final"]
        .map((x) =>
          btn(x, "matchFilter", x, "chip " + (x === matchFilter ? "on" : "")),
        )
        .join("") +
      "</div>" +
      fixtureRows(data, ms, data.user);
  } else if (page === "workspace") body = workspace(data);
  else if (page === "event") {
    const e = data.events.find((e) => e.id === id);
    body = e
      ? eventPage(
          data,
          e,
          ["fixtures", "standings"].includes(t) ? t : "details",
        )
      : quiet("Tournament not found.");
  } else body = overview(data, filters);
  root.innerHTML =
    header +
    '<main id="main" tabindex="-1">' +
    (notice
      ? '<div class="success" role="status">' +
        h(notice) +
        btn(icon("close", 15), "dismiss", "", "iconbtn") +
        "</div>"
      : "") +
    body +
    '</main><footer><div><a class="brand" href="#overview">' +
    brand +
    "</a><span>Inter-College Tournament Management System</span></div><span>All times in IST</span></footer>";
  root.setAttribute("aria-busy", "false");
}
function closeForm() {
  if (active) {
    active.dialog.close();
    active.dialog.remove();
    active = null;
    render();
  }
}
async function refresh(silent = false) {
  const n = ++seq;
  try {
    const d = await call("hub");
    if (n !== seq) return;
    const changed = JSON.stringify(data) !== JSON.stringify(d);
    data = d;
    if (
      !silent ||
      (changed &&
        !active &&
        !["INPUT", "SELECT", "TEXTAREA"].includes(
          document.activeElement?.tagName,
        ))
    )
      render();
  } catch (e) {
    if (!data) {
      root.innerHTML =
        '<main><h1>Tournament hub</h1><p role="alert">' +
        h(e.message) +
        "</p>" +
        btn("Retry", "retry") +
        "</main>";
    } else if (!silent) {
      notice = e.message;
      render();
    }
  }
}
function openForm(action, key) {
  const spec = formSpec(action, key, data, filters);
  if (!spec.title) return;
  const dlg = document.createElement("dialog");
  dlg.setAttribute("aria-labelledby", "form-title");
  dlg.innerHTML =
    '<form><div class="modalhead"><h2 id="form-title">' +
    spec.title +
    '</h2><button class="iconbtn" aria-label="Close" type="button" data-close>' +
    icon("close") +
    '</button></div><div class="formbody">' +
    spec.body +
    '</div><p class="formerror" role="alert"></p><div class="actions"><button class="btn" data-close type="button">Cancel</button><button class="btn primary" type="submit">' +
    spec.submit +
    "</button></div></form>";
  document.body.append(dlg);
  active = { dialog: dlg };
  dlg.showModal();
  dlg.addEventListener("cancel", (e) => {
    e.preventDefault();
    closeForm();
  });
  dlg.querySelectorAll("[data-close]").forEach((b) => (b.onclick = closeForm));
  const form = dlg.querySelector("form");
  for (const button of dlg.querySelectorAll("[data-open-form]")) {
    button.onclick = () => {
      closeForm();
      openForm(button.dataset.openForm);
    };
  }
  dlg.querySelectorAll("[data-demo]").forEach(
    (b) =>
      (b.onclick = () => {
        form.elements.login.value = b.dataset.demo === "org" ? "organiser" : b.dataset.demo + "@fieldline.test";
        form.elements.password.value = "Fieldline2026!";
      }),
  );
  const clear = dlg.querySelector("[data-clear]");
  if (clear)
    clear.onclick = () => {
      Object.assign(filters, { q: "", date: "", college: "", sport: "" });
      closeForm();
      render();
    };
  if (action === "publish") {
    const k = form.elements.kind;
    k.onchange = () => {
      for (const name of ["min", "max"]) {
        form.elements[name].disabled = k.value === "Individual";
        if (k.value === "Individual") form.elements[name].value = 1;
      }
    };
  }
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const button = form.querySelector("[type=submit]"),
      err = form.querySelector(".formerror");
    button.disabled = true;
    err.textContent = "";
    try {
      const p = payload(form, spec);
      if (action === "filters") {
        filters.date = p.date;
        filters.college = p.college;
        closeForm();
        render();
        return;
      }
      const result = await call(spec.cmd, p);
      closeForm();
      notice = result.message;
      if ((spec.cmd === "login" && !key) || spec.cmd === "register")
        location.hash = "workspace";
      if (spec.cmd === "publish") location.hash = "event/" + result.id;
      if (spec.cmd === "submitEntry") location.hash = "workspace";
      if (spec.cmd === "generate")
        location.hash = "event/" + p.event + "/fixtures";
      await refresh();
    } catch (e) {
      err.textContent = e.message;
      button.disabled = false;
    }
  };
}
root.addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-action]");
  if (!b) return;
  const a = b.dataset.action;
  if (a === "dismiss") {
    notice = "";
    render();
  } else if (a === "retry") await refresh();
  else if (a === "matchFilter") {
    matchFilter = b.dataset.id;
    render();
  } else if (a === "logout") {
    try {
      await call("logout", {});
      notice = "Signed out.";
      location.hash = "overview";
      await refresh();
    } catch (e) {
      notice = e.message;
      render();
    }
  } else openForm(a, b.dataset.id);
});
function filterRows() {
  const el = document.getElementById("event-list");
  if (el)
    el.innerHTML = tournamentList(data, filters, route()[0] === "tournaments");
}
root.addEventListener("input", (e) => {
  if (e.target.id === "search") {
    filters.q = e.target.value;
    filterRows();
  }
});
root.addEventListener("change", (e) => {
  if (e.target.id === "sport") {
    filters.sport = e.target.value;
    filterRows();
  }
});
window.addEventListener("hashchange", () => {
  closeForm();
  render();
  window.scrollTo({ top: 0 });
  refresh(true);
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refresh(true);
});
await refresh();
setInterval(() => {
  if (!document.hidden) refresh(true);
}, 8000);
