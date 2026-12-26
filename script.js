/* =============================================================
   Christ Mission School — Interactive behaviors
   - Mobile nav toggle
   - Sticky header shadow on scroll
   - Smooth in-page anchors
   - Active nav link highlighting on scroll
   - IntersectionObserver reveal animations
   ============================================================= */

(function () {
  "use strict";

  /* ---------- Mobile nav toggle ---------- */
  const navToggle = document.getElementById("navToggle");
  const nav = document.getElementById("primaryNav");

  if (navToggle && nav) {
    const navList = nav.querySelector(".nav__list");
    const headerCtas = document.querySelector(".header-ctas");
    if (navList && headerCtas) {
      const ctasLi = document.createElement("li");
      ctasLi.className = "mobile-ctas-item";
      const ctasClone = headerCtas.cloneNode(true);
      ctasClone.className = "mobile-ctas";
      ctasLi.appendChild(ctasClone);
      navList.appendChild(ctasLi);
    }

    function closeNav() {
      if (!nav.classList.contains("is-open")) return;
      nav.classList.remove("is-open");
      navToggle.classList.remove("is-open");
      navToggle.setAttribute("aria-expanded", "false");
      navToggle.setAttribute("aria-label", "Open menu");
    }

    navToggle.addEventListener("click", function () {
      const open = nav.classList.toggle("is-open");
      navToggle.classList.toggle("is-open", open);
      navToggle.setAttribute("aria-expanded", String(open));
      navToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    });

    nav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", closeNav);
    });

    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") closeNav();
    });

    document.addEventListener("click", function (ev) {
      if (!nav.classList.contains("is-open")) return;
      if (!nav.contains(ev.target) && !navToggle.contains(ev.target)) {
        closeNav();
      }
    });
  }

  /* ---------- Sticky header shadow on scroll ---------- */
  const header = document.getElementById("siteHeader");
  if (header) {
    const onScroll = function () {
      if (window.scrollY > 8) {
        header.style.boxShadow = "0 8px 24px rgba(0,0,0,0.18)";
      } else {
        header.style.boxShadow = "none";
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  /* ---------- Active nav link based on visible section (homepage only) ---------- */
  const sections = document.querySelectorAll("section[id]");
  const navLinks = document.querySelectorAll(".nav__link");

  function currentPageBasename() {
    var p = (window.location.pathname || "").replace(/\\/g, "/");
    var parts = p.split("/").filter(Boolean);
    var last = parts.length ? parts[parts.length - 1] : "";
    if (!last) return "index.html";
    return last;
  }

  function navHrefMatchesSection(href, sectionId) {
    if (!href || !sectionId) return false;
    if (href === "#" + sectionId) return true;
    if (currentPageBasename() !== "index.html") return false;
    var map = {
      home: ["index.html", "#home"],
      admissions: ["admissions.html"],
      homeNews: ["news.html"],
      "mission-recruit": ["careers.html", "careers-apply.html"],
      mission: ["our-mission.html"]
    };
    var keys = map[sectionId];
    if (!keys) return false;
    var h = href.trim();
    var hashIdx = h.indexOf("#");
    var filePart = hashIdx >= 0 ? h.slice(0, hashIdx) : h;
    var lastFile = filePart.split("/").filter(Boolean).pop() || "";
    return keys.some(function (k) {
      if (k.charAt(0) === "#") return h === k;
      return lastFile === k || h === k;
    });
  }

  if (currentPageBasename() === "index.html" && sections.length && navLinks.length && "IntersectionObserver" in window) {
    const sectionObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            const id = entry.target.getAttribute("id");
            const hasMatch = Array.prototype.some.call(navLinks, function (link) {
              return navHrefMatchesSection(link.getAttribute("href") || "", id);
            });
            if (!hasMatch) return;
            navLinks.forEach(function (link) {
              const href = link.getAttribute("href") || "";
              link.classList.toggle("is-active", navHrefMatchesSection(href, id));
            });
          }
        });
      },
      {
        rootMargin: "-40% 0px -55% 0px",
        threshold: 0
      }
    );

    sections.forEach(function (s) {
      sectionObserver.observe(s);
    });
  }

  /* ---------- Reveal animations on scroll ---------- */
  const revealTargets = document.querySelectorAll(
    ".hero__panel, .feature, .adm-card, .m-card, .calling__content, .section-head"
  );

  revealTargets.forEach(function (el, i) {
    el.classList.add("reveal");
    el.style.transitionDelay = (i % 4) * 80 + "ms";
  });

  if ("IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver(
      function (entries, observer) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );

    revealTargets.forEach(function (el) {
      revealObserver.observe(el);
    });
  } else {
    revealTargets.forEach(function (el) {
      el.classList.add("is-visible");
    });
  }

  /* ---------- Year auto-update (footer copyright) ---------- */
  document.querySelectorAll("[data-year]").forEach(function (el) {
    el.textContent = String(new Date().getFullYear());
  });

  /* ---------- Admissions Form ---------- */
  const admForm = document.getElementById("admissionForm");
  if (admForm) {
    const MAX_BYTES = 2 * 1024 * 1024;

    /* ---- File uploads ---- */
    admForm.querySelectorAll(".adm-doc input[type='file']").forEach(function (input) {
      input.addEventListener("change", function () {
        const card = input.closest(".adm-doc");
        const btn = card.querySelector(".adm-doc__btn");
        const file = input.files && input.files[0];
        if (!file) {
          card.classList.remove("has-file");
          return;
        }
        if (file.size > MAX_BYTES) {
          alert('"' + file.name + '" is larger than 2 MB. Please choose a smaller file.');
          input.value = "";
          card.classList.remove("has-file");
          return;
        }
        card.classList.add("has-file");
        const trimmed = file.name.length > 22 ? file.name.slice(0, 19) + "..." : file.name;
        btn.innerHTML =
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
          '<path d="M20 6L9 17l-5-5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' +
          "</svg> ";
        btn.appendChild(document.createTextNode(trimmed));
      });
    });

    /* ---- Signature pad ---- */
    const padWrap = document.getElementById("signaturePadWrap");
    const canvas = document.getElementById("signaturePad");
    const clearBtn = document.getElementById("signatureClear");
    const sigInput = document.getElementById("declare_sign");
    const sigError = document.getElementById("signatureError");
    let sigEmpty = true;

    function resizeCanvas() {
      if (!canvas) return;
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      const rect = canvas.getBoundingClientRect();
      const data = sigEmpty ? null : canvas.toDataURL("image/png");
      canvas.width = rect.width * ratio;
      canvas.height = rect.height * ratio;
      const ctx = canvas.getContext("2d");
      ctx.scale(ratio, ratio);
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#0B1B3E";
      if (data) {
        const img = new Image();
        img.onload = function () { ctx.drawImage(img, 0, 0, rect.width, rect.height); };
        img.src = data;
      }
    }

    function setEmpty(empty) {
      sigEmpty = empty;
      if (padWrap) padWrap.setAttribute("data-empty", String(empty));
      if (sigInput) sigInput.value = empty ? "" : canvas.toDataURL("image/png");
      if (!empty) {
        if (padWrap) padWrap.classList.remove("is-invalid");
        if (sigError) sigError.hidden = true;
      }
    }

    function pointerPos(e) {
      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX !== undefined ? e.clientX : (e.touches && e.touches[0] ? e.touches[0].clientX : 0)) - rect.left;
      const y = (e.clientY !== undefined ? e.clientY : (e.touches && e.touches[0] ? e.touches[0].clientY : 0)) - rect.top;
      return { x: x, y: y };
    }

    if (canvas) {
      resizeCanvas();
      window.addEventListener("resize", resizeCanvas);

      const ctx = canvas.getContext("2d");
      let drawing = false;
      let last = null;

      function start(e) {
        e.preventDefault();
        drawing = true;
        last = pointerPos(e);
        ctx.beginPath();
        ctx.moveTo(last.x, last.y);
      }
      function move(e) {
        if (!drawing) return;
        e.preventDefault();
        const p = pointerPos(e);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        last = p;
        if (sigEmpty) setEmpty(false);
      }
      function end() {
        if (!drawing) return;
        drawing = false;
        if (!sigEmpty) setEmpty(false);
      }

      canvas.addEventListener("mousedown", start);
      canvas.addEventListener("mousemove", move);
      canvas.addEventListener("mouseup", end);
      canvas.addEventListener("mouseleave", end);
      canvas.addEventListener("touchstart", start, { passive: false });
      canvas.addEventListener("touchmove", move, { passive: false });
      canvas.addEventListener("touchend", end);
      canvas.addEventListener("touchcancel", end);
    }

    if (clearBtn) {
      clearBtn.addEventListener("click", function () {
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        setEmpty(true);
      });
    }

    /* ---- Live invalid-state cleanup as user fixes fields ---- */
    admForm.addEventListener("input", function (e) {
      if (admForm.classList.contains("was-validated")) {
        const target = e.target;
        if (target && target.checkValidity && target.checkValidity()) {
          target.classList.remove("is-invalid-field");
        }
      }
    });
    admForm.addEventListener("change", function (e) {
      const target = e.target;
      if (!target) return;
      // Class radio group fix
      if (target.name === "class_applying") {
        const grp = admForm.querySelector(".adm-radio-grid");
        if (grp) grp.classList.remove("is-invalid");
      }
      // Gender radio group fix
      if (target.name === "gender") {
        const grp = admForm.querySelector(".adm-inline-radios");
        if (grp) grp.classList.remove("is-invalid");
      }
      // Declaration checkbox fix
      if (target.id === "declare") {
        const wrap = admForm.querySelector(".adm-declaration");
        if (wrap && target.checked) wrap.classList.remove("is-invalid");
      }
    });

    /* ---- Reset ---- */
    admForm.addEventListener("reset", function () {
      admForm.classList.remove("was-validated");
      admForm.querySelectorAll(".adm-doc").forEach(function (card) {
        card.classList.remove("has-file");
        const btn = card.querySelector(".adm-doc__btn");
        if (btn) {
          btn.innerHTML =
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
            '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
            "</svg> Upload File";
        }
      });
      if (canvas) {
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        setEmpty(true);
      }
      admForm.querySelectorAll(".is-invalid").forEach(function (el) {
        el.classList.remove("is-invalid");
      });
      if (sigError) sigError.hidden = true;
    });

    /* ---- Submit & validate ---- */
    admForm.addEventListener("submit", function (e) {
      e.preventDefault();
      admForm.classList.add("was-validated");

      let firstInvalid = null;

      // Native HTML5 validity
      if (!admForm.checkValidity()) {
        firstInvalid = admForm.querySelector(":invalid");
      }

      // Signature must be drawn
      if (sigEmpty) {
        if (padWrap) padWrap.classList.add("is-invalid");
        if (sigError) sigError.hidden = false;
        if (!firstInvalid) firstInvalid = padWrap;
      }

      // Class radio group must have a choice
      const classChosen = admForm.querySelector("input[name='class_applying']:checked");
      if (!classChosen) {
        const grp = admForm.querySelector(".adm-radio-grid");
        if (grp) grp.classList.add("is-invalid");
        if (!firstInvalid) firstInvalid = grp;
      }

      // Gender radio group must have a choice
      const genderChosen = admForm.querySelector("input[name='gender']:checked");
      if (!genderChosen) {
        const grp = admForm.querySelector(".adm-inline-radios");
        if (grp) grp.classList.add("is-invalid");
        if (!firstInvalid) firstInvalid = grp;
      }

      // Declaration checkbox
      const declareBox = document.getElementById("declare");
      if (declareBox && !declareBox.checked) {
        const wrap = admForm.querySelector(".adm-declaration");
        if (wrap) wrap.classList.add("is-invalid");
        if (!firstInvalid) firstInvalid = wrap;
      }

      if (firstInvalid) {
        if (admForm.reportValidity) admForm.reportValidity();
        if (firstInvalid.scrollIntoView) {
          firstInvalid.scrollIntoView({ behavior: "smooth", block: "center" });
        }
        const focusEl = firstInvalid.querySelector
          ? (firstInvalid.querySelector("input, select, textarea, button") || firstInvalid)
          : firstInvalid;
        if (focusEl && focusEl.focus) {
          setTimeout(function () { focusEl.focus({ preventScroll: true }); }, 350);
        }
        return;
      }

      // All good — save the application on the server, then continue to fee payment / status page.
      // (This static form is only shown when the live form configuration could not be loaded.)
      const fd = new FormData(admForm);
      const val = function (k) { return String(fd.get(k) || "").trim(); };
      const submitBtn = admForm.querySelector("button[type='submit']");
      const originalHtml = submitBtn ? submitBtn.innerHTML : "";
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "SUBMITTING…";
      }
      const docs = [];
      admForm.querySelectorAll(".adm-doc input[type='file']").forEach(function (input, i) {
        const file = input.files && input.files[0];
        if (!file) return;
        const card = input.closest(".adm-doc");
        const labelEl = card && card.querySelector(".adm-doc__title, h4, strong, label");
        docs.push({
          id: "doc-" + Date.now() + "-" + i,
          label: (labelEl && labelEl.textContent.trim()) || input.name,
          fileName: file.name,
          size: file.size,
          type: file.type || "application/octet-stream",
        });
      });
      const submission = {
        student: {
          fullName: val("student_name"),
          dob: val("dob"),
          gender: val("gender"),
          classApplying: val("class_applying"),
          nationality: val("nationality") || "Indian",
          religion: val("religion"),
          bloodGroup: val("blood_group"),
          aadhaar: val("aadhaar_student"),
          mobile: val("student_mobile"),
        },
        father: {
          name: val("f_name"),
          occupation: val("f_occu"),
          qualification: val("f_qual"),
          mobile: val("f_mobile"),
          email: val("f_email"),
          income: val("f_income"),
        },
        mother: {
          name: val("m_name"),
          occupation: val("m_occu"),
          qualification: val("m_qual"),
          mobile: val("m_mobile"),
          email: val("m_email"),
        },
        address: {
          street: val("address"),
          city: val("city"),
          district: val("district"),
          state: val("state"),
          pin: val("pin"),
        },
        previousSchool: {
          name: val("prev_school"),
          board: val("board"),
          lastClass: val("last_class"),
          tcNo: val("tc_no"),
          tcDate: val("tc_date"),
        },
        documents: docs,
      };

      fetch("/api/public/admissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(submission),
      })
        .then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (body) {
            if (!r.ok || !body.success) throw new Error((body && body.message) || "Server returned " + r.status);
            return body.data;
          });
        })
        .then(function (saved) {
          const phoneDigits = String((saved.parent && saved.parent.phone) || val("f_mobile") || val("m_mobile") || "").replace(/\D/g, "").slice(-10);
          try {
            sessionStorage.setItem(
              "cms_latest_receipt",
              JSON.stringify({ id: saved.id, phone: phoneDigits, studentName: saved.student && saved.student.fullName })
            );
          } catch (_) {}
          if (saved.payment && saved.payment.status === "Pending" && saved.payment.amount > 0) {
            const tokenQs = saved.checkoutToken ? "&token=" + encodeURIComponent(saved.checkoutToken) : "";
            window.location.href = "payment.html?appId=" + encodeURIComponent(saved.id) + tokenQs;
          } else {
            window.location.href = "/admission-status?id=" + encodeURIComponent(saved.id) + "&submitted=free";
          }
        })
        .catch(function (err) {
          alert("Could not submit the application: " + err.message);
          if (submitBtn) {
            submitBtn.innerHTML = originalHtml;
            submitBtn.disabled = false;
          }
        });
    });
  }

  /* ============================================================
     SHARED STORAGE HELPERS
     ============================================================ */
  const STORAGE_KEY = "cms_submissions_v1";
  const AUTH_KEY = "cms_admin_auth";

  function loadAll() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) { return []; }
  }
  function saveAll(list) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); } catch (e) {}
  }
  function fmtINR(n) {
    return "₹" + Number(n || 0).toLocaleString("en-IN");
  }
  function fmtDate(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleString("en-IN", {
      day: "2-digit", month: "short", year: "numeric",
      hour: "2-digit", minute: "2-digit"
    });
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (m) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m];
    });
  }

  /** Strict URL allowlist for dynamically rendered links and images (blocks javascript: / data: XSS). */
  function safePublicUrl(raw, allowMailtoTel) {
    var u = String(raw || "").trim();
    if (!u || /[\s"'<>`]/.test(u)) return "";
    if (u.charAt(0) === "/" && u.charAt(1) !== "/" && u.indexOf("..") === -1) return u;
    if (allowMailtoTel && /^(mailto:[^\s]+|tel:[+\d().\-\s]+)$/i.test(u)) return u;
    try {
      var parsed = new URL(u, window.location.origin);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.toString();
    } catch (_) {}
    return "";
  }

  /** Strict YouTube / Vimeo embed URL validator for News articles. */
  function safePublicEmbedUrl(raw) {
    var u = String(raw || "").trim();
    if (!u) return "";
    try {
      var parsed = new URL(u);
      if (parsed.protocol !== "https:") return "";
      var host = parsed.hostname.toLowerCase();
      if ((host === "www.youtube.com" || host === "youtube.com" || host === "www.youtube-nocookie.com") && parsed.pathname.indexOf("/embed/") === 0) {
        var vid = parsed.pathname.slice(7).split("/")[0];
        if (/^[A-Za-z0-9_-]{6,20}$/.test(vid)) return "https://www.youtube-nocookie.com/embed/" + vid;
      }
      if (host === "player.vimeo.com" && /^\/video\/\d+/.test(parsed.pathname)) {
        return "https://player.vimeo.com/video/" + parsed.pathname.match(/^\/video\/(\d+)/)[1];
      }
    } catch (_) {}
    return "";
  }

  /** DOMParser-based client HTML allowlist sanitizer for News article bodies. */
  function sanitizePublicHtml(rawHtml) {
    var allowedTags = {
      P: 1, BR: 1, HR: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1,
      UL: 1, OL: 1, LI: 1, STRONG: 1, B: 1, EM: 1, I: 1, U: 1, S: 1,
      BLOCKQUOTE: 1, PRE: 1, CODE: 1, A: 1, IMG: 1, FIGURE: 1, FIGCAPTION: 1,
      DIV: 1, SPAN: 1, TABLE: 1, THEAD: 1, TBODY: 1, TR: 1, TH: 1, TD: 1, IFRAME: 1,
    };
    var dropWithContent = { SCRIPT: 1, STYLE: 1, SVG: 1, MATH: 1, OBJECT: 1, EMBED: 1, FORM: 1, INPUT: 1, TEXTAREA: 1, SELECT: 1, TEMPLATE: 1, NOSCRIPT: 1 };
    var doc = new DOMParser().parseFromString("<div>" + String(rawHtml || "") + "</div>", "text/html");
    var root = doc.body.firstElementChild;
    function walk(node) {
      var frag = document.createDocumentFragment();
      if (!node) return frag;
      Array.prototype.forEach.call(node.childNodes, function (child) {
        if (child.nodeType === 3) {
          frag.appendChild(document.createTextNode(child.textContent || ""));
          return;
        }
        if (child.nodeType !== 1) return;
        var tag = child.tagName.toUpperCase();
        if (dropWithContent[tag]) return;
        if (!allowedTags[tag]) {
          frag.appendChild(walk(child));
          return;
        }
        if (tag === "IMG") {
          var src = safePublicUrl(child.getAttribute("src"), false);
          if (!src) return;
          var img = document.createElement("img");
          img.src = src;
          img.alt = (child.getAttribute("alt") || "").slice(0, 200);
          img.loading = "lazy";
          frag.appendChild(img);
          return;
        }
        if (tag === "IFRAME") {
          var emb = safePublicEmbedUrl(child.getAttribute("src"));
          if (!emb) return;
          var ifr = document.createElement("iframe");
          ifr.src = emb;
          ifr.title = (child.getAttribute("title") || "Embedded video").slice(0, 120);
          ifr.setAttribute("allowfullscreen", "");
          ifr.setAttribute("loading", "lazy");
          ifr.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
          frag.appendChild(ifr);
          return;
        }
        var el = document.createElement(tag.toLowerCase());
        if (tag === "A") {
          var href = safePublicUrl(child.getAttribute("href"), true);
          if (href) {
            el.setAttribute("href", href);
            if (/^https?:/i.test(href)) {
              el.setAttribute("target", "_blank");
              el.setAttribute("rel", "noopener noreferrer");
            }
          }
        }
        el.appendChild(walk(child));
        frag.appendChild(el);
      });
      return frag;
    }
    return walk(root);
  }

  /* ============================================================
     PAYMENT PAGE (Dynamic Fee, Super Admin Gateways, Draft -> Verification Pending)
     ============================================================ */
  const payMethods = document.getElementById("payMethods");
  if (payMethods) {
    const empty = document.getElementById("payEmpty");
    const grid = document.querySelector(".pay-grid");
    const urlParams = new URLSearchParams(window.location.search);
    const queryAppId = (urlParams.get("appId") || "").trim();
    const queryToken = (urlParams.get("token") || "").trim();
    const queryStatus = (urlParams.get("status") || "").trim();
    const rawPending = sessionStorage.getItem("cms_pending_submission");
    let pending = null;
    try {
      pending = rawPending ? JSON.parse(rawPending) : null;
    } catch (e) {}

    // A web address alone is never proof of payment: send "success" returns to the status tracker
    if (queryStatus === "success") {
      window.location.replace("/admission-status");
      return;
    }
    if (queryStatus === "failed") {
      alert("Payment was unsuccessful. Please try again or contact the school office.");
    }

    const payMethodsRoot =
      payMethods.closest(".pay-card--methods") ||
      payMethods.closest(".pay-card") ||
      payMethods.parentElement;
    let activeMethod = "UPI QR";
    let onMethodChange = null;

    function selectMethodTab(methodName) {
      activeMethod = methodName || "";
      payMethods.querySelectorAll(".pay-method").forEach(function (b) {
        const on = Boolean(methodName) && b.getAttribute("data-method") === methodName;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-selected", String(on));
      });
      payMethodsRoot.querySelectorAll(".pay-panel").forEach(function (p) {
        p.classList.toggle("is-active", Boolean(activeMethod) && p.getAttribute("data-panel") === activeMethod);
      });
      if (typeof onMethodChange === "function") onMethodChange(activeMethod);
    }

    payMethods.addEventListener("click", function (e) {
      const btn = e.target.closest(".pay-method");
      if (!btn || btn.style.display === "none") return;
      selectMethodTab(btn.getAttribute("data-method"));
    });

    function initCheckoutUI(record, gatewayConfig) {
      if (!record) {
        if (grid) grid.style.display = "none";
        if (empty) empty.hidden = false;
        return;
      }
      if (grid) grid.style.display = "";
      if (empty) empty.hidden = true;

      const checkoutToken = record.checkoutToken || queryToken || "";
      const feeAmount = Number((record.payment && record.payment.amount) || (gatewayConfig && gatewayConfig.defaultFeeAmount) || 150);
      const set = function (id, val) {
        const el = document.getElementById(id);
        if (el) el.textContent = val || "—";
      };

      const parentName =
        (record.parent && record.parent.fatherName) ||
        (record.father && record.father.name) ||
        (record.declaration && record.declaration.name) ||
        (record.parent && record.parent.motherName) ||
        (record.mother && record.mother.name);
      const parentPhone =
        (record.parent && record.parent.phone) ||
        (record.father && record.father.mobile) ||
        (record.mother && record.mother.mobile) ||
        (record.student && record.student.mobile) ||
        "";

      set("sumName", record.student && record.student.fullName);
      set("sumClass", record.student && record.student.classApplying);
      set("sumParent", parentName);
      set("sumPhone", parentPhone);
      set("sumId", record.id);
      set("payFeeLineAmt", "₹" + feeAmount.toFixed(2));
      set("payTotalAmt", "₹" + feeAmount.toFixed(2));
      set("recAmountPaid", "₹" + feeAmount.toFixed(2));

      if (gatewayConfig && gatewayConfig.paymentInstructions) {
        set("payFootNote", gatewayConfig.paymentInstructions);
      }
      if (gatewayConfig && gatewayConfig.upiId) {
        set("schoolUpiDisplay", gatewayConfig.upiId);
      }

      const allowedGroups = (gatewayConfig && gatewayConfig.paymentMethods) || {
        qr: true,
        manualOffline: true,
      };
      const VERIFIABLE_GROUPS = { qr: true, manualOffline: true };
      let firstVisibleMethod = null;
      const hasUpiId = Boolean(gatewayConfig && gatewayConfig.upiId);
      payMethods.querySelectorAll(".pay-method").forEach(function (btn) {
        const grp = btn.getAttribute("data-gateway-group");
        const visible =
          Boolean(grp && VERIFIABLE_GROUPS[grp]) && allowedGroups[grp] !== false && (grp !== "qr" || hasUpiId);
        btn.style.display = visible ? "" : "none";
        if (visible && !firstVisibleMethod) {
          firstVisibleMethod = btn.getAttribute("data-method");
        }
      });

      const payNow = document.getElementById("payNowBtn");
      if (firstVisibleMethod) {
        selectMethodTab(firstVisibleMethod);
      } else {
        selectMethodTab("");
        if (payNow) payNow.disabled = true;
        set("payFootNote", "Online fee payment is not available right now. Please pay at the school office and keep your Application ID " + record.id + " ready.");
      }

      const schoolUpi = (gatewayConfig && gatewayConfig.upiId) || "";
      const upiLink = document.getElementById("payUpiAppLink");
      if (upiLink && schoolUpi) {
        upiLink.href =
          "upi://pay?pa=" + encodeURIComponent(schoolUpi) +
          "&pn=" + encodeURIComponent("Christ Mission School") +
          "&am=" + encodeURIComponent(feeAmount.toFixed(2)) +
          "&cu=INR&tn=" + encodeURIComponent("Admission Fee " + record.id);
        upiLink.hidden = false;
      }
      fetch("/api/public/payment-checkout-config")
        .then(function (r) { return r.ok ? r.json().catch(function () { return null; }) : null; })
        .then(function (res) {
          const meta = res && res.data && res.data.upi;
          if (meta && meta.upiId) {
            set("schoolUpiDisplay", meta.upiId);
            const qrTab = payMethods.querySelector('[data-gateway-group="qr"]');
            if (qrTab && allowedGroups.qr !== false) {
              qrTab.style.display = "";
              if (!activeMethod) {
                selectMethodTab("UPI QR");
                if (payNow) payNow.disabled = false;
              }
            }
            if (upiLink) {
              upiLink.href =
                "upi://pay?pa=" + encodeURIComponent(meta.upiId) +
                "&pn=" + encodeURIComponent(meta.payeeName || "Christ Mission School") +
                "&am=" + encodeURIComponent(feeAmount.toFixed(2)) +
                "&cu=INR&tn=" + encodeURIComponent("Admission Fee " + record.id);
              upiLink.hidden = false;
            }
          }
          // Razorpay online checkout: shown only when the gateway is switched on AND allowed in the admission settings
          const online = res && res.data && res.data.onlineCheckout;
          const onlineTab = payMethods.querySelector('[data-gateway-group="razorpay"]');
          if (online && online.provider === "razorpay" && allowedGroups.razorpay === true && onlineTab) {
            onlineConfig = online;
            onlineTab.style.display = "";
            const testNote = document.getElementById("payOnlineTestNote");
            if (testNote) testNote.hidden = !online.testMode;
            const fee =
              online.convenienceFeeBearer === "USER"
                ? online.convenienceFeeType === "FLAT"
                  ? Number(online.convenienceFeeFlat) || 0
                  : Math.round(feeAmount * (Number(online.convenienceFeePercent) || 0)) / 100
                : 0;
            onlineTotal = Math.round((feeAmount + fee) * 100) / 100;
            set(
              "payOnlineAmount",
              "Amount to pay: ₹" + onlineTotal.toFixed(2) + (fee > 0 ? " (includes ₹" + fee.toFixed(2) + " online convenience fee)" : "")
            );
            if (!activeMethod) selectMethodTab("Pay Online");
            if (payNow) payNow.disabled = false;
            setPayLabel();
          }
          const qrImg = document.getElementById("payQrImg");
          const qrBox = document.getElementById("payQrBox");
          const safeQr = meta && safePublicUrl(meta.qrImageUrl, false);
          if (safeQr && qrImg) {
            qrImg.src = safeQr;
            qrImg.hidden = false;
            if (qrBox) qrBox.hidden = false;
          }
        })
        .catch(function () {});

      let onlineConfig = null;
      let onlineTotal = feeAmount;
      function setPayLabel() {
        const online = activeMethod === "Pay Online";
        // The summary shows what this method will actually charge (online may add a convenience fee)
        const total = online ? onlineTotal : feeAmount;
        set("payConvAmt", "₹" + (total - feeAmount).toFixed(2));
        set("payTotalAmt", "₹" + total.toFixed(2));
        if (!payNow) return;
        payNow.innerHTML =
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
            '<rect x="3" y="6" width="18" height="13" rx="2" stroke="currentColor" stroke-width="1.8"/>' +
            '<path d="M3 10h18" stroke="currentColor" stroke-width="1.8"/>' +
          "</svg> " +
          (online ? "PAY ₹" + onlineTotal.toFixed(2) + " ONLINE" : "SUBMIT PAYMENT DETAILS (₹" + feeAmount + ")");
      }
      onMethodChange = setPayLabel;
      setPayLabel();

      function validateMethod() {
        if (!activeMethod) {
          alert("Online payment is currently unavailable. Please pay at the school office.");
          return false;
        }
        if (activeMethod === "UPI QR") {
          const utr = ((document.getElementById("qr_utr") || {}).value || "").trim();
          if (!/^[A-Za-z0-9]{10,30}$/.test(utr)) {
            alert("After paying, enter the 12-digit UPI Transaction / UTR number shown in your UPI app.");
            return false;
          }
        } else if (activeMethod === "Manual Offline") {
          const rec = ((document.getElementById("offline_receipt") || {}).value || "").trim();
          if (rec.length < 3) {
            alert("Please enter the receipt / challan number given by the school office.");
            return false;
          }
        }
        return true;
      }

      const processing = document.getElementById("payProcessing");
      const success = document.getElementById("paySuccess");

      /* ---------- Razorpay online checkout ---------- */
      let razorpayScript = null;
      function loadRazorpay() {
        if (window.Razorpay) return Promise.resolve();
        if (razorpayScript) return razorpayScript;
        razorpayScript = new Promise(function (resolve, reject) {
          const tag = document.createElement("script");
          tag.src = "https://checkout.razorpay.com/v1/checkout.js";
          tag.async = true;
          tag.onload = function () { window.Razorpay ? resolve() : reject(new Error("unavailable")); };
          tag.onerror = function () { razorpayScript = null; reject(new Error("blocked")); };
          document.head.appendChild(tag);
        });
        return razorpayScript;
      }

      function onlineMsg(text) {
        const el = document.getElementById("payOnlineMsg");
        if (el) el.textContent = text || "";
      }

      function postJson(url, body) {
        return fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (data) {
            if (!r.ok || !data.success) throw new Error((data && data.message) || "Server returned " + r.status);
            return data.data;
          });
        });
      }

      const rawPhone10 = String(parentPhone || "").replace(/\D/g, "").slice(-10);
      const accessFields = { applicationId: record.id, checkoutToken: checkoutToken, phone: rawPhone10.length === 10 ? rawPhone10 : undefined };

      function showOnlineResult(result) {
        const title = document.getElementById("paySuccessTitle");
        const msg = document.getElementById("paySuccessMsg");
        const amountText = "₹" + Number(result.amount || onlineTotal).toFixed(2);
        if (result.status === "paid") {
          if (title) title.textContent = "Payment Successful";
          if (msg) msg.textContent = "Your fee has been paid and confirmed." + (result.receiptNumber ? " Receipt No. " + result.receiptNumber + "." : "");
          set("recAmountPaid", amountText + " (paid)");
          try {
            sessionStorage.removeItem("cms_pending_submission");
            sessionStorage.setItem("cms_latest_receipt", JSON.stringify({
              id: record.id, phone: rawPhone10.length === 10 ? rawPhone10 : undefined,
              studentName: record.student && record.student.fullName, submittedMode: "paid",
              transactionId: result.reference, receiptNumber: result.receiptNumber || "",
            }));
          } catch (_) {}
        } else if (result.status === "pending") {
          if (title) title.textContent = "Payment Received — Confirming";
          if (msg) msg.textContent = "Razorpay has received your payment and is completing it. Your application will show Paid within a few minutes. Please do not pay again.";
          set("recAmountPaid", amountText + " (being confirmed)");
        } else {
          if (title) title.textContent = "Test Payment Completed";
          if (msg) msg.textContent = "Razorpay is in Test mode, so no real money was taken. This application is still unpaid.";
          set("recAmountPaid", amountText + " (TEST — not a real payment)");
        }
        set("recRef", result.reference);
        set("recMethod", "Online (Razorpay)");
        set("recAppId", record.id);
        set("recTime", fmtDate(result.paidAt || new Date().toISOString()));
        const trackLink = document.getElementById("paySuccessPrimary");
        if (trackLink) {
          trackLink.href = "/admission-status?id=" + encodeURIComponent(record.id) + (result.status === "paid" ? "&submitted=paid" : "");
        }
        success.hidden = false;
      }

      function startOnlinePayment() {
        onlineMsg("");
        payNow.disabled = true;
        processing.hidden = false;
        let order = null;
        loadRazorpay()
          .catch(function () {
            throw new Error("The secure payment window could not be loaded. Check your internet connection, or pay by UPI QR.");
          })
          .then(function () { return postJson("/api/payment/razorpay/order", accessFields); })
          .then(function (o) {
            order = o;
            processing.hidden = true;
            let settled = false;
            const rzp = new window.Razorpay({
              key: order.keyId,
              amount: order.amount,
              currency: order.currency,
              order_id: order.orderId,
              name: order.name,
              description: order.description,
              prefill: { name: order.prefillName || "" },
              notes: { applicationId: record.id },
              theme: { color: "#1E3A5F" },
              handler: function (resp) {
                settled = true;
                processing.hidden = false;
                postJson("/api/payment/razorpay/verify", Object.assign({}, accessFields, {
                  razorpay_order_id: resp.razorpay_order_id,
                  razorpay_payment_id: resp.razorpay_payment_id,
                  razorpay_signature: resp.razorpay_signature,
                }))
                  .then(function (result) {
                    processing.hidden = true;
                    showOnlineResult(result);
                  })
                  .catch(function (err) {
                    processing.hidden = true;
                    payNow.disabled = false;
                    onlineMsg(err.message);
                    alert(err.message);
                  });
              },
              modal: {
                ondismiss: function () {
                  if (settled) return;
                  payNow.disabled = false;
                  onlineMsg("Payment window closed. No fee was recorded. You can try again.");
                },
              },
            });
            rzp.on("payment.failed", function (r) {
              const reason = (r && r.error && r.error.description) || "The payment did not go through.";
              onlineMsg(reason + " You can try again with another method.");
            });
            rzp.open();
          })
          .catch(function (err) {
            processing.hidden = true;
            payNow.disabled = false;
            onlineMsg(err.message);
          });
      }

      if (payNow) {
        payNow.addEventListener("click", function () {
          if (activeMethod === "Pay Online") {
            if (onlineConfig) startOnlinePayment();
            return;
          }
          if (!validateMethod()) return;
          const reference =
            activeMethod === "UPI QR"
              ? ((document.getElementById("qr_utr") && document.getElementById("qr_utr").value) || "").trim()
              : ((document.getElementById("offline_receipt") && document.getElementById("offline_receipt").value) || "").trim();
          processing.hidden = false;
          payNow.disabled = true;

          const rawPhoneDigits = String(parentPhone || "").replace(/\D/g, "");
          const fullPhone10 = rawPhoneDigits.length >= 10 ? rawPhoneDigits.slice(-10) : "";

          fetch("/api/public/admissions/" + encodeURIComponent(record.id) + "/complete-payment", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              method: activeMethod,
              reference: reference,
              checkoutToken: checkoutToken,
              phone: fullPhone10 || undefined,
            }),
          })
            .then(function (r) {
              return r.json().catch(function () { return {}; }).then(function (body) {
                if (!r.ok || !body.success) throw new Error((body && body.message) || "Server returned " + r.status);
                return body.data;
              });
            })
            .then(function (saved) {
              const reportedAt = (saved.payment && saved.payment.reportedAt) || new Date().toISOString();
              try { sessionStorage.removeItem("cms_pending_submission"); } catch (_) {}
              try {
                sessionStorage.setItem(
                  "cms_latest_receipt",
                  JSON.stringify({
                    id: record.id,
                    phone: fullPhone10,
                    studentName: record.student && record.student.fullName,
                    submittedMode: "reported",
                    transactionId: reference,
                  })
                );
              } catch (_) {}

              processing.hidden = true;
              set("recRef", reference);
              set("recAmountPaid", "₹" + feeAmount.toFixed(2) + " (verification pending)");
              set("recMethod", activeMethod === "Manual Offline" ? "Paid at School Office" : activeMethod);
              set("recAppId", record.id);
              set("recTime", fmtDate(reportedAt));

              const trackLink = document.getElementById("paySuccessPrimary");
              if (trackLink) {
                trackLink.href = "/admission-status?id=" + encodeURIComponent(record.id) + "&submitted=reported";
              }
              success.hidden = false;
            })
            .catch(function (err) {
              processing.hidden = true;
              payNow.disabled = false;
              alert(err.message || "Could not record the payment. Please try again.");
            });
        });
      }

      const printBtn = document.getElementById("printReceipt");
      if (printBtn) printBtn.addEventListener("click", function () { window.print(); });
    }

    if (pending && (!queryAppId || pending.id === queryAppId)) {
      initCheckoutUI(pending, pending.gatewayConfig || null);
    } else if (queryAppId) {
      const tokenQs = queryToken ? "?token=" + encodeURIComponent(queryToken) : "";
      fetch("/api/public/admissions/pending/" + encodeURIComponent(queryAppId) + tokenQs)
        .then(function (r) { return r.json().catch(function () { return null; }).then(function (data) { return { ok: r.ok, data: data }; }); })
        .then(function (res) {
          if (res.ok && res.data && res.data.success && res.data.data) {
            initCheckoutUI(res.data.data, res.data.gatewayConfig || null);
          } else {
            if (res.data && res.data.message) {
              const emptyText = document.getElementById("payEmptyText");
              if (emptyText) emptyText.textContent = res.data.message;
            }
            initCheckoutUI(null, null);
          }
        })
        .catch(function () { initCheckoutUI(null, null); });
    } else {
      initCheckoutUI(null, null);
    }
  }

  /* ============================================================
     CAREERS / JOIN OUR MISSION PAGE
     ============================================================ */
  const careersForm = document.getElementById("careersForm");
  if (careersForm) {
    const CAREERS_KEY = "cms_careers_v1";
    const CAREERS_PAYMENTS_KEY = "cms_careers_payments_v1";
    const MAX_RESUME_BYTES = 5 * 1024 * 1024; // 5 MB
    const ALLOWED_EXT = /\.(pdf|doc|docx)$/i;

    const resumeInput = document.getElementById("c_resume");
    const resumeDrop = document.getElementById("resumeDrop");
    const resumeChosen = document.getElementById("resumeChosen");
    const resumeName = document.getElementById("resumeChosenName");
    const resumeSize = document.getElementById("resumeChosenSize");
    const resumeRemove = document.getElementById("resumeRemove");
    const resumeErr = document.getElementById("resumeError");

    let resumeMeta = null; // { name, size, type, dataUrl }
    let resumePromise = null;

    function humanSize(bytes) {
      if (!bytes && bytes !== 0) return "—";
      if (bytes < 1024) return bytes + " B";
      if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
      return (bytes / (1024 * 1024)).toFixed(2) + " MB";
    }

    function setResume(file) {
      if (!file) { clearResume(); return; }
      if (!ALLOWED_EXT.test(file.name)) {
        resumeErr.textContent = "Only PDF, DOC or DOCX files are accepted.";
        resumeErr.hidden = false;
        clearResume();
        return;
      }
      if (file.size > MAX_RESUME_BYTES) {
        resumeErr.textContent = "Resume is too large. Maximum size is 5 MB.";
        resumeErr.hidden = false;
        clearResume();
        return;
      }
      resumeErr.hidden = true;
      resumeName.textContent = file.name;
      resumeSize.textContent = humanSize(file.size);
      resumeChosen.hidden = false;
      resumeMeta = null;

      resumePromise = new Promise(function (resolve) {
        const reader = new FileReader();
        reader.onload = function (ev) {
          resumeMeta = {
            name: file.name,
            size: file.size,
            type: file.type || "",
            dataUrl: String((ev.target && ev.target.result) || ""),
          };
          resolve(resumeMeta);
        };
        reader.onerror = function () {
          resumeMeta = null;
          resumeErr.textContent = "Could not read that resume file. Please choose it again.";
          resumeErr.hidden = false;
          resolve(null);
        };
        reader.readAsDataURL(file);
      });
    }
    function clearResume() {
      resumeMeta = null;
      resumePromise = null;
      resumeInput.value = "";
      resumeChosen.hidden = true;
    }

    resumeInput.addEventListener("change", function () {
      setResume(resumeInput.files && resumeInput.files[0]);
    });
    resumeRemove.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      clearResume();
    });

    ["dragenter", "dragover"].forEach(function (ev) {
      resumeDrop.addEventListener(ev, function (e) {
        e.preventDefault();
        resumeDrop.classList.add("is-dragover");
      });
    });
    ["dragleave", "drop"].forEach(function (ev) {
      resumeDrop.addEventListener(ev, function (e) {
        e.preventDefault();
        resumeDrop.classList.remove("is-dragover");
      });
    });
    resumeDrop.addEventListener("drop", function (e) {
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) {
        try {
          const dt = new DataTransfer();
          dt.items.add(file);
          resumeInput.files = dt.files;
        } catch (_) {}
        setResume(file);
      }
    });

    function revealFieldStep(el) {
      if (!el) return;
      var sec = el.closest && el.closest(".form-section");
      if (sec && sec.id && sec.id.indexOf("step-") === 0 && typeof window.cmsCareersGoToStep === "function") {
        window.cmsCareersGoToStep(Number(sec.id.replace("step-", "")) || 1);
      }
    }

    function flashInvalid(el) {
      if (!el) return;
      revealFieldStep(el);
      el.classList.add("ring-2", "ring-red-400");
      el.focus();
      el.addEventListener("input", function once() {
        el.classList.remove("ring-2", "ring-red-400");
        el.removeEventListener("input", once);
      });
    }

    function validateCareers() {
      careersForm.classList.add("was-validated");
      const required = careersForm.querySelectorAll("[required]");
      for (const el of required) {
        if (el.type === "radio") {
          const group = careersForm.querySelectorAll('input[name="' + el.name + '"]');
          const checked = Array.prototype.some.call(group, function (r) { return r.checked; });
          if (!checked) {
            revealFieldStep(el);
            alert("Please select " + el.name.replace("c_", "").replace(/_/g, " ") + ".");
            return false;
          }
          continue;
        }
        if (el.type === "checkbox") {
          if (!el.checked) {
            revealFieldStep(el);
            alert("Please accept the declaration before submitting.");
            el.focus();
            return false;
          }
          continue;
        }
        if (el.type === "file") {
          continue;
        }
        const v = (el.value || "").trim();
        if (!v) {
          alert("Please complete all required fields.");
          flashInvalid(el);
          return false;
        }
      }

      const mobEl = document.getElementById("c_mobile");
      let mobile = String((mobEl && mobEl.value) || "").replace(/\D/g, "");
      if (mobile.length === 12 && mobile.indexOf("91") === 0) mobile = mobile.slice(2);
      else if (mobile.length === 11 && mobile.indexOf("0") === 0) mobile = mobile.slice(1);
      if (!/^[6-9]\d{9}$/.test(mobile)) {
        alert("Please enter a valid 10-digit Indian mobile number.");
        flashInvalid(mobEl);
        return false;
      }
      if (mobEl) mobEl.value = mobile;

      const emailEl = document.getElementById("c_email");
      const email = String((emailEl && emailEl.value) || "").trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        alert("Please enter a valid email address.");
        flashInvalid(emailEl);
        return false;
      }

      if (!resumeMeta || !resumeMeta.dataUrl) {
        if (typeof window.cmsCareersGoToStep === "function") window.cmsCareersGoToStep(4);
        resumeErr.textContent = "Please upload your resume (PDF/DOC/DOCX, max 5 MB).";
        resumeErr.hidden = false;
        resumeDrop.scrollIntoView({ behavior: "smooth", block: "center" });
        return false;
      }
      return true;
    }

    const successOverlay = document.getElementById("careersSuccess");
    const refEl = document.getElementById("careersRef");

    careersForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (resumePromise) await resumePromise;
      if (!validateCareers()) return;

      const data = new FormData(careersForm);
      const application = {
        personal: {
          name: data.get("c_name") || "",
          dob: data.get("c_dob") || "",
          gender: data.get("c_gender") || "",
          mobile: data.get("c_mobile") || "",
          email: data.get("c_email") || "",
          marital: data.get("c_marital") || "",
          address: data.get("c_address") || "",
        },
        position: {
          role: data.get("c_position") || "",
          subject: data.get("c_subject") || "",
          grade: data.get("c_grade") || "",
          joinDate: data.get("c_join_date") || "",
        },
        education: {
          qualification: data.get("c_qual") || "",
          university: data.get("c_university") || "",
          year: data.get("c_year") || "",
          bed: data.get("c_bed") || "",
        },
        experience: {
          years: data.get("c_exp_years") || "",
          employer: data.get("c_exp_current") || "",
          designation: data.get("c_exp_role") || "",
          expectedSalary: data.get("c_salary") || "",
        },
        skills: data.get("c_skills") || "",
        languages: data.get("c_languages") || "",
        coverLetter: data.get("c_cover") || "",
        resume: resumeMeta,
      };

      const submitBtnC = careersForm.querySelector("button[type='submit']");
      const submitHtmlC = submitBtnC ? submitBtnC.innerHTML : "";
      if (submitBtnC) {
        submitBtnC.disabled = true;
        submitBtnC.textContent = "Submitting…";
      }

      try {
        const r = await fetch("/api/public/careers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(application),
        });
        const body = await r.json().catch(function () { return {}; });
        if (!r.ok || !body.success) {
          throw new Error((body && body.message) || "Server returned " + r.status);
        }
        const finalRef = (body.data && body.data.id) || "CMS-CAREER";
        refEl.textContent = finalRef;
        successOverlay.hidden = false;
      } catch (err) {
        alert("Could not submit your application: " + (err && err.message ? err.message : "Network error") + ". Please try again.");
      } finally {
        if (submitBtnC) {
          submitBtnC.disabled = false;
          submitBtnC.innerHTML = submitHtmlC;
        }
      }
    });

    const doneBtn = document.getElementById("careersDoneBtn");
    if (doneBtn) {
      doneBtn.addEventListener("click", function () {
        successOverlay.hidden = true;
        careersForm.reset();
        careersForm.classList.remove("was-validated");
        clearResume();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && successOverlay && !successOverlay.hidden) {
        successOverlay.hidden = true;
      }
    });
  }

  /* ============================================================
     LIVE CMS PUBLIC BRIDGE (News Ticker, Footer Socials, Floating WhatsApp)
     ============================================================ */
  const siteHeaderEl = document.getElementById("siteHeader");
  if (siteHeaderEl) {
    fetch("/api/public/cms-config")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (cfg) {
        if (!cfg || !cfg.success) return;

        // 0. Admission form page hidden by the Super Admin: remove links and buttons that lead to it
        //    (the page itself shows an "Admissions closed" notice; admission-status stays linked)
        if (cfg.settings && cfg.settings.admissionsPage && cfg.settings.admissionsPage.enabled === false) {
          document.querySelectorAll('a[href]').forEach(function (a) {
            var href = (a.getAttribute("href") || "").split("#")[0].split("?")[0].replace(/^\.?\//, "").toLowerCase();
            if (href !== "admissions.html" && href !== "admissions") return;
            var li = a.parentElement && a.parentElement.tagName === "LI" && a.parentElement.querySelectorAll("a").length === 1 ? a.parentElement : null;
            (li || a).style.display = "none";
          });
        }

        // 1. Pinned Top News Ticker
        if (Array.isArray(cfg.tickerNews) && cfg.tickerNews.length > 0 && !document.getElementById("cmsNewsTicker")) {
          var ticker = document.createElement("div");
          ticker.id = "cmsNewsTicker";
          ticker.setAttribute(
            "style",
            "background:#1E3A5F;color:#fff;font-size:12px;padding:7px 16px;border-bottom:1px solid rgba(212,175,55,0.35);display:flex;align-items:center;justify-content:center;gap:12px;flex-wrap:wrap;z-index:60;position:relative;"
          );
          var badge = '<span style="background:#D4AF37;color:#142845;font-weight:700;padding:2px 8px;border-radius:999px;font-size:10px;letter-spacing:.08em;text-transform:uppercase;">Notice</span>';
          var itemsHtml = cfg.tickerNews
            .map(function (n) {
              return '<span style="opacity:.95;font-weight:500;">' + esc(n.title) + "</span>";
            })
            .join('<span style="color:#D4AF37;margin:0 6px;">•</span>');
          ticker.innerHTML = badge + '<div style="display:flex;align-items:center;flex-wrap:wrap;gap:4px;">' + itemsHtml + "</div>";
          siteHeaderEl.parentNode.insertBefore(ticker, siteHeaderEl);
        }

        // 2. Dynamic Footer Social Links (strict URL allowlist + safe DOM creation — prevents XSS)
        var social = cfg.social;
        if (social && social.platforms) {
          var p = social.platforms;
          var socialUl = document.querySelector(".site-footer .socials");
          if (socialUl) {
            var frag = document.createDocumentFragment();
            var addedCount = 0;
            var addIcon = function (rawHref, label, svgMarkup) {
              var safeHref = safePublicUrl(rawHref, true);
              if (!safeHref) return;
              var li = document.createElement("li");
              var a = document.createElement("a");
              a.href = safeHref;
              a.target = "_blank";
              a.rel = "noopener noreferrer";
              a.setAttribute("aria-label", label || "Social link");
              a.title = label || "";
              a.innerHTML = svgMarkup; // static trusted SVG icon markup only
              li.appendChild(a);
              frag.appendChild(li);
              addedCount++;
            };
            if (p.instagram && p.instagram.enabled && p.instagram.placements && p.instagram.placements.footer) {
              addIcon(p.instagram.url, "Instagram", '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>');
            }
            if (p.facebook && p.facebook.enabled && p.facebook.placements && p.facebook.placements.footer) {
              addIcon(p.facebook.url, "Facebook", '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg>');
            }
            if (p.youtube && p.youtube.enabled && p.youtube.placements && p.youtube.placements.footer) {
              addIcon(p.youtube.url, "YouTube", '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M23 7.5s-.2-1.6-.9-2.3c-.8-.9-1.8-.9-2.2-1C16.7 4 12 4 12 4s-4.7 0-7.9.2c-.4.1-1.4.1-2.2 1C1.2 5.9 1 7.5 1 7.5S.8 9.4.8 11.3v1.4c0 1.9.2 3.8.2 3.8s.2 1.6.9 2.3c.8.9 1.9.9 2.4 1 1.7.1 7.7.2 7.7.2s4.7 0 7.9-.2c.4-.1 1.4-.1 2.2-1 .7-.7.9-2.3.9-2.3s.2-1.9.2-3.8v-1.4C23.2 9.4 23 7.5 23 7.5zM9.8 15.2V8.6l6.2 3.3-6.2 3.3z"/></svg>');
            }
            if (p.whatsapp && p.whatsapp.enabled && p.whatsapp.placements && p.whatsapp.placements.footer) {
              var waDigits = String(p.whatsapp.phone || p.whatsapp.number || "").replace(/\D/g, "");
              if (waDigits) {
                var waHref = "https://wa.me/" + waDigits + (p.whatsapp.greeting ? "?text=" + encodeURIComponent(p.whatsapp.greeting) : "");
                addIcon(waHref, "WhatsApp", '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M20.5 3.5A11.8 11.8 0 0 0 12 0C5.4 0 .1 5.3.1 11.9c0 2.1.6 4.2 1.6 6L0 24l6.3-1.7a11.9 11.9 0 0 0 5.7 1.5h.01c6.6 0 11.9-5.3 11.9-11.9 0-3.2-1.2-6.2-3.4-8.4z"/></svg>');
              }
            }
            if (p.twitter && p.twitter.enabled && p.twitter.placements && p.twitter.placements.footer) {
              addIcon(p.twitter.url, "X (Twitter)", '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>');
            }
            if (p.linkedin && p.linkedin.enabled && p.linkedin.placements && p.linkedin.placements.footer) {
              addIcon(p.linkedin.url, "LinkedIn", '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6zM2 9h4v12H2z"/><circle cx="4" cy="4" r="2"/></svg>');
            }
            (social.customLinks || []).forEach(function (cl) {
              if (cl && cl.enabled && cl.placements && cl.placements.footer) {
                addIcon(cl.url, cl.label, '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/></svg>');
              }
            });
            if (addedCount > 0) {
              socialUl.innerHTML = "";
              socialUl.appendChild(frag);
            }
          }

          // 3. Floating WhatsApp Chat Button
          if (p.whatsapp && p.whatsapp.enabled && p.whatsapp.floatingEnabled && !document.getElementById("cmsFloatingWhatsApp")) {
            var digits = String(p.whatsapp.phone || "").replace(/\D/g, "");
            if (digits) {
              var floatHref = "https://wa.me/" + digits + (p.whatsapp.greeting ? "?text=" + encodeURIComponent(p.whatsapp.greeting) : "");
              var side = p.whatsapp.floatingPosition === "bottom-left" ? "left:22px;" : "right:22px;";
              var btn = document.createElement("a");
              btn.id = "cmsFloatingWhatsApp";
              btn.href = floatHref;
              btn.target = "_blank";
              btn.rel = "noopener noreferrer";
              btn.setAttribute("aria-label", "Chat on WhatsApp with Christ Mission School");
              btn.setAttribute("title", p.whatsapp.greeting || "Chat with Christ Mission School");
              btn.setAttribute(
                "style",
                "position:fixed;bottom:22px;" +
                  side +
                  "z-index:999;width:54px;height:54px;border-radius:999px;background:#25D366;color:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 10px 26px rgba(15,23,42,0.28);transition:transform .2s ease;"
              );
              btn.innerHTML =
                '<svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><path d="M20.5 3.5A11.8 11.8 0 0 0 12 0C5.4 0 .1 5.3.1 11.9c0 2.1.6 4.2 1.6 6L0 24l6.3-1.7a11.9 11.9 0 0 0 5.7 1.5h.01c6.6 0 11.9-5.3 11.9-11.9 0-3.2-1.2-6.2-3.4-8.4zM12 21.8h-.01c-1.8 0-3.6-.5-5.1-1.4l-.4-.2-3.7 1 1-3.6-.2-.4a9.8 9.8 0 0 1-1.5-5.3c0-5.5 4.4-9.9 9.9-9.9 2.6 0 5.1 1 7 2.9a9.8 9.8 0 0 1 2.9 7c0 5.5-4.4 9.9-9.9 9.9zm5.4-7.4c-.3-.1-1.7-.9-2-1s-.5-.1-.7.1-.8 1-1 1.2-.4.2-.7.1c-.3-.1-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6.1-.1.3-.4.4-.5.1-.2.2-.3.3-.5.1-.2 0-.4 0-.5s-.7-1.6-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4s-1 1-1 2.4 1 2.8 1.2 3c.1.2 2 3.1 4.9 4.4.7.3 1.2.5 1.6.6.7.2 1.3.2 1.8.1.5-.1 1.7-.7 2-1.4.2-.7.2-1.3.2-1.4-.1-.1-.3-.2-.6-.3z"/></svg>';
              document.body.appendChild(btn);
            }
          }
        }
      })
      .catch(function () {});
  }

  /* ============================================================
     MODULE 6 LIVE PUBLIC ADMISSION FORM RUNTIME (admissions.html)
     ============================================================ */
  const staticAdmForm = document.getElementById("admissionForm");
  if (staticAdmForm) {
    fetch("/api/public/admission-form")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (res) {
        if (!res || !res.success || !res.session) return;
        var session = res.session;
        var effectiveStatus = res.effectiveWindowStatus || session.window.status;
        var countsByGrade = res.countsByGrade || {};
        var enabledGrades = (session.grades || []).filter(function (g) { return g.enabled; });

        // Update page banner & header metadata dynamically
        document.title = (session.header.title || "Admission Form") + " " + session.academicYear + " — Christ Mission School";
        var openLead = document.querySelector(".adm-banner__open-lead");
        var openYear = document.querySelector(".adm-banner__open-year");
        var openSub = document.querySelector(".adm-banner__open-sub");
        if (openLead) {
          openLead.textContent =
            effectiveStatus === "closed"
              ? "ADMISSIONS CLOSED"
              : effectiveStatus === "waitlist"
                ? "WAITLIST OPEN"
                : "ADMISSIONS OPEN";
        }
        if (openYear) openYear.textContent = session.academicYear;
        if (openSub && enabledGrades.length > 0) {
          openSub.textContent =
            "Classes: " +
            enabledGrades[0].name +
            (enabledGrades.length > 1 ? " to " + enabledGrades[enabledGrades.length - 1].name : "");
        }

        var admTitle = document.querySelector(".adm-title");
        var admSubSpan = document.querySelector(".adm-subtitle span");
        var admBadge = document.querySelector(".adm-medium-badge");
        var admNote = document.querySelector(".adm-note");
        if (admTitle && session.header.title) admTitle.textContent = session.header.title;
        if (admSubSpan && session.header.subtitle) admSubSpan.textContent = session.header.subtitle;
        if (admBadge && session.header.mediumBadge) admBadge.textContent = session.header.mediumBadge;
        if (admNote && session.header.instructions) {
          admNote.innerHTML =
            '<span><strong>Instructions:</strong> ' + esc(session.header.instructions) +
            (session.header.ageEligibilityNotice
              ? '<br /><span style="color:#92400e;"><strong>Age Eligibility:</strong> ' + esc(session.header.ageEligibilityNotice) + "</span>"
              : "") +
            "</span>";
        }

        // Hide legacy static form and mount live schema-driven form
        staticAdmForm.style.display = "none";
        var mount = document.createElement("div");
        mount.id = "cmsDynamicAdmissionMount";
        staticAdmForm.parentNode.insertBefore(mount, staticAdmForm);

        // If admissions are closed or deadline passed, display customizable banner
        if (effectiveStatus === "closed") {
          // The page stays (navbar, banner, footer); only the form is replaced by this notice
          if (admNote) admNote.style.display = "none";
          mount.innerHTML =
            '<div class="adm-closed" role="status" style="background:#fff;border:1px solid rgba(212,175,55,.45);border-top:4px solid #D4AF37;border-radius:18px;padding:44px 24px 40px;text-align:center;box-shadow:0 10px 30px rgba(15,23,42,.08);margin:24px 0 48px;">' +
              '<picture><source srcset="assets/cms-logo.webp" type="image/webp" />' +
              '<img src="assets/cms-logo.png" alt="Christ Mission School logo" width="104" height="104" style="display:block;margin:0 auto 18px;width:104px;height:104px;object-fit:contain;" /></picture>' +
              '<p style="margin:0 0 8px;font-size:11px;letter-spacing:.18em;text-transform:uppercase;font-weight:700;color:#B8860B;">Session ' + esc(session.academicYear) + "</p>" +
              '<h2 style="font-family:Cormorant Garamond,Georgia,serif;font-size:34px;line-height:1.15;color:#1E3A5F;margin:0 0 14px;">Admissions Are Currently Closed</h2>' +
              '<div style="width:64px;height:2px;margin:0 auto 18px;background:linear-gradient(90deg,transparent,#D4AF37,transparent);"></div>' +
              (session.window.closedBannerMessage
                ? '<p style="color:#475569;max-width:580px;margin:0 auto;line-height:1.7;font-size:15px;">' + esc(session.window.closedBannerMessage) + "</p>"
                : "") +
              '<p style="margin:22px 0 0;"><a href="admission-status.html" style="display:inline-block;padding:10px 22px;border-radius:999px;border:1px solid #1E3A5F;color:#1E3A5F;font-weight:600;font-size:14px;text-decoration:none;">Track an existing application</a></p>' +
            "</div>";
          return;
        }

        var formEl = document.createElement("form");
        formEl.id = "dynamicAdmissionForm";
        formEl.className = "adm-form";
        formEl.noValidate = true;

        function evalCond(field, vals) {
          if (!field.visible) return false;
          if (!field.condition || !field.condition.enabled) return true;
          var depVal = String(vals[field.condition.dependsOnFieldKey] || "").toLowerCase();
          var target = String(field.condition.value || "").toLowerCase();
          if (field.condition.operator === "equals") return depVal === target;
          if (field.condition.operator === "not_equals") return depVal !== target;
          if (field.condition.operator === "contains") return depVal.indexOf(target) !== -1;
          if (field.condition.operator === "not_empty") return depVal.trim().length > 0;
          return true;
        }

        var formHtml = "";
        if (effectiveStatus === "waitlist") {
          formHtml +=
            '<div style="background:#fffbeb;border:1px solid #fde68a;border-radius:12px;padding:14px 18px;margin-bottom:20px;color:#92400e;font-size:14px;">' +
              '<strong>Waitlist Only Mode:</strong> Applications for <strong>' + esc(session.academicYear) + '</strong> are currently being recorded on the priority waitlist.' +
            "</div>";
        }

        // Section 1: Dynamic Grades
        formHtml +=
          '<section class="adm-section">' +
            '<h2 class="adm-section__title"><span class="adm-section__num">1.</span> CHOICE OF ADMISSION (' + esc(session.academicYear) + ')</h2>' +
            '<div class="adm-section__body">' +
              '<label class="adm-label">Class Applying For <span class="req">*</span></label>' +
              '<div class="adm-radio-grid">' +
                enabledGrades
                  .map(function (g, i) {
                    var used = countsByGrade[g.name] || 0;
                    var seatTag = g.seatLimit ? " · " + Math.max(0, g.seatLimit - used) + " seats left" : "";
                    var feeTag = session.submission.paymentEnabled ? " (₹" + (Number(g.fee) || 0) + ")" : "";
                    return (
                      '<label class="adm-radio">' +
                        '<input type="radio" name="class_applying" value="' + esc(g.name) + '"' + (i === 0 ? " checked" : "") + ' required />' +
                        '<span>' + esc(g.name + feeTag) + (seatTag ? '<small style="display:block;font-size:10px;opacity:.7;">' + esc(seatTag.slice(3)) + "</small>" : "") + "</span>" +
                      "</label>"
                    );
                  })
                  .join("") +
              "</div>" +
              '<p id="cmsGradeAgeHint" style="margin-top:10px;font-size:12px;color:#475569;"></p>' +
            "</div>" +
          "</section>";

        // Dynamic Form Sections & Fields (with Passport Photo slots for Student Details & Parent / Guardian Info)
        var photoSlotsConfig = {
          student: session.studentPhoto || {
            status: "mandatory",
            maxSizeMb: 2,
            label: "Upload Passport-Size Photo",
            helperText: "JPG/PNG/WEBP, Max 2MB · Clear front-facing student portrait",
            enableCropZoom: true,
          },
          father: session.parentPhoto || {
            status: "optional",
            maxSizeMb: 2,
            label: "Father's / Guardian's Photo",
            helperText: "JPG/PNG/WEBP, Max 2MB · Passport-size portrait",
            enableCropZoom: true,
          },
          mother: session.motherPhoto || {
            status: "optional",
            maxSizeMb: 2,
            label: "Mother's Photo",
            helperText: "JPG/PNG/WEBP, Max 2MB · Passport-size portrait",
            enableCropZoom: true,
          },
        };

        function buildPassportBoxHtml(slotKey, cfg) {
          if (!cfg || cfg.status === "hidden") return "";
          return (
            '<div class="cms-passport-col" data-passport-slot="' + esc(slotKey) + '">' +
              '<div class="cms-passport-frame" data-pp-frame="' + esc(slotKey) + '" tabindex="0" role="button" aria-label="' + esc(cfg.label || "Upload Passport-Size Photo") + '">' +
                '<div class="cms-passport-placeholder" data-pp-placeholder="' + esc(slotKey) + '">' +
                  '<span class="cms-passport-placeholder__icon" aria-hidden="true">' +
                    '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/></svg>' +
                  "</span>" +
                  '<p class="cms-passport-placeholder__title">' + esc(cfg.label || "Upload Passport-Size Photo") + (cfg.status === "mandatory" ? ' <span class="req">*</span>' : "") + "</p>" +
                  '<p class="cms-passport-placeholder__sub">JPG/PNG, Max ' + esc(String(cfg.maxSizeMb || 2)) + "MB</p>" +
                "</div>" +
                '<img data-pp-img="' + esc(slotKey) + '" alt="' + esc(cfg.label || "Passport photo preview") + '" style="display:none;" />' +
                '<div class="cms-passport-overlay" data-pp-overlay="' + esc(slotKey) + '" style="display:none;">' +
                  '<button type="button" class="cms-passport-btn" data-pp-change="' + esc(slotKey) + '">Change Photo</button>' +
                  (cfg.enableCropZoom ? '<button type="button" class="cms-passport-btn cms-passport-btn--gold" data-pp-crop="' + esc(slotKey) + '">Crop / Zoom</button>' : "") +
                  '<button type="button" class="cms-passport-btn cms-passport-btn--danger" data-pp-remove="' + esc(slotKey) + '">Remove</button>' +
                "</div>" +
                '<input type="file" data-pp-input="' + esc(slotKey) + '" accept="image/jpeg,image/png,image/webp" style="display:none;" />' +
              "</div>" +
              '<div class="cms-passport-actions" data-pp-actions="' + esc(slotKey) + '" style="display:none;">' +
                '<button type="button" class="cms-passport-btn" data-pp-change="' + esc(slotKey) + '">Change</button>' +
                (cfg.enableCropZoom ? '<button type="button" class="cms-passport-btn cms-passport-btn--gold" data-pp-crop="' + esc(slotKey) + '">Crop</button>' : "") +
                '<button type="button" class="cms-passport-btn cms-passport-btn--danger" data-pp-remove="' + esc(slotKey) + '">Remove</button>' +
              "</div>" +
              (cfg.helperText ? '<p class="cms-passport-helper">' + esc(cfg.helperText) + "</p>" : "") +
              '<p class="cms-passport-error" data-pp-error="' + esc(slotKey) + '" style="display:none;"></p>' +
            "</div>"
          );
        }

        var activePhotoSlots = [];

        (session.sections || []).forEach(function (sec, sIdx) {
          var visibleFields = (sec.fields || []).filter(function (f) { return f.visible; });
          var isStudentSection = sec.id === "sec-student" || sIdx === 0;
          var isParentSection = sec.id === "sec-parent" || /parent|guardian/i.test(sec.title || "");

          var sectionBoxesHtml = "";
          if (isStudentSection && photoSlotsConfig.student.status !== "hidden") {
            sectionBoxesHtml += buildPassportBoxHtml("student", photoSlotsConfig.student);
            activePhotoSlots.push({ key: "student", cfg: photoSlotsConfig.student, sectionName: sec.title });
          }
          if (isParentSection) {
            if (photoSlotsConfig.father.status !== "hidden") {
              sectionBoxesHtml += buildPassportBoxHtml("father", photoSlotsConfig.father);
              activePhotoSlots.push({ key: "father", cfg: photoSlotsConfig.father, sectionName: sec.title });
            }
            if (photoSlotsConfig.mother.status !== "hidden") {
              sectionBoxesHtml += buildPassportBoxHtml("mother", photoSlotsConfig.mother);
              activePhotoSlots.push({ key: "mother", cfg: photoSlotsConfig.mother, sectionName: sec.title });
            }
          }

          if (visibleFields.length === 0 && !sectionBoxesHtml) return;
          var fieldsHtml = visibleFields
            .map(function (f) {
              var spanStyle = f.width === "full" ? "grid-column:1 / -1;" : "";
              var reqStar = f.required ? ' <span class="req">*</span>' : "";
              // Each label is tied to its control (or its group) so screen readers announce the field name
              var fid = "dyn_" + String(f.key || "").replace(/[^A-Za-z0-9_-]/g, "_");
              var isGroup = f.type === "radio" || f.type === "checkbox";
              var minLen = f.validation ? parseInt(f.validation.minLength, 10) : NaN;
              var maxLen = f.validation ? parseInt(f.validation.maxLength, 10) : NaN;
              var inputHtml = "";
              if (f.type === "textarea") {
                inputHtml = '<textarea id="' + fid + '" name="' + esc(f.key) + '" rows="3" placeholder="' + esc(f.placeholder || "") + '"' + (f.required ? " required" : "") + "></textarea>";
              } else if (f.type === "select") {
                inputHtml =
                  '<select id="' + fid + '" name="' + esc(f.key) + '"' + (f.required ? " required" : "") + '>' +
                    '<option value="">' + esc(f.placeholder || "Select an option") + "</option>" +
                    (f.options || []).map(function (o) { return '<option value="' + esc(o) + '">' + esc(o) + "</option>"; }).join("") +
                  "</select>";
              } else if (f.type === "radio") {
                inputHtml =
                  '<div class="adm-inline-radios" role="radiogroup" aria-labelledby="' + fid + '_label">' +
                    (f.options || []).map(function (o) {
                      return '<label class="adm-radio"><input type="radio" name="' + esc(f.key) + '" value="' + esc(o) + '"' + (f.required ? " required" : "") + ' /><span>' + esc(o) + "</span></label>";
                    }).join("") +
                  "</div>";
              } else if (f.type === "checkbox") {
                inputHtml =
                  '<div class="adm-inline-radios" role="group" aria-labelledby="' + fid + '_label">' +
                    (f.options || []).map(function (o) {
                      return '<label class="adm-radio"><input type="checkbox" name="' + esc(f.key) + '" value="' + esc(o) + '" /><span>' + esc(o) + "</span></label>";
                    }).join("") +
                  "</div>";
              } else if (f.type === "file") {
                var accept = (f.validation && f.validation.acceptedFormats ? f.validation.acceptedFormats.map(function (x) { return "." + x.toLowerCase(); }).join(",") : ".pdf,.jpg,.jpeg,.png");
                inputHtml = '<input type="file" id="' + fid + '" name="' + esc(f.key) + '" accept="' + esc(accept) + '"' + (f.required ? " required" : "") + " />";
              } else {
                var t = f.type === "phone" ? "tel" : f.type;
                inputHtml =
                  '<input type="' + esc(t) + '" id="' + fid + '" name="' + esc(f.key) + '" placeholder="' + esc(f.placeholder || "") + '"' +
                  (f.required ? " required" : "") +
                  (minLen > 0 ? ' minlength="' + minLen + '"' : "") +
                  (maxLen > 0 ? ' maxlength="' + maxLen + '"' : "") +
                  (f.validation && f.validation.pattern ? ' pattern="' + esc(f.validation.pattern) + '"' : "") +
                  " />";
              }
              return (
                '<div class="adm-field" data-dyn-field="' + esc(f.key) + '" style="' + spanStyle + '">' +
                  (isGroup
                    ? '<label id="' + fid + '_label">' + esc(f.label) + reqStar + "</label>"
                    : '<label for="' + fid + '">' + esc(f.label) + reqStar + "</label>") +
                  inputHtml +
                  (f.helperText ? '<small style="display:block;margin-top:4px;font-size:11px;color:#64748b;">' + esc(f.helperText) + "</small>" : "") +
                "</div>"
              );
            })
            .join("");

          formHtml +=
            '<section class="adm-section" data-dyn-section="' + esc(sec.id) + '" data-has-passport="' + (sectionBoxesHtml ? "1" : "0") + '">' +
              '<h2 class="adm-section__title"><span class="adm-section__num">' + (sIdx + 2) + '.</span> ' + esc(sec.title.toUpperCase()) + "</h2>" +
              '<div class="adm-section__body">' +
                (sec.description ? '<p style="margin:0 0 14px;font-size:13px;color:#64748b;">' + esc(sec.description) + "</p>" : "") +
                (sectionBoxesHtml
                  ? '<div class="cms-student-layout"><div class="cms-student-fields">' + fieldsHtml + '</div><div class="cms-passport-group">' + sectionBoxesHtml + "</div></div>"
                  : '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:16px;">' + fieldsHtml + "</div>") +
              "</div>" +
            "</section>";
        });

        // Document Checklist Section
        var activeDocs = (session.documents || []).filter(function (d) { return d.status !== "hidden"; });
        if (activeDocs.length > 0) {
          formHtml +=
            '<section class="adm-section">' +
              '<h2 class="adm-section__title"><span class="adm-section__num">' + ((session.sections || []).length + 2) + '.</span> REQUIRED DOCUMENTS</h2>' +
              '<div class="adm-section__body">' +
                '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:14px;">' +
                  activeDocs
                    .map(function (doc) {
                      var accept = (doc.acceptedFormats || ["PDF", "JPG", "PNG"]).map(function (x) { return "." + x.toLowerCase(); }).join(",");
                      return (
                        '<div class="adm-field" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px;">' +
                          '<label style="font-weight:600;color:#1E3A5F;">' + esc(doc.label) + (doc.status === "mandatory" ? ' <span class="req">*</span>' : ' <span style="font-weight:400;color:#64748b;">(Optional)</span>') + "</label>" +
                          '<p style="margin:2px 0 8px;font-size:11px;color:#64748b;">' + esc(doc.description) + " · " + esc((doc.acceptedFormats || []).join("/")) + " (Max " + doc.maxSizeMb + "MB)</p>" +
                          '<input type="file" data-doc-key="' + esc(doc.key) + '" data-doc-label="' + esc(doc.label) + '" aria-label="' + esc("Upload " + doc.label) + '" data-doc-max="' + (Number(doc.maxSizeMb) || 5) + '" accept="' + esc(accept) + '"' + (doc.status === "mandatory" ? " required" : "") + " />" +
                        "</div>"
                      );
                    })
                    .join("") +
                "</div>" +
              "</div>" +
            "</section>";
        }

        // Declaration & Submit (Dynamic per Super Admin Payment Toggle)
        var initialFee = (enabledGrades[0] && enabledGrades[0].fee != null)
          ? enabledGrades[0].fee
          : (session.submission.defaultFeeAmount || 150);
        var pm = session.submission.paymentMethods || { qr: true, manualOffline: true };
        var methodLabels = [];
        if (pm.qr !== false) methodLabels.push("School UPI QR");
        if (pm.manualOffline !== false) methodLabels.push("School Office Counter");

        formHtml +=
          '<section class="adm-section">' +
            '<h2 class="adm-section__title"><span class="adm-section__num">' + ((session.sections || []).length + (activeDocs.length ? 3 : 2)) + '.</span> DECLARATION &amp; SUBMISSION</h2>' +
            '<div class="adm-section__body">' +
              '<label style="display:flex;align-items:flex-start;gap:10px;font-size:13px;color:#334155;cursor:pointer;line-height:1.55;">' +
                '<input type="checkbox" id="dynDeclareCheck" required style="margin-top:3px;" />' +
                '<span>' + esc(session.header.declarationTerms) + "</span>" +
              "</label>" +
              (session.submission.paymentEnabled
                ? '<div id="cmsFeeSummaryCard" style="margin-top:16px;padding:16px 18px;border-radius:14px;background:#FDF8E7;border:1.5px solid rgba(212,175,55,0.55);color:#1E3A5F;">' +
                    '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;padding-bottom:10px;border-bottom:1px dashed rgba(30,58,95,0.2);">' +
                      '<strong style="font-size:14px;">Application Fee Breakdown (<span id="cmsFeeGradeName">' + esc((enabledGrades[0] && enabledGrades[0].name) || "Selected Class") + '</span>)</strong>' +
                      '<span id="cmsFeeAmountBadge" style="font-size:18px;font-weight:800;color:#1E3A5F;">₹' + initialFee + '.00</span>' +
                    "</div>" +
                    '<div style="display:flex;justify-content:space-between;font-size:12.5px;color:#475569;margin-top:8px;"><span>Convenience / Gateway Charges</span><span>₹0.00</span></div>' +
                    '<div style="display:flex;justify-content:space-between;font-size:13.5px;font-weight:700;color:#0f172a;margin-top:6px;"><span>Total Payable at Checkout</span><span id="cmsFeeTotalValue">₹' + initialFee + '.00</span></div>' +
                    '<p style="margin:10px 0 0;font-size:12.5px;color:#334155;line-height:1.5;">' + esc(session.submission.paymentInstructions) + "</p>" +
                    (methodLabels.length
                      ? '<p style="margin:8px 0 0;font-size:11.5px;color:#1E3A5F;font-weight:600;">Accepted Modes: ' + esc(methodLabels.join(" · ")) + "</p>"
                      : "") +
                  "</div>"
                : "") +
              '<div id="dynFormError" role="alert" style="display:none;margin-top:12px;padding:10px 14px;border-radius:10px;background:#fff1f2;border:1px solid #fecdd3;color:#be123c;font-size:13px;font-weight:500;"></div>' +
              '<div style="margin-top:18px;display:flex;justify-content:flex-end;">' +
                '<button type="submit" id="dynSubmitBtn" class="btn btn--navy" style="padding:14px 28px;font-size:14px;' +
                  (session.submission.paymentEnabled ? "background:#047857;border-color:#047857;" : "") + '">' +
                  (session.submission.paymentEnabled ? "PROCEED TO PAYMENT (₹" + initialFee + ")" : "SUBMIT ADMISSION APPLICATION") +
                "</button>" +
              "</div>" +
            "</div>" +
          "</section>";

        formEl.innerHTML = formHtml;
        mount.appendChild(formEl);

        /* ---- Multi-Slot Passport-Size Photo Controllers (Student, Father/Guardian, Mother) ---- */
        var passportDataUrls = { student: "", father: "", mother: "" };
        var passportErrorSetters = {};

        function openPassportCropModal(srcUrl, titleText, onApply) {
          var existing = document.getElementById("cmsPassportCropModal");
          if (existing) existing.remove();

          var zoom = 1.1;
          var ox = 0;
          var oy = 0;
          var dragging = false;
          var startX = 0;
          var startY = 0;
          var startOx = 0;
          var startOy = 0;

          var modal = document.createElement("div");
          modal.id = "cmsPassportCropModal";
          modal.className = "cms-crop-modal";
          modal.setAttribute("role", "dialog");
          modal.setAttribute("aria-modal", "true");
          modal.innerHTML =
            '<div class="cms-crop-card">' +
              '<div class="cms-crop-head">' +
                '<span>' + esc(titleText || "Adjust Passport Photo (3.5 × 4.5)") + '</span>' +
                '<button type="button" id="cmsCropClose" aria-label="Close crop dialog" style="background:none;border:0;color:#fff;font-size:18px;cursor:pointer;">&times;</button>' +
              "</div>" +
              '<div class="cms-crop-body">' +
                '<p style="margin:0;font-size:12px;color:#64748b;text-align:center;">Drag photo to center the face inside the oval passport guide, then adjust zoom.</p>' +
                '<div class="cms-crop-stage" id="cmsCropStage">' +
                  '<img id="cmsCropImg" alt="Crop preview" />' +
                  '<div class="cms-crop-guide"></div>' +
                "</div>" +
                '<div class="cms-crop-controls">' +
                  '<span>Zoom</span>' +
                  '<input type="range" id="cmsCropZoom" min="1" max="2.6" step="0.05" value="1.1" />' +
                  '<strong id="cmsCropZoomVal" style="min-width:34px;text-align:right;">1.1×</strong>' +
                "</div>" +
                '<div class="cms-crop-foot">' +
                  '<button type="button" class="cms-passport-btn" id="cmsCropCancel">Cancel</button>' +
                  '<button type="button" class="cms-passport-btn cms-passport-btn--gold" id="cmsCropApply" style="padding:7px 14px;font-size:12px;">Apply Passport Crop</button>' +
                "</div>" +
              "</div>" +
            "</div>";
          document.body.appendChild(modal);

          var cropImg = document.getElementById("cmsCropImg");
          if (cropImg) cropImg.src = srcUrl;
          var cropStage = document.getElementById("cmsCropStage");
          var zoomInput = document.getElementById("cmsCropZoom");
          var zoomVal = document.getElementById("cmsCropZoomVal");

          function applyTransform() {
            cropImg.style.transform = "translate(" + ox + "px, " + oy + "px) scale(" + zoom + ")";
            zoomVal.textContent = zoom.toFixed(1) + "×";
          }
          applyTransform();

          zoomInput.addEventListener("input", function () {
            zoom = Number(zoomInput.value) || 1;
            applyTransform();
          });

          function startDrag(clientX, clientY) {
            dragging = true;
            startX = clientX;
            startY = clientY;
            startOx = ox;
            startOy = oy;
          }
          function moveDrag(clientX, clientY) {
            if (!dragging) return;
            ox = startOx + (clientX - startX);
            oy = startOy + (clientY - startY);
            applyTransform();
          }

          function onMove(ev) { moveDrag(ev.clientX, ev.clientY); }
          function onUp() { dragging = false; }
          function onEsc(ev) { if (ev.key === "Escape") closeModal(); }

          cropStage.addEventListener("mousedown", function (ev) { startDrag(ev.clientX, ev.clientY); });
          window.addEventListener("mousemove", onMove);
          window.addEventListener("mouseup", onUp);
          window.addEventListener("keydown", onEsc);
          cropStage.addEventListener("touchstart", function (ev) {
            if (ev.touches[0]) startDrag(ev.touches[0].clientX, ev.touches[0].clientY);
          }, { passive: true });
          cropStage.addEventListener("touchmove", function (ev) {
            if (ev.touches[0]) moveDrag(ev.touches[0].clientX, ev.touches[0].clientY);
          }, { passive: true });
          cropStage.addEventListener("touchend", function () { dragging = false; });

          function closeModal() {
            window.removeEventListener("mousemove", onMove);
            window.removeEventListener("mouseup", onUp);
            window.removeEventListener("keydown", onEsc);
            modal.remove();
          }
          document.getElementById("cmsCropClose").addEventListener("click", closeModal);
          document.getElementById("cmsCropCancel").addEventListener("click", closeModal);

          document.getElementById("cmsCropApply").addEventListener("click", function () {
            var outW = 350;
            var outH = 450;
            var cvs = document.createElement("canvas");
            cvs.width = outW;
            cvs.height = outH;
            var ctx = cvs.getContext("2d");
            if (ctx && cropImg.naturalWidth && cropImg.naturalHeight) {
              ctx.fillStyle = "#FFFFFF";
              ctx.fillRect(0, 0, outW, outH);
              var frameW = 210;
              var frameH = 270;
              var scaleRatio = outW / frameW;
              var baseScale = Math.max(frameW / cropImg.naturalWidth, frameH / cropImg.naturalHeight);
              var drawW = cropImg.naturalWidth * baseScale * zoom * scaleRatio;
              var drawH = cropImg.naturalHeight * baseScale * zoom * scaleRatio;
              var dx = (outW - drawW) / 2 + ox * scaleRatio;
              var dy = (outH - drawH) / 2 + oy * scaleRatio;
              ctx.drawImage(cropImg, dx, dy, drawW, drawH);
              onApply(cvs.toDataURL("image/jpeg", 0.9));
            }
            closeModal();
          });
        }

        activePhotoSlots.forEach(function (slot) {
          var key = slot.key;
          var cfg = slot.cfg;
          var frame = formEl.querySelector('[data-pp-frame="' + key + '"]');
          var input = formEl.querySelector('[data-pp-input="' + key + '"]');
          var img = formEl.querySelector('[data-pp-img="' + key + '"]');
          var placeholder = formEl.querySelector('[data-pp-placeholder="' + key + '"]');
          var overlay = formEl.querySelector('[data-pp-overlay="' + key + '"]');
          var actions = formEl.querySelector('[data-pp-actions="' + key + '"]');
          var errEl = formEl.querySelector('[data-pp-error="' + key + '"]');
          if (!frame || !input) return;

          function setSlotError(msg) {
            if (!errEl) return;
            errEl.textContent = msg || "";
            errEl.style.display = msg ? "block" : "none";
            frame.classList.toggle("is-invalid", Boolean(msg));
          }
          passportErrorSetters[key] = setSlotError;

          function updateSlotUi(dataUrl) {
            passportDataUrls[key] = dataUrl || "";
            setSlotError("");
            if (passportDataUrls[key]) {
              img.src = passportDataUrls[key];
              img.style.display = "block";
              placeholder.style.display = "none";
              if (overlay) overlay.style.display = "flex";
              if (actions) actions.style.display = "flex";
              frame.classList.add("has-photo");
            } else {
              img.removeAttribute("src");
              img.style.display = "none";
              placeholder.style.display = "flex";
              if (overlay) overlay.style.display = "none";
              if (actions) actions.style.display = "none";
              frame.classList.remove("has-photo");
            }
          }

          function handleFile(file) {
            if (!file) return;
            var allowed = ["image/jpeg", "image/png", "image/webp"];
            if (allowed.indexOf(file.type) === -1) {
              setSlotError("Unsupported format. Please upload JPG, PNG, or WEBP.");
              return;
            }
            var maxBytes = (cfg.maxSizeMb || 2) * 1024 * 1024;
            if (file.size > maxBytes) {
              setSlotError("Photo exceeds the " + (cfg.maxSizeMb || 2) + "MB size limit.");
              return;
            }
            var reader = new FileReader();
            reader.onload = function () {
              var resUrl = String(reader.result || "");
              if (!resUrl) return;
              updateSlotUi(resUrl);
              if (cfg.enableCropZoom) {
                openPassportCropModal(resUrl, "Adjust " + (cfg.label || "Passport Photo"), updateSlotUi);
              }
            };
            reader.readAsDataURL(file);
          }

          frame.addEventListener("click", function (ev) {
            if (ev.target && ev.target.closest("button")) return;
            if (!passportDataUrls[key]) input.click();
          });
          frame.addEventListener("keydown", function (ev) {
            if ((ev.key === "Enter" || ev.key === " ") && !passportDataUrls[key]) {
              ev.preventDefault();
              input.click();
            }
          });
          frame.addEventListener("dragover", function (ev) {
            ev.preventDefault();
            frame.classList.add("is-dragover");
          });
          frame.addEventListener("dragleave", function () {
            frame.classList.remove("is-dragover");
          });
          frame.addEventListener("drop", function (ev) {
            ev.preventDefault();
            frame.classList.remove("is-dragover");
            if (ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0]) {
              handleFile(ev.dataTransfer.files[0]);
            }
          });
          input.addEventListener("change", function () {
            if (input.files && input.files[0]) handleFile(input.files[0]);
            input.value = "";
          });

          formEl.querySelectorAll('[data-pp-change="' + key + '"]').forEach(function (b) {
            b.addEventListener("click", function (ev) { ev.stopPropagation(); input.click(); });
          });
          formEl.querySelectorAll('[data-pp-crop="' + key + '"]').forEach(function (b) {
            b.addEventListener("click", function (ev) {
              ev.stopPropagation();
              if (passportDataUrls[key]) {
                openPassportCropModal(passportDataUrls[key], "Adjust " + (cfg.label || "Passport Photo"), updateSlotUi);
              }
            });
          });
          formEl.querySelectorAll('[data-pp-remove="' + key + '"]').forEach(function (b) {
            b.addEventListener("click", function (ev) { ev.stopPropagation(); updateSlotUi(""); });
          });
        });

        function readCurrentValues() {
          var vals = {};
          var fd = new FormData(formEl);
          fd.forEach(function (val, key) {
            if (typeof val === "string") vals[key] = vals[key] ? vals[key] + ", " + val : val;
          });
          return vals;
        }

        function refreshDynamicState() {
          var vals = readCurrentValues();
          var gradeObj = enabledGrades.find(function (g) { return g.name === vals.class_applying; }) || enabledGrades[0];
          var ageHint = document.getElementById("cmsGradeAgeHint");
          if (ageHint && gradeObj) {
            ageHint.textContent =
              gradeObj.minDob && gradeObj.maxDob
                ? "Eligible Date of Birth for " + gradeObj.name + ": " + gradeObj.minDob + " to " + gradeObj.maxDob
                : "";
          }
          var submitBtn = document.getElementById("dynSubmitBtn");
          if (submitBtn && session.submission.paymentEnabled && gradeObj) {
            var liveFee = gradeObj.fee != null ? gradeObj.fee : (session.submission.defaultFeeAmount || 150);
            submitBtn.textContent = "PROCEED TO PAYMENT (₹" + liveFee + ")";
            var gNameEl = document.getElementById("cmsFeeGradeName");
            var gAmtEl = document.getElementById("cmsFeeAmountBadge");
            var gTotEl = document.getElementById("cmsFeeTotalValue");
            if (gNameEl) gNameEl.textContent = gradeObj.name;
            if (gAmtEl) gAmtEl.textContent = "₹" + liveFee + ".00";
            if (gTotEl) gTotEl.textContent = "₹" + liveFee + ".00";
          }

          // Re-evaluate conditional visibility for every dynamic field
          (session.sections || []).forEach(function (sec) {
            var visibleInSec = 0;
            (sec.fields || []).forEach(function (f) {
              var wrapper = formEl.querySelector('[data-dyn-field="' + f.key + '"]');
              if (!wrapper) return;
              var show = evalCond(f, vals);
              wrapper.style.display = show ? "" : "none";
              wrapper.querySelectorAll("input, select, textarea").forEach(function (inp) {
                inp.disabled = !show;
              });
              if (show) visibleInSec++;
            });
            var secEl = formEl.querySelector('[data-dyn-section="' + sec.id + '"]');
            var keepForPassport = secEl && secEl.getAttribute("data-has-passport") === "1";
            if (secEl) secEl.style.display = (visibleInSec > 0 || keepForPassport) ? "" : "none";
          });
        }

        formEl.addEventListener("change", refreshDynamicState);
        formEl.addEventListener("input", refreshDynamicState);
        refreshDynamicState();

        formEl.addEventListener("submit", function (e) {
          e.preventDefault();
          var errBox = document.getElementById("dynFormError");
          errBox.style.display = "none";

          if (!formEl.checkValidity()) {
            formEl.reportValidity();
            return;
          }

          // Validate all mandatory Passport Photos (Student, Father/Guardian, Mother)
          for (var pIdx = 0; pIdx < activePhotoSlots.length; pIdx++) {
            var pSlot = activePhotoSlots[pIdx];
            if (pSlot.cfg.status === "mandatory" && !passportDataUrls[pSlot.key]) {
              var msg = "Please upload " + (pSlot.cfg.label || "the required passport-size photo") + " before submitting.";
              if (passportErrorSetters[pSlot.key]) passportErrorSetters[pSlot.key](msg);
              errBox.textContent = msg + " (" + pSlot.sectionName + ")";
              errBox.style.display = "block";
              var targetFrame = formEl.querySelector('[data-pp-frame="' + pSlot.key + '"]');
              if (targetFrame && targetFrame.scrollIntoView) {
                targetFrame.scrollIntoView({ behavior: "smooth", block: "center" });
              }
              return;
            }
          }

          var vals = readCurrentValues();
          var gradeObj = enabledGrades.find(function (g) { return g.name === vals.class_applying; }) || enabledGrades[0];

          // Age eligibility check if minDob / maxDob configured
          if (gradeObj && vals.dob) {
            if ((gradeObj.minDob && vals.dob < gradeObj.minDob) || (gradeObj.maxDob && vals.dob > gradeObj.maxDob)) {
              errBox.textContent =
                "Student Date of Birth (" + vals.dob + ") is outside the eligible range for " + gradeObj.name +
                " (" + (gradeObj.minDob || "any") + " to " + (gradeObj.maxDob || "any") + ").";
              errBox.style.display = "block";
              return;
            }
          }

          // Validate uploaded document sizes + combined request budget (< 10 MB raw -> < 14 MB base64 JSON)
          var uploadedDocs = [];
          var totalUploadBytes = 0;
          var docInputs = formEl.querySelectorAll("input[data-doc-key]");
          for (var i = 0; i < docInputs.length; i++) {
            var inp = docInputs[i];
            if (inp.files && inp.files[0]) {
              var file = inp.files[0];
              var maxMb = Number(inp.getAttribute("data-doc-max") || 5);
              if (file.size > maxMb * 1024 * 1024) {
                errBox.textContent = inp.getAttribute("data-doc-label") + " exceeds the " + maxMb + " MB limit.";
                errBox.style.display = "block";
                return;
              }
              totalUploadBytes += file.size;
              uploadedDocs.push({
                id: "doc-" + Date.now() + "-" + i,
                key: inp.getAttribute("data-doc-key"),
                label: inp.getAttribute("data-doc-label"),
                fileName: file.name,
                size: file.size,
                type: file.type || "application/octet-stream",
                _file: file,
              });
            }
          }
          if (totalUploadBytes > 10 * 1024 * 1024) {
            errBox.textContent = "Combined uploaded documents exceed 10 MB. Please compress or upload smaller scans.";
            errBox.style.display = "block";
            return;
          }

          // Extract core fields + preserve any additional custom fields
          var coreKeys = {
            class_applying: 1, student_name: 1, dob: 1, gender: 1, nationality: 1,
            religion: 1, blood_group: 1, aadhaar: 1, father_name: 1, father_occupation: 1,
            mother_name: 1, parent_phone: 1, parent_email: 1, residential_address: 1,
            pin_code: 1, previous_school_name: 1, previous_board: 1, tc_number: 1,
          };
          var customFields = {};
          Object.keys(vals).forEach(function (k) {
            if (!coreKeys[k] && vals[k]) customFields[k] = vals[k];
          });

          var feeAmount = gradeObj ? gradeObj.fee : session.submission.defaultFeeAmount || 150;
          var payload = {
            status: effectiveStatus === "waitlist" ? "Under Review" : "Pending",
            sessionYear: session.academicYear,
            schemaVersion: session.version,
            customFields: customFields,
            student: {
              fullName: vals.student_name || "Applicant",
              dob: vals.dob || "",
              gender: vals.gender || "",
              classApplying: vals.class_applying || (gradeObj && gradeObj.name) || "Nursery",
              nationality: vals.nationality || "Indian",
              religion: vals.religion || "",
              bloodGroup: vals.blood_group || "",
              aadhaar: vals.aadhaar || "",
              photoUrl: passportDataUrls.student || "",
            },
            parent: {
              fatherName: vals.father_name || "",
              fatherOccupation: vals.father_occupation || "",
              motherName: vals.mother_name || "",
              phone: vals.parent_phone || "",
              email: vals.parent_email || "",
              fatherPhotoUrl: passportDataUrls.father || "",
              motherPhotoUrl: passportDataUrls.mother || "",
            },
            address: {
              street: vals.residential_address || "",
              city: "Purnea",
              district: "Purnea",
              state: "Bihar",
              pin: vals.pin_code || "",
            },
            previousSchool: {
              name: vals.previous_school_name || "First-time School Entrant",
              board: vals.previous_board || "",
              lastClass: "",
              tcNo: vals.tc_number || "",
              tcDate: "",
            },
            payment: {
              amount: session.submission.paymentEnabled ? feeAmount : 0,
              currency: "INR",
              status: session.submission.paymentEnabled ? "Pending" : "Free",
              method: session.submission.paymentEnabled ? "" : "No Fee Required",
              reference: session.submission.paymentEnabled ? "" : "FEE-DISABLED",
            },
            submissionState: session.submission.paymentEnabled
              ? "Payment Pending"
              : "Submitted (No Fee Required)",
            documents: uploadedDocs,
            notes: effectiveStatus === "waitlist" ? "Submitted during Waitlist Only window." : "",
          };

          var submitBtnEl = document.getElementById("dynSubmitBtn");
          if (submitBtnEl) {
            submitBtnEl.disabled = true;
            submitBtnEl.textContent = session.submission.paymentEnabled
              ? "SAVING DRAFT & OPENING CHECKOUT…"
              : "SUBMITTING APPLICATION…";
          }

          // Read the chosen files so the documents themselves reach the school (not just their names)
          var readDocs = uploadedDocs.map(function (d) {
            return new Promise(function (resolve, reject) {
              var fr = new FileReader();
              fr.onload = function () { d.dataUrl = fr.result; delete d._file; resolve(); };
              fr.onerror = function () { reject(new Error(d.label + " could not be read. Please choose the file again.")); };
              fr.readAsDataURL(d._file);
            });
          });

          // Always persist to backend first (Payment Pending draft when ON, or Submitted Free when OFF)
          Promise.all(readDocs)
            .then(function () {
              return fetch("/api/public/admissions", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
              });
            })
            .then(function (r) {
              return r.json().catch(function () { return {}; }).then(function (body) {
                if (!r.ok) throw new Error((body && body.message) || "Server returned " + r.status);
                return body;
              });
            })
            .then(function (saved) {
              var savedApp = (saved && saved.data) || payload;
              var appId = savedApp.id || (session.applicationIdPrefix + "0001");
              var phoneDigits = String((savedApp.parent && savedApp.parent.phone) || vals.parent_phone || "")
                .replace(/\D/g, "")
                .slice(-10);

              if (session.submission.paymentEnabled) {
                var checkoutPayload = Object.assign({}, savedApp, {
                  gatewayConfig: session.submission,
                  father: {
                    name: (savedApp.parent && savedApp.parent.fatherName) || vals.father_name || "",
                    mobile: phoneDigits,
                    email: (savedApp.parent && savedApp.parent.email) || vals.parent_email || "",
                  },
                  mother: { name: (savedApp.parent && savedApp.parent.motherName) || vals.mother_name || "" },
                });
                // Guard sessionStorage so QuotaExceededError never tricks the parent into duplicate submission
                try {
                  sessionStorage.setItem("cms_pending_submission", JSON.stringify(checkoutPayload));
                } catch (_) {}
                var tokenQs = savedApp.checkoutToken ? "&token=" + encodeURIComponent(savedApp.checkoutToken) : "";
                window.location.href = "payment.html?appId=" + encodeURIComponent(appId) + tokenQs;
              } else {
                try {
                  sessionStorage.setItem(
                    "cms_latest_receipt",
                    JSON.stringify({
                      id: appId,
                      phone: phoneDigits,
                      studentName: (savedApp.student && savedApp.student.fullName) || vals.student_name,
                      submittedMode: "free",
                      confirmationTitle: session.submission.confirmationTitle,
                      confirmationMessage: session.submission.confirmationMessage,
                    })
                  );
                } catch (errStore) {}
                window.location.href = "/admission-status?id=" + encodeURIComponent(appId) + "&submitted=free";
              }
            })
            .catch(function (err) {
              errBox.textContent = "Could not submit application: " + err.message;
              errBox.style.display = "block";
              if (submitBtnEl) {
                submitBtnEl.disabled = false;
                submitBtnEl.textContent = session.submission.paymentEnabled
                  ? "PROCEED TO PAYMENT (₹" + feeAmount + ")"
                  : "SUBMIT ADMISSION APPLICATION";
              }
            });
        });
      })
      .catch(function () {});
  }

  /* ============================================================
     PUBLIC NEWS & EVENTS RENDERER (news.html & index.html #homeNews)
     ============================================================ */
  const newsPageEl = document.getElementById("newsPage");
  const homeNewsSection = document.getElementById("homeNews");

  function buildNewsCard(post) {
    const article = document.createElement("article");
    article.className = "news-card";
    const link = document.createElement("a");
    link.className = "news-card__link";
    link.href = "news.html?post=" + encodeURIComponent(post.slug || post.id);

    const media = document.createElement("div");
    media.className = "news-card__media";
    const img = document.createElement("img");
    img.src = safePublicUrl(post.coverImage, false) || "/assets/cms-students-hero.webp";
    img.alt = post.title || "School news";
    img.loading = "lazy";
    media.appendChild(img);

    if (post.category) {
      const tag = document.createElement("span");
      tag.className = "news-card__tag" + (post.category === "Event" ? " news-card__tag--event" : "");
      tag.textContent = post.category;
      media.appendChild(tag);
    }

    const body = document.createElement("div");
    body.className = "news-card__body";
    if (post.publishDate) {
      const dt = document.createElement("p");
      dt.className = "news-card__date";
      dt.textContent = post.publishDate;
      body.appendChild(dt);
    }
    const title = document.createElement("h3");
    title.className = "news-card__title";
    title.textContent = post.title || "Announcement";
    body.appendChild(title);

    if (post.eventDate) {
      const ev = document.createElement("p");
      ev.className = "news-card__event";
      ev.textContent = "Event: " + post.eventDate + (post.eventTime ? " · " + post.eventTime : "") + (post.venue ? " · " + post.venue : "");
      body.appendChild(ev);
    }
    if (post.excerpt) {
      const ex = document.createElement("p");
      ex.className = "news-card__excerpt";
      ex.textContent = post.excerpt;
      body.appendChild(ex);
    }
    const more = document.createElement("span");
    more.className = "news-card__more";
    more.textContent = "Read more →";
    body.appendChild(more);

    link.appendChild(media);
    link.appendChild(body);
    article.appendChild(link);
    return article;
  }

  if (newsPageEl || homeNewsSection) {
    fetch("/api/public/news")
      .then(function (r) { return r.ok ? r.json().catch(function () { return null; }) : null; })
      .then(function (res) {
        const items = (res && res.success && Array.isArray(res.data)) ? res.data : [];

        // Homepage Latest News section
        if (homeNewsSection) {
          const homeList = document.getElementById("homeNewsList");
          if (homeList && items.length > 0) {
            homeList.innerHTML = "";
            items.slice(0, 3).forEach(function (post) {
              homeList.appendChild(buildNewsCard(post));
            });
            homeNewsSection.hidden = false;
          }
        }

        // Dedicated News & Events page
        if (newsPageEl) {
          const filtersEl = document.getElementById("newsFilters");
          const articleEl = document.getElementById("newsArticle");
          const listEl = document.getElementById("newsList");
          if (!listEl) return;

          const activeSlug = new URLSearchParams(window.location.search).get("post") || "";

          function renderArticle(post) {
            if (!articleEl) return;
            articleEl.innerHTML = "";
            const back = document.createElement("a");
            back.className = "news-article__back";
            back.href = "news.html";
            back.textContent = "← Back to all News & Events";
            articleEl.appendChild(back);

            const meta = document.createElement("p");
            meta.className = "news-card__date";
            meta.textContent = [post.category, post.publishDate, post.author ? "By " + post.author : ""].filter(Boolean).join(" · ");
            articleEl.appendChild(meta);

            const h2 = document.createElement("h2");
            h2.className = "news-article__title";
            h2.textContent = post.title || "";
            articleEl.appendChild(h2);

            if (post.eventDate) {
              const ev = document.createElement("p");
              ev.className = "news-card__event";
              ev.textContent = "Event: " + post.eventDate + (post.eventTime ? " at " + post.eventTime : "") + (post.venue ? " — " + post.venue : "");
              articleEl.appendChild(ev);
            }

            const cover = safePublicUrl(post.coverImage, false);
            if (cover) {
              const img = document.createElement("img");
              img.className = "news-article__img";
              img.src = cover;
              img.alt = post.title || "News cover";
              articleEl.appendChild(img);
            }

            const contentDiv = document.createElement("div");
            contentDiv.className = "news-article__content";
            if (post.content) {
              contentDiv.appendChild(sanitizePublicHtml(post.content));
            } else if (post.excerpt) {
              const p = document.createElement("p");
              p.textContent = post.excerpt;
              contentDiv.appendChild(p);
            }
            articleEl.appendChild(contentDiv);

            articleEl.hidden = false;
            listEl.hidden = true;
            if (filtersEl) filtersEl.hidden = true;
          }

          if (activeSlug) {
            const matched = items.find(function (p) { return p.slug === activeSlug || p.id === activeSlug; });
            if (matched) {
              renderArticle(matched);
              return;
            }
          }

          let selectedCat = "All";
          const cats = ["All"].concat(
            items.map(function (p) { return p.category; }).filter(function (c, i, arr) { return c && arr.indexOf(c) === i; })
          );

          function renderList() {
            listEl.innerHTML = "";
            const shown = selectedCat === "All" ? items : items.filter(function (p) { return p.category === selectedCat; });
            if (shown.length === 0) {
              const emptyP = document.createElement("p");
              emptyP.className = "news-empty";
              emptyP.textContent = "No news or announcements published yet. Please check back soon.";
              listEl.appendChild(emptyP);
              return;
            }
            shown.forEach(function (post) {
              listEl.appendChild(buildNewsCard(post));
            });
          }

          if (filtersEl && cats.length > 2) {
            filtersEl.innerHTML = "";
            cats.forEach(function (cat) {
              const btn = document.createElement("button");
              btn.type = "button";
              btn.className = "news-filter" + (cat === selectedCat ? " is-active" : "");
              btn.setAttribute("role", "tab");
              btn.setAttribute("aria-selected", String(cat === selectedCat));
              btn.textContent = cat;
              btn.addEventListener("click", function () {
                selectedCat = cat;
                filtersEl.querySelectorAll(".news-filter").forEach(function (b) {
                  const on = b.textContent === selectedCat;
                  b.classList.toggle("is-active", on);
                  b.setAttribute("aria-selected", String(on));
                });
                renderList();
              });
              filtersEl.appendChild(btn);
            });
          }
          renderList();
        }
      })
      .catch(function () {
        if (newsPageEl) {
          const listEl = document.getElementById("newsList");
          if (listEl) listEl.innerHTML = '<p class="news-empty">Unable to load news right now. Please refresh shortly.</p>';
        }
      });
  }

  /* ============================================================
     LIFE AT CMS PUBLIC GALLERY RENDERER (life-at-cms.html #campus-moments)
     ============================================================ */
  const lifeSection = document.getElementById("campus-moments");
  if (lifeSection) {
    const lifeFilters = document.getElementById("lifeFilters");
    const lifeGrid = document.getElementById("lifeGalleryGrid");

    function openLifeLightbox(item) {
      const existing = document.getElementById("cmsLifeLightbox");
      if (existing) existing.remove();
      const safeSrc = safePublicUrl(item.imageUrl, false);
      if (!safeSrc) return;

      const box = document.createElement("div");
      box.id = "cmsLifeLightbox";
      box.className = "life-lightbox";
      box.setAttribute("role", "dialog");
      box.setAttribute("aria-modal", "true");
      box.setAttribute("aria-label", item.title || "Campus moment");

      const inner = document.createElement("div");
      inner.className = "life-lightbox__inner";

      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "life-lightbox__close";
      closeBtn.setAttribute("aria-label", "Close preview");
      closeBtn.textContent = "×";

      const img = document.createElement("img");
      img.src = safeSrc;
      img.alt = item.title || "Campus moment";

      const textWrap = document.createElement("div");
      textWrap.className = "life-lightbox__text";
      const strong = document.createElement("strong");
      strong.textContent = item.title || "";
      textWrap.appendChild(strong);
      if (item.category || item.date) {
        const metaSpan = document.createElement("span");
        metaSpan.textContent = [item.category, item.date].filter(Boolean).join(" · ");
        textWrap.appendChild(metaSpan);
      }
      if (item.caption) {
        const capP = document.createElement("p");
        capP.textContent = item.caption;
        textWrap.appendChild(capP);
      }

      inner.appendChild(closeBtn);
      inner.appendChild(img);
      inner.appendChild(textWrap);
      box.appendChild(inner);
      document.body.appendChild(box);

      function closeBox() {
        document.removeEventListener("keydown", onEsc);
        box.remove();
      }
      function onEsc(ev) { if (ev.key === "Escape") closeBox(); }
      closeBtn.addEventListener("click", closeBox);
      box.addEventListener("click", function (ev) { if (ev.target === box) closeBox(); });
      document.addEventListener("keydown", onEsc);
    }

    fetch("/api/public/life")
      .then(function (r) { return r.ok ? r.json().catch(function () { return null; }) : null; })
      .then(function (res) {
        const items = (res && res.success && Array.isArray(res.data)) ? res.data : [];
        if (!lifeGrid || items.length === 0) return;

        let activeCat = "All";
        const cats = ["All"].concat(
          items.map(function (x) { return x.category; }).filter(function (c, i, arr) { return c && arr.indexOf(c) === i; })
        );

        function renderLife() {
          lifeGrid.innerHTML = "";
          const shown = activeCat === "All" ? items : items.filter(function (x) { return x.category === activeCat; });
          shown.forEach(function (item) {
            const safeSrc = safePublicUrl(item.imageUrl, false);
            if (!safeSrc) return;
            const fig = document.createElement("figure");
            fig.className = "life-tile";

            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "life-tile__btn";
            btn.setAttribute("aria-label", "View " + (item.title || "campus photo"));
            btn.addEventListener("click", function () { openLifeLightbox(item); });

            const img = document.createElement("img");
            img.src = safeSrc;
            img.alt = item.title || "Life at Christ Mission School";
            img.loading = "lazy";
            btn.appendChild(img);

            const cap = document.createElement("figcaption");
            if (item.category) {
              const catSpan = document.createElement("span");
              catSpan.className = "life-tile__cat";
              catSpan.textContent = item.category;
              cap.appendChild(catSpan);
            }
            const titleEl = document.createElement("strong");
            titleEl.textContent = item.title || "";
            cap.appendChild(titleEl);
            if (item.caption) {
              const desc = document.createElement("span");
              desc.textContent = item.caption;
              cap.appendChild(desc);
            }

            fig.appendChild(btn);
            fig.appendChild(cap);
            lifeGrid.appendChild(fig);
          });
        }

        if (lifeFilters && cats.length > 2) {
          lifeFilters.innerHTML = "";
          cats.forEach(function (cat) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "news-filter" + (cat === activeCat ? " is-active" : "");
            btn.setAttribute("role", "tab");
            btn.setAttribute("aria-selected", String(cat === activeCat));
            btn.textContent = cat;
            btn.addEventListener("click", function () {
              activeCat = cat;
              lifeFilters.querySelectorAll(".news-filter").forEach(function (b) {
                const on = b.textContent === activeCat;
                b.classList.toggle("is-active", on);
                b.setAttribute("aria-selected", String(on));
              });
              renderLife();
            });
            lifeFilters.appendChild(btn);
          });
        }
        renderLife();
        lifeSection.hidden = false;
      })
      .catch(function () {});
  }
})();

/* Website enquiry form — drawn into any element added with the Styling Studio's "Enquiry form" block
   (data-cms-form="enquiry"). Messages are sent to /api/public/enquiries and appear in Admin → Website Messages. */
(function () {
  "use strict";
  var holders = document.querySelectorAll('[data-cms-form="enquiry"]');
  if (!holders.length) return;
  var uid = 0;
  Array.prototype.forEach.call(holders, function (holder) {
    if (holder.querySelector("form")) return;
    uid += 1;
    var p = "cmsEnq" + uid + "_";
    var form = document.createElement("form");
    form.className = "cms-enquiry-form";
    form.noValidate = true;
    form.innerHTML =
      '<div class="cms-enquiry-form__row">' +
      '<label for="' + p + 'name">Your name</label><input id="' + p + 'name" name="name" autocomplete="name" required maxlength="80" /></div>' +
      '<div class="cms-enquiry-form__row">' +
      '<label for="' + p + 'phone">Phone number</label><input id="' + p + 'phone" name="phone" type="tel" autocomplete="tel" required maxlength="24" /></div>' +
      '<div class="cms-enquiry-form__row">' +
      '<label for="' + p + 'email">Email <span>(optional)</span></label><input id="' + p + 'email" name="email" type="email" autocomplete="email" maxlength="120" /></div>' +
      '<div class="cms-enquiry-form__row">' +
      '<label for="' + p + 'message">Your message</label><textarea id="' + p + 'message" name="message" rows="4" required maxlength="2000"></textarea></div>' +
      '<div class="cms-enquiry-form__hp" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off" /></label></div>' +
      '<p class="cms-enquiry-form__status" role="status" aria-live="polite"></p>' +
      '<button type="submit" class="btn btn--navy">SEND MESSAGE</button>';
    holder.appendChild(form);
    var status = form.querySelector(".cms-enquiry-form__status");
    var button = form.querySelector("button");
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var val = function (n) { var el = form.querySelector('[name="' + n + '"]'); return el ? el.value : ""; };
      var data = { name: val("name"), phone: val("phone"), email: val("email"), message: val("message"), website: val("website"), page: location.pathname };
      status.className = "cms-enquiry-form__status";
      status.textContent = "Sending…";
      button.disabled = true;
      fetch("/api/public/enquiries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) })
        .then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (body) { return { ok: r.ok, body: body }; });
        })
        .then(function (res) {
          if (res.ok) {
            form.reset();
            status.className = "cms-enquiry-form__status is-ok";
            status.textContent = (res.body && res.body.message) || "Thank you. We will get back to you soon.";
          } else {
            status.className = "cms-enquiry-form__status is-error";
            status.textContent = (res.body && res.body.message) || "Your message could not be sent. Please try again.";
          }
        })
        .catch(function () {
          status.className = "cms-enquiry-form__status is-error";
          status.textContent = "Your message could not be sent. Please check your connection and try again.";
        })
        .then(function () { button.disabled = false; });
    });
  });
})();
