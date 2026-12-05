/* ============================================================
   KOBBY — Portfolio
   contact.js — contact form (saves to Supabase "messages"),
   copy-email button
   ============================================================ */

(function () {
  "use strict";

  /* ---------- Copy email ---------- */
  document.querySelectorAll("[data-copy-email]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const email = btn.getAttribute("data-copy-email") || "";
      const done = () => {
        const old = btn.textContent;
        btn.textContent = "Copied ✓";
        setTimeout(() => { btn.textContent = old; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(email).then(done, () => {});
      }
    });
  });

  /* ---------- Contact form ---------- */
  const form = document.getElementById("contactForm");
  if (!form) return;

  const status = document.getElementById("cfStatus");
  const submitBtn = document.getElementById("cfSubmit");
  const doneBox = document.getElementById("cfDone");

  function setStatus(msg, isError) {
    status.textContent = msg;
    status.classList.toggle("error", Boolean(isError));
  }

  // Mark the field that needs fixing and move keyboard / screen-reader focus to it.
  function flag(id) {
    ["cfName", "cfEmail", "cfMessage"].forEach((f) => {
      const el = document.getElementById(f);
      if (el) el.removeAttribute("aria-invalid");
    });
    const box = document.getElementById(id);
    if (box) { box.setAttribute("aria-invalid", "true"); box.focus(); }
  }

  function validEmail(v) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();

    const name = document.getElementById("cfName").value.trim();
    const email = document.getElementById("cfEmail").value.trim();
    const message = document.getElementById("cfMessage").value.trim();
    const phone = (document.getElementById("cfPhone") || { value: "" }).value.trim();
    const company = document.getElementById("cfCompany").value; // honeypot

    status.hidden = false;
    if (!name || !message) { setStatus("Please fill in your name and message.", true); flag(!name ? "cfName" : "cfMessage"); return; }
    if (!validEmail(email)) { setStatus("Please enter a valid email address.", true); flag("cfEmail"); return; }
    if (message.length < 10) { setStatus("Your message is a little short — tell me a bit more.", true); flag("cfMessage"); return; }

    // Bots fill the hidden field — silently pretend success.
    if (company) {
      form.hidden = true;
      doneBox.hidden = false;
      return;
    }

    submitBtn.disabled = true;
    setStatus("Sending…", false);

    const finish = () => {
      form.hidden = true;
      doneBox.hidden = false;
      window.scrollTo({ top: doneBox.getBoundingClientRect().top + window.pageYOffset - 120, behavior: "smooth" });
    };

    if (!(window.sb && window.SUPABASE_CONFIGURED)) {
      // Supabase not set up: fall back to the visitor's email app.
      const subject = encodeURIComponent("Project enquiry from " + name);
      const body = encodeURIComponent(message + "\n\n— " + name + " (" + email + ")");
      window.location.href = "mailto:bruhkobby707@gmail.com?subject=" + subject + "&body=" + body;
      submitBtn.disabled = false;
      setStatus("", false);
      return;
    }

    window.sb.from("messages")
      .insert(phone ? { name: name, email: email, message: message, phone: phone } : { name: name, email: email, message: message })
      .then((res) => {
        if (res.error) throw res.error;
        finish();
      })
      .catch((err) => {
        submitBtn.disabled = false;
        setStatus("Sorry — sending failed (" + (err.message || "unknown error") + "). Please email me directly at bruhkobby707@gmail.com.", true);
      });
  });
})();
