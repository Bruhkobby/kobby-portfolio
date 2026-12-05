/* ============================================================
   KOBBY — Portfolio CMS
   admin.js — authentication + project management dashboard
   ============================================================ */

(function () {
  "use strict";

  const page = document.body.getAttribute("data-admin");
  const notConfiguredEl = document.getElementById("notConfigured");

  /* ============================================================
     GUARD: Supabase must be configured
     ============================================================ */
  // Remember (in this browser only) that this is the site owner, so the
  // owner's own visits are not counted in the Stats tab.
  function markOwner() {
    try { localStorage.setItem("kobbyOwner", "1"); } catch (e) {}
  }

  function requireSupabase() {
    if (!(window.sb && window.SUPABASE_CONFIGURED)) {
      if (notConfiguredEl) notConfiguredEl.hidden = false;
      return false;
    }
    return true;
  }

  /* ============================================================
     LOGIN PAGE
     ============================================================ */
  function initLogin() {
    if (!requireSupabase()) return;

    const form = document.getElementById("loginForm");
    const errorBox = document.getElementById("loginError");
    const btn = document.getElementById("loginBtn");
    const mfaForm = document.getElementById("mfaForm");
    const mfaError = document.getElementById("mfaError");
    const mfaBtn = document.getElementById("mfaBtn");

    // After 5 wrong passwords in a row, the button pauses for a minute (it grows each time).
    // The real protection is on the server; this just stops a person (or a script on this page) hammering it.
    const LOCK_KEY = "kobbyLoginLock";
    function lockState() {
      try { return JSON.parse(localStorage.getItem(LOCK_KEY) || "{}") || {}; } catch (e) { return {}; }
    }
    function saveLock(v) { try { localStorage.setItem(LOCK_KEY, JSON.stringify(v)); } catch (e) {} }
    function waitSeconds() {
      const st = lockState();
      return st.until && st.until > Date.now() ? Math.ceil((st.until - Date.now()) / 1000) : 0;
    }
    function recordFailure() {
      const st = lockState();
      st.fails = (st.fails || 0) + 1;
      if (st.fails % 5 === 0) st.until = Date.now() + Math.min(15, st.fails / 5) * 60 * 1000;
      saveLock(st);
    }

    function showMfa() {
      form.hidden = true;
      mfaForm.hidden = false;
      document.getElementById("mfaCode").value = "";
      document.getElementById("mfaCode").focus();
    }
    // Password was right. Does this account also need the 6-digit code?
    function continueAfterPassword() {
      return window.sb.auth.mfa.getAuthenticatorAssuranceLevel().then((r) => {
        const d = r && r.data;
        if (d && d.nextLevel === "aal2" && d.currentLevel !== "aal2") { showMfa(); return; }
        markOwner();
        location.href = "dashboard.html";
      }, () => { markOwner(); location.href = "dashboard.html"; });
    }

    // Already signed in? Go on (and ask for the code first if two-step sign-in is on).
    window.sb.auth.getSession().then((res) => {
      if (res.data && res.data.session) continueAfterPassword();
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      errorBox.hidden = true;
      const wait = waitSeconds();
      if (wait) {
        errorBox.textContent = "Too many tries. Please wait " + wait + " seconds and try again.";
        errorBox.hidden = false;
        return;
      }
      btn.disabled = true;
      btn.textContent = "Signing in…";

      const email = document.getElementById("email").value.trim();
      const password = document.getElementById("password").value;

      window.sb.auth.signInWithPassword({ email: email, password: password })
        .then((res) => {
          if (res.error) throw res.error;
          saveLock({});
          return continueAfterPassword();
        })
        .catch((err) => {
          recordFailure();
          errorBox.textContent = /rate|too many/i.test((err && err.message) || "")
            ? "Too many tries. Please wait a few minutes and try again."
            : "Sign in failed. Check your email and password.";
          errorBox.hidden = false;
          btn.disabled = false;
          btn.textContent = "Sign in";
        });
    });

    mfaForm.addEventListener("submit", (e) => {
      e.preventDefault();
      mfaError.hidden = true;
      const code = document.getElementById("mfaCode").value.replace(/\s/g, "");
      if (!/^\d{6}$/.test(code)) { mfaError.textContent = "Enter the 6 digits from your authenticator app."; mfaError.hidden = false; return; }
      mfaBtn.disabled = true;
      let factorId = null;
      window.sb.auth.mfa.listFactors().then((r) => {
        if (r.error) throw r.error;
        const f = ((r.data && r.data.totp) || []).filter((x) => { return x.status === "verified"; })[0];
        if (!f) throw new Error("No authenticator found for this account.");
        factorId = f.id;
        return window.sb.auth.mfa.challenge({ factorId: factorId });
      }).then((c) => {
        if (c.error) throw c.error;
        return window.sb.auth.mfa.verify({ factorId: factorId, challengeId: c.data.id, code: code });
      }).then((v) => {
        if (v.error) throw v.error;
        markOwner();
        location.href = "dashboard.html";
      }).catch((err) => {
        mfaBtn.disabled = false;
        mfaError.textContent = /invalid|expired|code/i.test((err && err.message) || "") ? "That code didn't work. Check the app and try the new code." : ((err && err.message) || "Could not verify the code.");
        mfaError.hidden = false;
      });
    });
    document.getElementById("mfaCancel").addEventListener("click", () => {
      window.sb.auth.signOut().then(() => { location.reload(); }, () => { location.reload(); });
    });
  }

  /* ============================================================
     DASHBOARD
     ============================================================ */
  const state = {
    projects: [],
    editingId: null,   // null = new project
    editingImages: [], // images of the project being edited
    divisionFilter: "all",
    messages: [],
    inboxFilter: "all",
    inboxSearch: ""
  };

  /* ---------- Divisions (shared list in js/config.js) ---------- */
  const DIVISIONS = (window.DIVISIONS && window.DIVISIONS.length) ? window.DIVISIONS : [
    { id: "all-work", name: "All projects", categories: [] }
  ];

  function divisionOf(category) {
    const c = String(category || "Other").toLowerCase();
    for (let i = 0; i < DIVISIONS.length; i++) {
      if (DIVISIONS[i].categories.some((x) => { return x.toLowerCase() === c; })) return DIVISIONS[i];
    }
    return DIVISIONS[DIVISIONS.length - 1];
  }

  // Fill the Category dropdown, grouped by division.
  function fillCategorySelect() {
    const sel = document.getElementById("fCategory");
    if (!sel || !(window.DIVISIONS && window.DIVISIONS.length)) return;
    sel.innerHTML = DIVISIONS.map((d) => {
      return '<optgroup label="' + escapeAttr(d.name) + '">' +
        d.categories.map((c) => { return "<option>" + escapeHTML(c) + "</option>"; }).join("") +
        "</optgroup>";
    }).join("");
  }

  // Make sure an older/unknown category still shows up when editing.
  function setCategoryValue(value) {
    const sel = $("fCategory");
    const found = Array.prototype.some.call(sel.options, (o) => { return o.value === value; });
    if (value && !found) {
      const opt = document.createElement("option");
      opt.textContent = value;
      sel.insertBefore(opt, sel.firstChild);
    }
    sel.value = value || "Other";
  }

  function $(id) { return document.getElementById(id); }

  document.addEventListener("click", (e) => {
    const t = e.target.closest && e.target.closest(".division-tab");
    if (!t) return;
    state.divisionFilter = t.getAttribute("data-division");
    renderProjectList();
  });

  // Signs you out after 30 minutes with no activity, so a forgotten open tab can't be misused.
  function startIdleTimer() {
    let LIMIT = 30 * 60 * 1000, timer = null;
    function expire() {
      window.sb.auth.signOut().then(() => { location.href = "index.html"; }, () => { location.href = "index.html"; });
    }
    function reset() { clearTimeout(timer); timer = setTimeout(expire, LIMIT); }
    ["click", "keydown", "touchstart", "scroll", "mousemove"].forEach((ev) => {
      document.addEventListener(ev, reset, { passive: true });
    });
    reset();
  }

  function initDashboard() {
    fillCategorySelect();
    if (!requireSupabase()) {
      $("projectList").innerHTML = '<div class="card"><p class="muted">Connect Supabase first (see the yellow note above) — then your projects will appear here.</p></div>';
      $("projectCount").textContent = "0";
      return;
    }

    // ---- Auth guard: no session → back to login ----
    window.sb.auth.getSession().then((res) => {
      if (!(res.data && res.data.session)) {
        location.href = "index.html";
        return;
      }
      const user = res.data.session.user;
      const emailEl = $("userEmail");
      if (emailEl) emailEl.textContent = user.email || "";
      const accEmail = $("accountEmail");
      if (accEmail) accEmail.textContent = user.email || "";
      // Only the site owner may use the dashboard. (The database enforces this too;
      // this just gives anyone else a clear exit instead of an empty screen.)
      // If two-step sign-in is on and the code hasn't been entered yet, go back and ask for it.
      window.sb.auth.mfa.getAuthenticatorAssuranceLevel().then((a) => {
        const d = a && a.data;
        if (d && d.nextLevel === "aal2" && d.currentLevel !== "aal2") { location.href = "index.html"; return null; }
        return window.sb.rpc("is_admin");
      }, () => { return window.sb.rpc("is_admin"); }).then((r) => {
        if (!r) return;
        if (!r.error && r.data === false) {
          window.sb.auth.signOut().then(() => { location.href = "index.html"; });
          return;
        }
        markOwner();
        startIdleTimer();
        loadProjects().then(() => {
          if (window.AdminPanels && window.AdminPanels.overview) window.AdminPanels.overview.show();
        });
      });
    });

    // Signed out elsewhere → redirect
    window.sb.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") location.href = "index.html";
    });

    // ---- Topbar buttons ----
    $("logoutBtn").addEventListener("click", () => {
      window.sb.auth.signOut().then(() => { location.href = "index.html"; });
    });
    $("newProjectBtn").addEventListener("click", () => { openEditor(null); });
    $("backToList").addEventListener("click", () => { showList(); });

    // ---- Editor form ----
    $("projectForm").addEventListener("submit", saveProject);
    $("fTitle").addEventListener("input", () => {
      // Auto-generate the slug from the title (only while it's untouched)
      const slugField = $("fSlug");
      if (!slugField.dataset.dirty) slugField.value = slugify($("fTitle").value);
    });
    $("fSlug").addEventListener("input", function () { this.dataset.dirty = "1"; });

    // ---- Image uploads ----
    $("addImagesBtn").addEventListener("click", () => { $("imageInput").click(); });
    $("imageInput").addEventListener("change", uploadImages);
    // ---- Video upload ----
    $("addVideoBtn").addEventListener("click", () => { $("videoInput").click(); });
    $("videoInput").addEventListener("change", uploadVideo);

    // ---- Tabs (Projects / Inbox / Account) ----
    const tabSections = ["overviewTab", "projectsTab", "inboxTab", "siteTab", "statsTab", "blogTab", "accountTab"];
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".tab-btn").forEach((b) => {
          b.classList.toggle("active", b === btn);
        });
        const active = btn.getAttribute("data-tab");
        tabSections.forEach((id) => {
          const section = $(id);
          if (section) section.hidden = id !== active + "Tab";
        });
        if (active === "inbox") loadInbox();
        if (window.AdminPanels && window.AdminPanels[active]) window.AdminPanels[active].show();
        if (active === "account") loadActivityLog();
      });
    });

    // ---- Account tab ----
    $("passwordForm").addEventListener("submit", changePassword);
    initMfaCard();
    $("exportBtn").addEventListener("click", exportBackup);
    $("signOutAllBtn").addEventListener("click", signOutAll);

    // ---- Inbox ----
    loadInboxCount();
    $("inboxSearch").addEventListener("input", function () { state.inboxSearch = this.value.trim().toLowerCase(); renderInbox(); });
    $("inboxFilters").addEventListener("click", (e) => {
      const b = e.target.closest("[data-filter]");
      if (!b) return;
      state.inboxFilter = b.getAttribute("data-filter");
      renderInbox();
    });

    // ---- Project editor extras ----
    $("previewBtn").addEventListener("click", () => { if (state.editingId) previewProject(currentEditing()); });
    $("copyLinkBtn").addEventListener("click", () => { if (state.editingId) copyProjectLink(currentEditing(), $("copyLinkBtn")); });
    $("templateBtn").addEventListener("click", () => { insertTemplate(); updateStoryMeter(); });
    ["fBrief", "fObjective", "fCreative", "fProcess", "fResult"].forEach((id) => {
      $(id).addEventListener("input", updateStoryMeter);
    });
    $("clearScheduleBtn").addEventListener("click", () => { $("fPublishAt").value = ""; });
  }

  function currentEditing() {
    return state.projects.find((x) => { return x.id === state.editingId; }) || { slug: slugify($("fSlug").value || $("fTitle").value) };
  }

  /* ============================================================
     PROJECT LIST
     ============================================================ */
  function loadProjects() {
    return window.sb
      .from("projects")
      .select("*, project_images(id, image_url, image_order, alt_text)")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false })
      .then((res) => {
        if (res.error) throw res.error;
        state.projects = res.data || [];
        renderProjectList();
        return state.projects;
      })
      .catch((err) => {
        $("projectList").innerHTML = '<p class="muted">Could not load projects: ' + escapeHTML(err.message) + "</p>";
        return [];
      });
  }

  function coverOf(p) {
    const imgs = (p.project_images || []).slice().sort((a, b) => { return (a.image_order || 0) - (b.image_order || 0); });
    return imgs.length ? imgs[0].image_url : "";
  }

  function renderDivisionTabs() {
    const tabs = $("divisionTabs");
    if (!tabs) return;
    const counts = {};
    state.projects.forEach((p) => { const id = divisionOf(p.category).id; counts[id] = (counts[id] || 0) + 1; });
    const items = [{ id: "all", name: "All", count: state.projects.length }].concat(
      DIVISIONS.filter((d) => { return counts[d.id]; }).map((d) => { return { id: d.id, name: d.name, count: counts[d.id] }; })
    );
    if (!items.some((t) => { return t.id === state.divisionFilter; })) state.divisionFilter = "all";
    tabs.innerHTML = items.map((t) => {
      return '<button type="button" class="division-tab' + (t.id === state.divisionFilter ? " active" : "") + '" data-division="' + escapeAttr(t.id) + '">' +
        escapeHTML(t.name) + ' <span class="division-tab-count">' + t.count + "</span></button>";
    }).join("");
  }

  function isScheduled(p) {
    return Boolean(p.published && p.publish_at && new Date(p.publish_at).getTime() > Date.now());
  }
  function shortDate(iso) {
    return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  }

  function renderProjectList() {
    const wrap = $("projectList");
    $("projectCount").textContent = state.projects.length;
    const pub = state.projects.filter((p) => { return p.published; }).length;
    const sched = state.projects.filter(isScheduled).length;
    const statsEl = $("statsLine");
    if (statsEl) {
      statsEl.textContent = state.projects.length + " total · " + pub + " published · " + (state.projects.length - pub) + " drafts" + (sched ? " · " + sched + " scheduled" : "");
    }
    renderDivisionTabs();

    if (!state.projects.length) {
      wrap.innerHTML = '<div class="card"><p class="muted">No projects yet. Click “+ New Project” to create your first one.</p></div>';
      return;
    }

    wrap.innerHTML = "";
    DIVISIONS.forEach((d) => {
      if (state.divisionFilter !== "all" && state.divisionFilter !== d.id) return;
      const group = state.projects.filter((p) => { return divisionOf(p.category) === d; });
      if (!group.length) return;

      const head = document.createElement("div");
      head.className = "division-head";
      head.innerHTML = "<span>" + escapeHTML(d.name) + '</span><span class="count-badge">' + group.length + "</span>";
      wrap.appendChild(head);

      group.forEach((p, gi) => {
        const row = document.createElement("div");
        row.className = "project-row";
        row.innerHTML =
          '<img class="project-thumb" src="' + escapeAttr(coverOf(p) || "data:image/gif;base64,R0lGODlhAQABAAAAACw=") + '" alt="" />' +
          '<div class="project-main">' +
            '<div class="project-name">' + escapeHTML(p.title) + "</div>" +
            '<div class="project-sub">' +
              (isScheduled(p)
                ? '<span class="badge badge-scheduled">Goes live ' + escapeHTML(shortDate(p.publish_at)) + "</span>"
                : '<span class="badge ' + (p.published ? "badge-published" : "badge-draft") + '">' + (p.published ? "Published" : "Draft") + "</span>") +
              (coverOf(p) ? "" : '<span class="badge badge-warn">No cover image</span>') +
              (p.featured ? '<span class="badge badge-featured">Featured</span>' : "") +
              escapeHTML(p.category) + (p.year ? " · " + escapeHTML(p.year) : "") +
            "</div>" +
          "</div>" +
          '<div class="project-actions">' +
            '<button class="btn btn-ghost btn-sm" data-act="up" title="Move up"' + (gi === 0 ? " disabled" : "") + ">↑</button>" +
            '<button class="btn btn-ghost btn-sm" data-act="down" title="Move down"' + (gi === group.length - 1 ? " disabled" : "") + ">↓</button>" +
            '<label class="toggle' + (p.published ? " on" : "") + '" title="Publish / unpublish"><input type="checkbox" data-act="publish" style="display:none"' + (p.published ? " checked" : "") + " /></label>" +
            '<button class="btn btn-ghost btn-sm" data-act="preview" title="See it as visitors will">Preview</button>' +
            '<button class="btn btn-ghost btn-sm" data-act="link" title="Copy the public link">Link</button>' +
            '<button class="btn btn-ghost btn-sm" data-act="dup" title="Make a copy as a draft">Copy</button>' +
            '<button class="btn btn-ghost btn-sm" data-act="edit">Edit</button>' +
            '<button class="btn btn-danger btn-sm" data-act="delete">Delete</button>' +
          "</div>";

        row.addEventListener("click", (e) => {
          const act = e.target.closest("[data-act]");
          if (!act) return;
          const action = act.getAttribute("data-act");
          if (action === "edit") openEditor(p.id);
          else if (action === "publish") togglePublished(p);
          else if (action === "delete") deleteProject(p);
          else if (action === "preview") previewProject(p);
          else if (action === "link") copyProjectLink(p, act);
          else if (action === "dup") duplicateProject(p);
          else if (action === "up") moveProject(group, gi, -1);
          else if (action === "down") moveProject(group, gi, 1);
        });
        wrap.appendChild(row);
      });
    });
  }

  function togglePublished(p) {
    window.sb.from("projects")
      .update({ published: !p.published, updated_at: new Date().toISOString() })
      .eq("id", p.id)
      .then((res) => {
        if (res.error) throw res.error;
        p.published = !p.published;
        logActivity(p.published ? "Published project" : "Unpublished project", p.title);
        renderProjectList();
      })
      .catch((err) => { alert("Could not update: " + err.message); });
  }

  // Swap a project with its neighbour inside the same division, then
  // renumber the whole list 1..n so the public order always matches.
  function moveProject(group, gi, dir) {
    const other = gi + dir;
    if (other < 0 || other >= group.length) return;
    const a = group[gi], b = group[other];
    const order = state.projects.slice();
    const ia = order.indexOf(a), ib = order.indexOf(b);
    order[ia] = b;
    order[ib] = a;
    const jobs = [];
    order.forEach((p, i) => {
      const want = i + 1;
      if (p.sort_order !== want) jobs.push(window.sb.from("projects").update({ sort_order: want }).eq("id", p.id));
    });
    Promise.all(jobs).then((results) => {
      if (results.some((r) => { return r.error; })) { alert("Could not reorder."); }
      loadProjects();
    });
  }

  function deleteProject(p) {
    if (!confirm('Delete "' + p.title + '"? This also deletes its images. This cannot be undone.')) return;
    // Best effort: remove storage files under the project folder first.
    window.sb.storage.from(window.SUPABASE_BUCKET).list(p.id)
      .then((res) => {
        const files = (res.data || []).map((f) => { return p.id + "/" + f.name; });
        return files.length ? window.sb.storage.from(window.SUPABASE_BUCKET).remove(files) : null;
      })
      .then(() => {
        return window.sb.from("projects").delete().eq("id", p.id);
      })
      .then((res) => {
        if (res.error) throw res.error;
        logActivity("Deleted project", p.title);
        loadProjects();
      })
      .catch((err) => { alert("Could not delete: " + err.message); });
  }

  /* ============================================================
     PROJECT EXTRAS: preview, public link, duplicate, templates, log
     ============================================================ */
  function publicUrl(p, preview) {
    return new URL("../project.html?slug=" + encodeURIComponent(p.slug) + (preview ? "&preview=1" : ""), location.href).href;
  }
  function previewProject(p) {
    window.open(publicUrl(p, true), "_blank", "noopener");
  }
  function copyProjectLink(p, btn) {
    const url = publicUrl(p, false);
    const old = btn.textContent;
    const done = (msg) => { btn.textContent = msg; setTimeout(() => { btn.textContent = old; }, 1600); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(() => { done("Copied ✓"); }, () => { window.prompt("Copy this link:", url); });
    } else {
      window.prompt("Copy this link:", url);
    }
  }

  function duplicateProject(p) {
    if (!confirm('Make a draft copy of "' + p.title + '"? The text is copied; add the images to the copy yourself.')) return;
    let base = p.slug + "-copy", slug = base, n = 2;
    while (state.projects.some((x) => { return x.slug === slug; })) slug = base + "-" + n++;
    const nextOrder = state.projects.reduce((m, x) => { return Math.max(m, x.sort_order || 0); }, 0) + 1;
    window.sb.from("projects").insert({
      title: p.title + " (copy)", slug: slug, category: p.category, client: p.client, year: p.year,
      brief: p.brief, objective: p.objective, creative_direction: p.creative_direction, process: p.process,
      result: p.result, video_url: p.video_url, featured: false, published: false, sort_order: nextOrder,
      ...("services" in p ? { services: p.services, tools: p.tools, duration: p.duration, highlights: p.highlights, client_quote: p.client_quote, client_quote_by: p.client_quote_by } : {})
    }).select().single().then((res) => {
      if (res.error) throw res.error;
      logActivity("Duplicated project", p.title);
      return loadProjects().then(() => { openEditor(res.data.id); });
    }).catch((err) => { alert("Could not copy: " + err.message); });
  }

  // Starter text for common project types. Only fills boxes that are empty,
  // and the [square brackets] are reminders for you to replace.
  var TEMPLATES = {
    brand: { brief: "[Client name] needed a brand identity that [what they wanted]. They had [what they started with].", objective: "Create a recognisable identity that [goal], and works across [where it is used].", creative_direction: "I built the look around [idea]. Colours: [colours]. Type: [fonts].", process: "Research and moodboard, three logo directions, one refined route, then the full set of files and guidelines.", result: "[Client] now has a complete identity: [what was delivered]. [Result so far.]" },
    flyer: { brief: "[Client/event] needed a flyer for [event or offer] on [date].", objective: "Get people to notice it quickly and know [what to do next].", creative_direction: "A bold layout with [image/type idea] so the key message reads at a glance. Colours: [colours].", process: "Quick sketches, a first layout, then changes based on the client's feedback.", result: "Delivered print-ready and social versions. [Response or result.]" },
    video: { brief: "[Client] had [raw footage] and wanted a [type of video] for [where it will be shown].", objective: "Tell the story in [length] and keep people watching to the end.", creative_direction: "Pace: [fast/calm]. Colour grade: [look]. Music and sound: [choice]. Text and motion: [style].", process: "Sorted and selected footage, rough cut, music and sound, colour and graphics, then final export.", result: "Final video delivered in [formats]. [Views or reaction.]" },
    social: { brief: "[Client] needed a consistent set of posts for [platform] to [goal].", objective: "Make the page look professional and recognisable in the feed.", creative_direction: "A repeatable template with [colours/fonts/layout idea] so every post feels like the same brand.", process: "Designed a master template, adapted it for each post type, then delivered editable files.", result: "[Number] designs delivered. [Result so far.]" }
  };
  function insertTemplate() {
    const key = $("templateSelect").value;
    const t = TEMPLATES[key];
    if (!t) return;
    const map = { brief: "fBrief", objective: "fObjective", creative_direction: "fCreative", process: "fProcess", result: "fResult" };
    let filled = 0;
    Object.keys(map).forEach((k) => {
      const box = $(map[k]);
      if (!box.value.trim()) { box.value = t[k]; filled++; }
    });
    $("templateStatus").textContent = filled
      ? "Added starter text to " + filled + " empty box" + (filled > 1 ? "es" : "") + ". Replace everything in [square brackets]."
      : "All boxes already have text, so nothing was changed.";
  }

  // Quietly records what you did (shown in Overview and Account). Never blocks anything.
  function logActivity(action, detail) {
    if (!(window.sb && window.SUPABASE_CONFIGURED)) return;
    try {
      window.sb.from("activity_log").insert({ action: action, detail: detail ? String(detail).slice(0, 280) : null })
        .then(() => {}, () => {});
    } catch (e) {}
  }

  function loadActivityLog() {
    const box = $("activityFull");
    if (!box) return;
    window.sb.from("activity_log").select("*").order("created_at", { ascending: false }).limit(50).then((res) => {
      if (res.error) { box.innerHTML = '<li class="muted">Could not load the log.</li>'; return; }
      const rows = res.data || [];
      box.innerHTML = rows.length ? rows.map((r) => {
        return "<li><span>" + escapeHTML(r.action) + (r.detail ? " — " + escapeHTML(r.detail) : "") + '</span><time class="muted small">' + escapeHTML(niceTime(r.created_at)) + "</time></li>";
      }).join("") : '<li class="muted">Nothing recorded yet. Your changes will appear here.</li>';
    });
  }

  function niceTime(iso) {
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, { day: "numeric", month: "short" }) + " · " + d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  }

  /* ============================================================
     EDITOR
     ============================================================ */
  function showList() {
    $("editorView").hidden = true;
    $("listView").hidden = false;
    state.editingId = null;
    loadProjects();
  }

  function openEditor(projectId) {
    state.editingId = projectId;
    state.editingImages = [];

    const form = $("projectForm");
    form.reset();
    delete $("fSlug").dataset.dirty;
    $("formError").hidden = true;
    $("saveStatus").textContent = "";
    $("uploadStatus").textContent = "";
    $("imageInput").value = "";
    $("templateStatus").textContent = "";
    $("templateSelect").value = "";
    $("fPublishAt").value = "";
    $("storyMeter").textContent = "";
    $("previewBtn").hidden = !projectId;
    $("copyLinkBtn").hidden = !projectId;

    if (projectId) {
      const p = state.projects.find((x) => { return x.id === projectId; });
      if (!p) { showList(); return; }
      $("editorTitle").textContent = "Edit Project";
      $("fTitle").value = p.title || "";
      $("fSlug").value = p.slug || "";
      $("fSlug").dataset.dirty = "1";
      setCategoryValue(p.category);
      $("fClient").value = p.client || "";
      $("fYear").value = p.year || "";
      $("fBrief").value = p.brief || "";
      $("fObjective").value = p.objective || "";
      $("fCreative").value = p.creative_direction || "";
      $("fProcess").value = p.process || "";
      $("fResult").value = p.result || "";
      $("fVideo").value = p.video_url || "";
      $("fServices").value = p.services || "";
      $("fTools").value = p.tools || "";
      $("fDuration").value = p.duration || "";
      $("fHighlights").value = p.highlights || "";
      $("fQuote").value = p.client_quote || "";
      $("fQuoteBy").value = p.client_quote_by || "";
      $("fFeatured").checked = Boolean(p.featured);
      $("fPublished").checked = Boolean(p.published);
      $("fPublishAt").value = p.publish_at ? toLocalInput(p.publish_at) : "";
      loadEditorImages(projectId);
    } else {
      $("editorTitle").textContent = "New Project";
      $("fYear").value = String(new Date().getFullYear());
      $("fVideo").value = "";
      $("imagesHint").textContent = "Save the project first, then upload images.";
      $("addImagesBtn").disabled = true;
      $("addVideoBtn").disabled = true;
      $("imagesList").innerHTML = '<p class="muted small">Save the project first to upload images.</p>';
    }

    $("listView").hidden = true;
    $("editorView").hidden = false;
    updateStoryMeter();
    window.scrollTo(0, 0);
  }

  // Tells you how complete the case study is, so thin projects are easy to spot.
  function updateStoryMeter() {
    const ids = ["fBrief", "fObjective", "fCreative", "fProcess", "fResult"];
    const done = ids.filter((id) => { return $(id).value.trim().length > 20; }).length;
    let msg = done + " of 5 story sections written";
    if (done === 5) msg += " — a full case study ✓";
    else if (done < 3) msg += " — projects with at least 3 sections read as real case studies";
    $("storyMeter").textContent = msg;
  }

  // <input type="datetime-local"> wants local time without a zone
  function toLocalInput(iso) {
    const d = new Date(iso);
    const pad = (n) => { return (n < 10 ? "0" : "") + n; };
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  function saveProject(e) {
    e.preventDefault();
    const errorBox = $("formError");
    errorBox.hidden = true;

    const title = $("fTitle").value.trim();
    if (!title) { showError(errorBox, "Title is required."); return; }

    const slug = slugify($("fSlug").value || title);
    const payload = {
      title: title,
      slug: slug,
      category: $("fCategory").value,
      client: $("fClient").value.trim(),
      year: $("fYear").value.trim(),
      brief: $("fBrief").value.trim(),
      objective: $("fObjective").value.trim(),
      creative_direction: $("fCreative").value.trim(),
      process: $("fProcess").value.trim(),
      result: $("fResult").value.trim(),
      video_url: $("fVideo").value.trim(),
      featured: $("fFeatured").checked,
      published: $("fPublished").checked,
      publish_at: $("fPublishAt").value ? new Date($("fPublishAt").value).toISOString() : null,
      updated_at: new Date().toISOString()
    };
    const extras = {
      services: $("fServices").value.trim(),
      tools: $("fTools").value.trim(),
      duration: $("fDuration").value.trim(),
      highlights: $("fHighlights").value.trim(),
      client_quote: $("fQuote").value.trim(),
      client_quote_by: $("fQuoteBy").value.trim()
    };
    const hasExtras = Object.keys(extras).some((k) => { return extras[k]; });
    // Only send the new fields once the database has them (see sql/upgrade-case-studies.sql).
    const dbHasExtras = state.projects.length ? ("services" in state.projects[0]) : true;
    if (dbHasExtras) Object.assign(payload, extras);
    else if (hasExtras) {
      showError(errorBox, "The case-study details need a one-time database update first. Run the new SQL file (upgrade-case-studies.sql), then save again.");
      return;
    }

    // Don't publish starter text that still has [placeholders] in it.
    if (payload.published) {
      const leftover = [payload.brief, payload.objective, payload.creative_direction, payload.process, payload.result]
        .some((t) => { return /\[[^\]]{2,}\]/.test(t || ""); });
      if (leftover && !confirm("Some text still has [square brackets] from the starter text. Publish anyway?")) return;
    }

    const btn = $("saveBtn");
    btn.disabled = true;
    btn.textContent = "Saving…";

    const done = (id, isNew) => {
      btn.disabled = false;
      btn.textContent = "Save Project";
      $("saveStatus").textContent = "Saved ✓";
      $("previewBtn").hidden = false;
      $("copyLinkBtn").hidden = false;
      logActivity(isNew ? "Created project" : "Edited project", title);
      state.editingId = id;
      $("editorTitle").textContent = "Edit Project";
      $("addImagesBtn").disabled = false;
      $("addVideoBtn").disabled = false;
      $("imagesHint").textContent = "Upload the cover first — the first image is used as the project cover.";
      if (isNew) {
        // Refresh stored project list so "Back to list" shows the new item.
        state.projects.push(Object.assign({ id: id }, payload, { project_images: [] }));
      }
    };
    const fail = (err) => {
      btn.disabled = false;
      btn.textContent = "Save Project";
      showError(errorBox, err.message || "Could not save the project.");
    };

    if (state.editingId) {
      window.sb.from("projects").update(payload).eq("id", state.editingId)
        .then((res) => { if (res.error) throw res.error; done(state.editingId, false); })
        .catch(fail);
    } else {
      // New project: find the next sort_order, then insert.
      const nextOrder = state.projects.reduce((max, p) => { return Math.max(max, p.sort_order || 0); }, 0) + 1;
      payload.sort_order = nextOrder;
      window.sb.from("projects").insert(payload).select().single()
        .then((res) => {
          if (res.error) throw res.error;
          done(res.data.id, true);
        })
        .catch(fail);
    }
  }

  function showError(box, msg) {
    box.textContent = msg;
    box.hidden = false;
  }

  /* ============================================================
     IMAGE MANAGEMENT
     ============================================================ */
  function loadEditorImages(projectId) {
    $("imagesList").innerHTML = '<p class="muted small">Loading images…</p>';
    $("addImagesBtn").disabled = false;
    $("addVideoBtn").disabled = false;
    window.sb.from("project_images")
      .select("*")
      .eq("project_id", projectId)
      .order("image_order", { ascending: true })
      .then((res) => {
        if (res.error) throw res.error;
        state.editingImages = res.data || [];
        renderEditorImages();
      })
      .catch((err) => {
        $("imagesList").innerHTML = '<p class="muted small">Could not load images: ' + escapeHTML(err.message) + "</p>";
      });
  }

  function renderEditorImages() {
    const list = $("imagesList");
    if (!state.editingImages.length) {
      list.innerHTML = '<p class="muted small">No images yet. Upload your cover image first.</p>';
      return;
    }
    list.innerHTML = "";
    state.editingImages.forEach((img, i) => {
      const item = document.createElement("div");
      item.className = "image-item";
      item.innerHTML =
        '<img src="' + escapeAttr(img.image_url) + '" alt="" />' +
        '<span class="img-label">' + escapeHTML(fileNameOf(img.image_url)) + "</span>" +
        (i === 0 ? '<span class="cover-tag">Cover</span>' : "") +
        '<button class="icon-btn" data-act="up" title="Move up"' + (i === 0 ? " disabled" : "") + ">↑</button>" +
        '<button class="icon-btn" data-act="down" title="Move down"' + (i === state.editingImages.length - 1 ? " disabled" : "") + ">↓</button>" +
        '<button class="icon-btn danger" data-act="del" title="Delete image">×</button>' +
        '<input class="alt-input" type="text" maxlength="300" placeholder="Describe this image (helps Google and screen readers)" value="' + escapeAttr(img.alt_text || "") + '" aria-label="Image description" />';

      const altBox = item.querySelector(".alt-input");
      altBox.addEventListener("change", () => {
        const v = altBox.value.trim();
        window.sb.from("project_images").update({ alt_text: v || null }).eq("id", img.id).then((res) => {
          if (res.error) { alert("Could not save the description: " + res.error.message); return; }
          img.alt_text = v;
          altBox.classList.add("saved");
          setTimeout(() => { altBox.classList.remove("saved"); }, 1200);
        });
      });

      item.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-act]");
        if (!btn) return;
        const act = btn.getAttribute("data-act");
        if (act === "del") deleteImage(img, i);
        else if (act === "up") moveImage(i, -1);
        else if (act === "down") moveImage(i, 1);
      });
      list.appendChild(item);
    });
  }

  function uploadImages(e) {
    const files = Array.prototype.slice.call(e.target.files || []);
    if (!files.length || !state.editingId) return;
    const status = $("uploadStatus");
    const nextOrder = state.editingImages.reduce((m, im) => { return Math.max(m, im.image_order || 0); }, -1) + 1;
    let uploaded = 0;

    let saved = 0;
    files.forEach((original, idx) => {
      status.textContent = "Preparing " + (idx + 1) + " / " + files.length + "…";
      const optimise = $("optimiseImages").checked ? optimiseImage(original) : Promise.resolve(original);
      let file = original;
      optimise.then((f) => {
        file = f;
        saved += Math.max(0, original.size - f.size);
        const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
        const path = state.editingId + "/" + Date.now() + "-" + idx + "-" + slugify(file.name.replace(/\.[^.]+$/, "")) + "." + ext;
        status.textContent = "Uploading " + (uploaded + 1) + " / " + files.length + "…";
        return window.sb.storage.from(window.SUPABASE_BUCKET).upload(path, file, { cacheControl: "31536000", upsert: false }).then((res) => { res.__path = path; return res; });
      })
        .then((res) => {
          const path = res.__path;
          if (res.error) throw res.error;
          const pub = window.sb.storage.from(window.SUPABASE_BUCKET).getPublicUrl(path);
          return window.sb.from("project_images").insert({
            project_id: state.editingId,
            image_url: pub.data.publicUrl,
            image_order: nextOrder + idx
          });
        })
        .then((res) => {
          if (res.error) throw res.error;
          uploaded++;
          if (uploaded === files.length) {
            status.textContent = "Upload complete ✓" + (saved > 50000 ? " — images shrunk by " + Math.round(saved / 1024) + " KB so the site loads faster." : "");
            logActivity("Uploaded images", files.length + " to " + ((state.projects.find((x) => { return x.id === state.editingId; }) || {}).title || "a project"));
            $("imageInput").value = "";
            loadEditorImages(state.editingId);
          }
        })
        .catch((err) => {
          status.textContent = "Upload failed: " + err.message;
        });
    });
  }

  // Shrinks big photos (max 2400px on the long side, WebP) so pages load fast.
  // Falls back to the original file if anything goes wrong or it wouldn't be smaller.
  function optimiseImage(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || !window.createImageBitmap) return Promise.resolve(file);
    return createImageBitmap(file).then((bmp) => {
      const MAX = 2400, r = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
      const w = Math.max(1, Math.round(bmp.width * r)), h = Math.max(1, Math.round(bmp.height * r));
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      c.getContext("2d").drawImage(bmp, 0, 0, w, h);
      if (bmp.close) bmp.close();
      return new Promise(function (resolve) {
        c.toBlob((blob) => {
          if (!blob || blob.type !== "image/webp" || (r === 1 && blob.size >= file.size * 0.95)) { resolve(file); return; }
          resolve(new File([blob], file.name.replace(/\.[^.]+$/, "") + ".webp", { type: "image/webp" }));
        }, "image/webp", 0.86);
      });
    }).catch(() => { return file; });
  }

  function uploadVideo(e) {
    const file = (e.target.files || [])[0];
    if (!file || !state.editingId) return;
    const status = $("uploadStatus");
    const ext = (file.name.split(".").pop() || "mp4").toLowerCase();
    const path = state.editingId + "/" + Date.now() + "-video." + ext;
    status.textContent = "Uploading video…";

    window.sb.storage.from(window.SUPABASE_BUCKET).upload(path, file, { cacheControl: "3600", upsert: false })
      .then((res) => {
        if (res.error) throw res.error;
        const pub = window.sb.storage.from(window.SUPABASE_BUCKET).getPublicUrl(path);
        $("fVideo").value = pub.data.publicUrl;
        status.textContent = "Video uploaded ✓ — remember to click Save Project.";
        $("videoInput").value = "";
      })
      .catch((err) => {
        status.textContent = "Video upload failed: " + err.message;
      });
  }

  function deleteImage(img, index) {
    if (!confirm("Delete this image?")) return;
    // Best effort storage cleanup, then remove the DB row.
    const pathPart = "/" + window.SUPABASE_BUCKET + "/";
    const idxUrl = img.image_url.indexOf(pathPart);
    const storagePath = idxUrl !== -1 ? img.image_url.substring(idxUrl + pathPart.length).split("?")[0] : null;

    const removeRow = () => {
      return window.sb.from("project_images").delete().eq("id", img.id);
    };
    const finish = () => {
      state.editingImages.splice(index, 1);
      renderEditorImages();
    };
    if (storagePath) {
      window.sb.storage.from(window.SUPABASE_BUCKET).remove([storagePath]).then(removeRow).then(finish)
        .catch(() => { removeRow().then(finish); });
    } else {
      removeRow().then(finish).catch((err) => { alert("Could not delete: " + err.message); });
    }
  }

  function moveImage(index, dir) {
    const other = index + dir;
    if (other < 0 || other >= state.editingImages.length) return;
    const a = state.editingImages[index], b = state.editingImages[other];
    Promise.all([
      window.sb.from("project_images").update({ image_order: b.image_order }).eq("id", a.id),
      window.sb.from("project_images").update({ image_order: a.image_order }).eq("id", b.id)
    ]).then(() => {
      const tmp = a.image_order; a.image_order = b.image_order; b.image_order = tmp;
      const arr = state.editingImages;
      arr[index] = b; arr[other] = a;
      renderEditorImages();
    });
  }

  /* ============================================================
     INBOX (contact form messages)
     ============================================================ */
  function loadInboxCount() {
    if (!(window.sb && window.SUPABASE_CONFIGURED)) return;
    window.sb.from("messages")
      .select("id, read")
      .eq("read", false)
      .then((res) => {
        if (res.error) return; // table may not exist yet — ignore quietly
        const badge = $("inboxCount");
        if (!badge) return;
        const unread = (res.data || []).length;
        badge.textContent = unread;
        badge.hidden = unread === 0;
      });
  }

  var STATUS_LABELS = { "new": "New", in_progress: "In progress", replied: "Replied", booked: "Booked", closed: "Closed" };

  function loadInbox() {
    const list = $("inboxList");
    if (!list) return;
    if (!(window.sb && window.SUPABASE_CONFIGURED)) {
      list.innerHTML = '<p class="muted">Connect Supabase first (see the README) — then contact-form messages will appear here.</p>';
      return;
    }
    return window.sb.from("messages")
      .select("*")
      .order("created_at", { ascending: false })
      .then((res) => {
        if (res.error) throw res.error;
        state.messages = res.data || [];
        renderInbox();
        loadInboxCount();
        return state.messages;
      })
      .catch((err) => {
        list.innerHTML = '<p class="muted">Could not load messages: ' + escapeHTML(err.message) + "</p>";
        return [];
      });
  }

  function isOpenMessage(m) { return (m.status || "new") === "new" || m.status === "in_progress"; }

  function waDigits(phone) {
    let d = String(phone || "").replace(/\D/g, "");
    if (d.charAt(0) === "0") d = "233" + d.slice(1);   // local Ghana number
    return d;
  }

  function renderInbox() {
    const list = $("inboxList");
    const all = state.messages;

    // filter chips with counts
    const counts = { all: all.length, open: all.filter(isOpenMessage).length };
    ["replied", "booked", "closed"].forEach((k) => { counts[k] = all.filter((m) => { return m.status === k; }).length; });
    const chips = [["all", "All"], ["open", "Needs a reply"], ["replied", "Replied"], ["booked", "Booked"], ["closed", "Closed"]];
    $("inboxFilters").innerHTML = chips.map((c) => {
      return '<button type="button" class="division-tab' + (state.inboxFilter === c[0] ? " active" : "") + '" data-filter="' + c[0] + '">' +
        c[1] + ' <span class="division-tab-count">' + counts[c[0]] + "</span></button>";
    }).join("");

    const q = state.inboxSearch;
    const msgs = all.filter((m) => {
      if (state.inboxFilter === "open" && !isOpenMessage(m)) return false;
      if ((["replied", "booked", "closed"]).includes(state.inboxFilter) && m.status !== state.inboxFilter) return false;
      if (q) {
        const hay = [m.name, m.email, m.phone, m.message, m.note].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!all.length) {
      list.innerHTML = '<div class="card"><p class="muted">No messages yet. When someone uses the contact form on your website, it will show up here.</p></div>';
      return;
    }
    if (!msgs.length) {
      list.innerHTML = '<div class="card"><p class="muted">No messages match this filter.</p></div>';
      return;
    }
    list.innerHTML = "";
    msgs.forEach((m) => {
      const item = document.createElement("div");
      item.className = "card message-card" + (m.read ? "" : " message-unread");
      const date = m.created_at ? new Date(m.created_at) : null;
      const dateStr = date ? date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) + " · " + date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) : "";
      const first = String(m.name || "").trim().split(/\s+/)[0] || "there";
      const mailto = "mailto:" + encodeURIComponent(m.email || "") + "?subject=" + encodeURIComponent("Re: your message to Kobby") +
        "&body=" + encodeURIComponent("Hi " + first + ",\n\nThanks for getting in touch.\n\n");
      const wa = m.phone ? "https://wa.me/" + waDigits(m.phone) + "?text=" + encodeURIComponent("Hi " + first + ", it's Kobby. Thanks for your message about your project.") : "";
      const status = m.status || "new";
      item.innerHTML =
        '<div class="message-head">' +
          '<div class="message-who">' +
            (m.read ? "" : '<span class="dot-new" title="Unread"></span>') +
            "<strong>" + escapeHTML(m.name || "Anonymous") + "</strong>" +
            '<a class="message-email" href="mailto:' + escapeAttr(encodeURIComponent(m.email || "")) + '">' + escapeHTML(m.email || "") + "</a>" +
            (m.phone ? '<span class="muted small">' + escapeHTML(m.phone) + "</span>" : "") +
          "</div>" +
          '<span class="muted small">' + escapeHTML(dateStr) + "</span>" +
        "</div>" +
        '<p class="message-body">' + escapeHTML(m.message || "").replace(/\n/g, "<br />") + "</p>" +
        '<div class="message-tools">' +
          '<label class="status-pick"><span class="muted small">Status</span><select data-act="status" class="status-' + status + '">' +
            Object.keys(STATUS_LABELS).map((k) => { return '<option value="' + k + '"' + (k === status ? " selected" : "") + ">" + STATUS_LABELS[k] + "</option>"; }).join("") +
          "</select></label>" +
          '<a class="btn btn-secondary btn-sm" data-act="reply" href="' + escapeAttr(mailto) + '">Reply by email</a>' +
          (wa ? '<a class="btn btn-secondary btn-sm" data-act="reply" target="_blank" rel="noopener" href="' + escapeAttr(wa) + '">WhatsApp</a>' : "") +
          (m.read ? "" : '<button class="btn btn-ghost btn-sm" data-act="read">Mark read</button>') +
          '<button class="btn btn-danger btn-sm" data-act="del">Delete</button>' +
        "</div>" +
        '<label class="field note-field"><span>Private note (only you can see this)</span>' +
          '<textarea rows="2" maxlength="1000" data-act="note" placeholder="e.g. Wants a logo, budget GHS 1,000, call Friday">' + escapeHTML(m.note || "") + "</textarea></label>";

      item.addEventListener("click", (e) => {
        const act = e.target.closest("[data-act]");
        if (!act) return;
        const action = act.getAttribute("data-act");
        if (action === "read") updateMessage(m, { read: true });
        else if (action === "del") deleteMessageRow(m);
        else if (action === "reply" && (m.status || "new") === "new") updateMessage(m, { status: "in_progress" }, true);
      });
      item.addEventListener("change", (e) => {
        const sel = e.target.closest('select[data-act="status"]');
        if (sel) updateMessage(m, { status: sel.value });
      });
      const note = item.querySelector('textarea[data-act="note"]');
      note.addEventListener("blur", () => {
        const v = note.value.trim();
        if (v === (m.note || "")) return;
        updateMessage(m, { note: v || null }, true);
      });
      list.appendChild(item);
    });
  }

  // quiet = don't redraw the list (used while typing a note or opening a reply)
  function updateMessage(m, patch, quiet) {
    patch = Object.assign({}, patch);
    if (patch.status && patch.status !== "new") patch.read = true;
    if (patch.status === "replied" && !m.replied_at) patch.replied_at = new Date().toISOString();
    return window.sb.from("messages").update(patch).eq("id", m.id)
      .then((res) => {
        if (res.error) throw res.error;
        Object.assign(m, patch);
        if (patch.status) logActivity("Message marked " + STATUS_LABELS[patch.status].toLowerCase(), m.name || m.email);
        loadInboxCount();
        if (!quiet) renderInbox();
      })
      .catch((err) => { alert("Could not update: " + err.message); });
  }

  function deleteMessageRow(m) {
    if (!confirm("Delete this message from " + (m.name || m.email || "anonymous") + "?")) return;
    window.sb.from("messages")
      .delete()
      .eq("id", m.id)
      .then((res) => {
        if (res.error) throw res.error;
        state.messages = state.messages.filter((x) => { return x.id !== m.id; });
        logActivity("Deleted message", m.name || m.email);
        loadInboxCount();
        renderInbox();
      })
      .catch((err) => { alert("Could not delete: " + err.message); });
  }

  /* ============================================================
     ACCOUNT (password, backup, sessions)
     ============================================================ */
  function changePassword(e) {
    e.preventDefault();
    const errBox = $("pwError");
    errBox.hidden = true;
    $("pwStatus").textContent = "";

    const current = $("pwCurrent").value;
    const next = $("pwNew").value;
    const confirm = $("pwConfirm").value;

    if (next.length < 12) { showError(errBox, "New password must be at least 12 characters. A few random words joined together works well."); return; }
    if (next !== confirm) { showError(errBox, "New passwords do not match."); return; }
    if (next === current) { showError(errBox, "The new password is the same as the current one."); return; }

    const btn = $("pwSaveBtn");
    btn.disabled = true;
    btn.textContent = "Updating…";

    // Verify the current password by signing in, then update.
    window.sb.auth.getSession()
      .then((res) => {
        const email = res.data.session.user.email;
        return window.sb.auth.signInWithPassword({ email: email, password: current });
      })
      .then((res) => {
        if (res.error) throw new Error("Current password is incorrect.");
        return window.sb.auth.updateUser({ password: next });
      })
      .then((res) => {
        if (res.error) throw res.error;
        btn.disabled = false;
        btn.textContent = "Update Password";
        $("passwordForm").reset();
        $("pwStatus").textContent = "Password updated ✓";
      })
      .catch((err) => {
        btn.disabled = false;
        btn.textContent = "Update Password";
        showError(errBox, err.message || "Could not update the password.");
      });
  }

  /* ============================================================
     TWO-STEP SIGN-IN (authenticator app)
     ============================================================ */
  function initMfaCard() {
    const stateEl = $("mfaState"), enrollBox = $("mfaEnroll"), startBtn = $("mfaStart"), offBtn = $("mfaOff");
    let pending = null;   // factor being set up

    function refresh() {
      enrollBox.hidden = true;
      startBtn.hidden = offBtn.hidden = true;
      window.sb.auth.mfa.listFactors().then((r) => {
        if (r.error) throw r.error;
        const active = ((r.data && r.data.totp) || []).filter((f) => { return f.status === "verified"; })[0];
        if (active) {
          stateEl.textContent = "On ✓ — signing in needs your password and a code from your authenticator app.";
          offBtn.hidden = false;
          offBtn.setAttribute("data-factor", active.id);
        } else {
          stateEl.textContent = "Off — only your password protects the admin. Turning this on is strongly recommended.";
          startBtn.hidden = false;
        }
      }).catch(() => { stateEl.textContent = "Could not check two-step sign-in right now."; });
    }

    startBtn.addEventListener("click", () => {
      const err = $("mfaEnrollError"); err.hidden = true;
      startBtn.disabled = true;
      // remove leftovers from an abandoned earlier attempt, then start fresh
      window.sb.auth.mfa.listFactors().then((r) => {
        const stale = ((r.data && r.data.all) || []).filter((f) => { return f.status !== "verified"; });
        return Promise.all(stale.map((f) => { return window.sb.auth.mfa.unenroll({ factorId: f.id }); }));
      }).then(() => {
        return window.sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "Authenticator " + new Date().toISOString().slice(0, 10) + "-" + Math.random().toString(36).slice(2, 6) });
      }).then((r) => {
        startBtn.disabled = false;
        if (r.error) throw r.error;
        pending = r.data;
        $("mfaQr").src = r.data.totp.qr_code;
        $("mfaSecret").textContent = r.data.totp.secret;
        $("mfaEnrollCode").value = "";
        enrollBox.hidden = false;
        startBtn.hidden = true;
        $("mfaEnrollCode").focus();
      }).catch((e) => {
        startBtn.disabled = false;
        err.textContent = "Could not start setup: " + ((e && e.message) || e);
        err.hidden = false; enrollBox.hidden = false;
      });
    });

    $("mfaEnrollCancel").addEventListener("click", () => {
      const f = pending; pending = null;
      if (f) window.sb.auth.mfa.unenroll({ factorId: f.id }).then(refresh, refresh); else refresh();
    });

    $("mfaEnrollConfirm").addEventListener("click", () => {
      const err = $("mfaEnrollError"); err.hidden = true;
      const code = $("mfaEnrollCode").value.replace(/\s/g, "");
      if (!pending) return;
      if (!/^\d{6}$/.test(code)) { err.textContent = "Enter the 6 digits shown in your authenticator app."; err.hidden = false; return; }
      window.sb.auth.mfa.challenge({ factorId: pending.id }).then((c) => {
        if (c.error) throw c.error;
        return window.sb.auth.mfa.verify({ factorId: pending.id, challengeId: c.data.id, code: code });
      }).then((v) => {
        if (v.error) throw v.error;
        pending = null;
        logActivity("Turned on two-step sign-in", "");
        refresh();
      }).catch((e) => {
        err.textContent = "That code didn't work. Check the app and try the newest code. (" + ((e && e.message) || e) + ")";
        err.hidden = false;
      });
    });

    offBtn.addEventListener("click", () => {
      if (!confirm("Turn off two-step sign-in? Your admin will then be protected by your password only.")) return;
      window.sb.auth.mfa.unenroll({ factorId: offBtn.getAttribute("data-factor") }).then((r) => {
        if (r.error) { alert("Could not turn it off: " + r.error.message); return; }
        logActivity("Turned off two-step sign-in", "");
        refresh();
      });
    });

    refresh();
  }

  function exportBackup() {
    const status = $("exportStatus");
    status.textContent = "Preparing backup…";
    const grab = (table, sel, order) => {
      let q = window.sb.from(table).select(sel || "*");
      if (order) q = q.order(order, { ascending: true });
      return q.then((res) => { if (res.error) throw new Error(table + ": " + res.error.message); return res.data || []; });
    };
    Promise.all([
      grab("projects", "*, project_images(*)", "sort_order"),
      grab("messages", "*", "created_at"),
      grab("testimonials", "*", "sort_order"),
      grab("clients", "*", "sort_order"),
      grab("packages", "*", "sort_order"),
      grab("site_settings"),
      grab("blog_posts", "*", "publish_on")
    ]).then((r) => {
      const data = {
        exported_at: new Date().toISOString(),
        project_count: r[0].length,
        projects: r[0], messages: r[1], testimonials: r[2], clients: r[3], packages: r[4], site_settings: r[5], blog_posts: r[6]
      };
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "portfolio-backup-" + new Date().toISOString().slice(0, 10) + ".json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      status.textContent = "Backup downloaded ✓";
      logActivity("Downloaded a backup", "");
    }).catch((err) => {
      status.textContent = "Backup failed: " + err.message;
    });
  }

  function signOutAll() {
    if (!confirm("Sign out from ALL devices? You will need to sign in again everywhere.")) return;
    window.sb.auth.signOut({ scope: "global" }).then(() => {
      location.href = "index.html";
    });
  }

  /* ============================================================
     HELPERS
     ============================================================ */
  function slugify(str) {
    return String(str).toLowerCase().trim()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/[\s_-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "project";
  }

  function fileNameOf(url) {
    try { return decodeURIComponent(url.split("/").pop().split("?")[0]); }
    catch (e) { return url; }
  }

  function escapeHTML(str) {
    return String(str).replace(/[&<>"']/g, (c) => {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function escapeAttr(str) { return escapeHTML(str); }

  /* ============================================================
     SHARED WITH js panels (admin/panels.js)
     ============================================================ */
  window.Admin = {
    $: $, state: state, esc: escapeHTML, attr: escapeAttr, slugify: slugify, log: logActivity,
    niceTime: niceTime, loadProjects: loadProjects, loadMessages: loadInbox, isScheduled: isScheduled,
    publicUrl: publicUrl, optimiseImage: optimiseImage, toLocalInput: toLocalInput
  };
  window.AdminPanels = window.AdminPanels || {};

  /* ============================================================
     BOOT
     ============================================================ */
  document.addEventListener("DOMContentLoaded", () => {
    if (page === "login") initLogin();
    else if (page === "dashboard") initDashboard();
  });
})();
