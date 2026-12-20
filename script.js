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

    navToggle.addEventListener("click", function () {
      const open = nav.classList.toggle("is-open");
      navToggle.classList.toggle("is-open", open);
      navToggle.setAttribute("aria-expanded", String(open));
      navToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    });

    nav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () {
        if (nav.classList.contains("is-open")) {
          nav.classList.remove("is-open");
          navToggle.classList.remove("is-open");
          navToggle.setAttribute("aria-expanded", "false");
        }
      });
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

  /* ---------- Active nav link based on visible section ---------- */
  const sections = document.querySelectorAll("section[id]");
  const navLinks = document.querySelectorAll(".nav__link");

  function currentPageBasename() {
    var p = (window.location.pathname || "").replace(/\\/g, "/");
    var parts = p.split("/").filter(Boolean);
    var last = parts.length ? parts[parts.length - 1] : "";
    if (!last) return "index.html";
    return last;
  }

  /**
   * Homepage sections use ids (home, admissions, …) but primary nav uses
   * page filenames. Map each section to the nav href(s) that should highlight.
   * Pure hash links still match with href === "#" + sectionId.
   */
  function navHrefMatchesSection(href, sectionId) {
    if (!href || !sectionId) return false;
    if (href === "#" + sectionId) return true;
    var page = currentPageBasename();
    if (page !== "index.html") return false;
    var map = {
      home: ["index.html", "#home"],
      admissions: ["admissions.html"],
      "mission-recruit": ["careers.html", "careers.html?apply=1", "careers-payment.html", "careers-apply.html"],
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

  if (sections.length && navLinks.length && "IntersectionObserver" in window) {
    const sectionObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            const id = entry.target.getAttribute("id");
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
          "</svg> " + trimmed;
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

      // All good — collect data & route to payment gateway
      fetch('/api/payment/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: 150,
          purpose: 'Admission Fee',
          customerName: submission.student.fullName,
          customerEmail: fd.get('f_email') || fd.get('m_email') || '',
          customerPhone: submission.student.mobile
        })
      })
      .then(r => r.json())
      .then(res => {
        if (res.success && res.gatewayUrl) {
          // In a real SIB integration, we create a hidden form and submit it to the bank's gatewayUrl
          const form = document.createElement('form');
          form.method = 'POST';
          form.action = res.gatewayUrl;
          Object.keys(res.payload).forEach(key => {
            const input = document.createElement('input');
            input.type = 'hidden';
            input.name = key;
            input.value = res.payload[key];
            form.appendChild(input);
          });
          document.body.appendChild(form);
          form.submit();
        } else {
          throw new Error(res.message || 'Payment initiation failed');
        }
      })
      .catch(err => {
        alert("Error connecting to payment gateway: " + err.message);
        submitBtn.innerHTML = originalHtml;
        submitBtn.disabled = false;
      });
    });
  }

  /* ============================================================
     SHARED STORAGE HELPERS
     ============================================================ */
  const STORAGE_KEY = "cms_submissions_v1";
  const AUTH_KEY = "cms_admin_auth";
  const ADMIN_USER = "admin";
  const ADMIN_PASS = "cms@2026";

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

  /* ============================================================
     PAYMENT PAGE (Dynamic Fee, Super Admin Gateways, Draft -> Paid)
     ============================================================ */
  const payMethods = document.getElementById("payMethods");
  if (payMethods) {
    const empty = document.getElementById("payEmpty");
    const grid = document.querySelector(".pay-grid");
    const urlParams = new URLSearchParams(window.location.search);
    const queryAppId = (urlParams.get("appId") || "").trim();
    const rawPending = sessionStorage.getItem("cms_pending_submission");
    let pending = null;
    try {
      pending = rawPending ? JSON.parse(rawPending) : null;
    } catch (e) {}

    const payMethodsRoot =
      payMethods.closest(".pay-card--methods") ||
      payMethods.closest(".pay-card") ||
      payMethods.parentElement;
    let activeMethod = "UPI";

    function selectMethodTab(methodName) {
      activeMethod = methodName;
      payMethods.querySelectorAll(".pay-method").forEach(function (b) {
        const on = b.getAttribute("data-method") === methodName;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-selected", String(on));
      });
      payMethodsRoot.querySelectorAll(".pay-panel").forEach(function (p) {
        p.classList.toggle("is-active", p.getAttribute("data-panel") === activeMethod);
      });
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

      // Dynamically show/hide payment methods per Super Admin's gateway configuration
      const allowedGroups = (gatewayConfig && gatewayConfig.paymentMethods) || {
        upi: true,
        qr: true,
        razorpay: true,
        manualOffline: true,
      };
      let firstVisibleMethod = null;
      payMethods.querySelectorAll(".pay-method").forEach(function (btn) {
        const grp = btn.getAttribute("data-gateway-group");
        const visible = !grp || allowedGroups[grp] !== false;
        btn.style.display = visible ? "" : "none";
        if (visible && !firstVisibleMethod) {
          firstVisibleMethod = btn.getAttribute("data-method");
        }
      });
      if (firstVisibleMethod) {
        selectMethodTab(firstVisibleMethod);
      }

      const payNow = document.getElementById("payNowBtn");
      if (payNow) {
        payNow.innerHTML =
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
            '<rect x="3" y="6" width="18" height="13" rx="2" stroke="currentColor" stroke-width="1.8"/>' +
            '<path d="M3 10h18" stroke="currentColor" stroke-width="1.8"/>' +
          "</svg> PAY ₹" + feeAmount + " NOW";
      }

      // Card number formatting
      const cardNum = document.getElementById("card_number");
      if (cardNum) {
        cardNum.addEventListener("input", function () {
          const digits = cardNum.value.replace(/\D/g, "").slice(0, 16);
          cardNum.value = digits.replace(/(.{4})/g, "$1 ").trim();
        });
      }
      const cardExp = document.getElementById("card_exp");
      if (cardExp) {
        cardExp.addEventListener("input", function () {
          let v = cardExp.value.replace(/\D/g, "").slice(0, 4);
          if (v.length >= 3) v = v.slice(0, 2) + "/" + v.slice(2);
          cardExp.value = v;
        });
      }

      function validateMethod() {
        if (activeMethod === "UPI") {
          const v = (document.getElementById("upi_id").value || "").trim();
          if (!/^[\w.\-]{2,}@[A-Za-z]{2,}$/.test(v)) {
            alert("Please enter a valid UPI ID (e.g. name@okhdfcbank).");
            return false;
          }
        } else if (activeMethod === "UPI QR") {
          return true;
        } else if (activeMethod === "Manual Offline") {
          return true;
        } else if (activeMethod === "Card") {
          const num = (document.getElementById("card_number").value || "").replace(/\s+/g, "");
          const name = (document.getElementById("card_name").value || "").trim();
          const exp = (document.getElementById("card_exp").value || "").trim();
          const cvv = (document.getElementById("card_cvv").value || "").trim();
          if (name.length < 2) { alert("Please enter the cardholder name."); return false; }
          if (!/^\d{15,16}$/.test(num)) { alert("Card number must be 15 or 16 digits."); return false; }
          if (!/^\d{2}\/\d{2}$/.test(exp)) { alert("Expiry must be in MM/YY format."); return false; }
          if (!/^\d{3,4}$/.test(cvv)) { alert("CVV must be 3 or 4 digits."); return false; }
        } else if (activeMethod === "Net Banking") {
          if (!document.getElementById("bank_select").value) {
            alert("Please select your bank."); return false;
          }
        } else if (activeMethod === "Wallet") {
          if (!document.getElementById("wallet_select").value) {
            alert("Please select a wallet."); return false;
          }
          if (!/^\d{10}$/.test(document.getElementById("wallet_mobile").value || "")) {
            alert("Enter a valid 10-digit mobile number."); return false;
          }
        }
        return true;
      }

      const processing = document.getElementById("payProcessing");
      const success = document.getElementById("paySuccess");

      payNow.addEventListener("click", function () {
        if (!validateMethod()) return;
        processing.hidden = false;

        setTimeout(function () {
          const customUtr =
            activeMethod === "UPI QR"
              ? ((document.getElementById("qr_utr") && document.getElementById("qr_utr").value) || "").trim()
              : activeMethod === "Manual Offline"
                ? ((document.getElementById("offline_receipt") && document.getElementById("offline_receipt").value) || "").trim()
                : "";
          const ref = customUtr || ("TXN" + Date.now().toString().slice(-10) + Math.floor(Math.random() * 90 + 10));
          const paidAt = new Date().toISOString();

          record.payment = record.payment || { amount: feeAmount, currency: "INR" };
          record.payment.amount = feeAmount;
          record.payment.status = "Paid";
          record.payment.method = activeMethod;
          record.payment.reference = ref;
          record.payment.paidAt = paidAt;
          record.submissionState = "Submitted (Paid)";

          const finalizeRequest = fetch(
            "/api/public/admissions/" + encodeURIComponent(record.id) + "/complete-payment",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ method: activeMethod, reference: ref, amount: feeAmount }),
            }
          ).then(function (r) {
            if (r.ok) return r.json();
            // Fallback if draft wasn't saved yet
            return fetch("/api/public/admissions", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(record),
            }).then(function (r2) { return r2.json(); });
          });

          finalizeRequest
            .catch(function () {})
            .finally(function () {
              const list = loadAll();
              list.unshift(record);
              saveAll(list);
              sessionStorage.removeItem("cms_pending_submission");
              try {
                sessionStorage.setItem(
                  "cms_latest_receipt",
                  JSON.stringify({
                    id: record.id,
                    phone: parentPhone,
                    studentName: record.student && record.student.fullName,
                    submittedMode: "paid",
                    transactionId: ref,
                  })
                );
              } catch (e) {}

              processing.hidden = true;
              set("recRef", ref);
              set("recAmountPaid", "₹" + feeAmount.toFixed(2));
              set("recMethod", activeMethod);
              set("recAppId", record.id);
              set("recTime", fmtDate(paidAt));

              const trackLink = document.getElementById("paySuccessPrimary");
              if (trackLink) {
                const phoneDigits = String(parentPhone || "").replace(/\D/g, "").slice(-10);
                trackLink.href =
                  "/admission-status?id=" +
                  encodeURIComponent(record.id) +
                  (phoneDigits ? "&phone=" + encodeURIComponent(phoneDigits) : "") +
                  "&submitted=paid";
              }
              success.hidden = false;
            });
        }, 1200);
      });

      // Handle return from SIB Gateway
      const status = urlParams.get("status");
      if (status === "success") {
        if (success) success.hidden = false;
      } else if (status === "failed") {
        alert("Payment was unsuccessful. Please try again or contact support.");
      }

      // Print receipt
      const printBtn = document.getElementById("printReceipt");
      if (printBtn) printBtn.addEventListener("click", function () { window.print(); });
    }

    if (pending) {
      initCheckoutUI(pending, pending.gatewayConfig || null);
    } else if (queryAppId) {
      fetch("/api/public/admissions/pending/" + encodeURIComponent(queryAppId))
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (res) {
          if (res && res.success && res.data) {
            initCheckoutUI(res.data, res.gatewayConfig || null);
          } else {
            initCheckoutUI(null, null);
          }
        })
        .catch(function () { initCheckoutUI(null, null); });
    } else {
      initCheckoutUI(null, null);
    }
  }

  /* ============================================================
     CAREERS APPLICATION FEE PAYMENT PAGE (careers-payment.html)
     ============================================================ */
  const careersPayMethods = document.getElementById("careersPayMethods");
  if (careersPayMethods) {
    const CAREERS_PAYMENTS_KEY = "cms_careers_payments_v1";
    const CAREERS_FEE_ACK = "cms_careers_fee_ack_v1";
    const cfg = Object.assign(
      { razorpayKeyId: "", careersOrderUrl: "", careersPaymentLink: "" },
      typeof window !== "undefined" && window.CMS_PAYMENT_CONFIG ? window.CMS_PAYMENT_CONFIG : {}
    );

    function loadCareersPayments() {
      try {
        return JSON.parse(localStorage.getItem(CAREERS_PAYMENTS_KEY)) || [];
      } catch (e) {
        return [];
      }
    }
    function saveCareersPayments(list) {
      try {
        localStorage.setItem(CAREERS_PAYMENTS_KEY, JSON.stringify(list));
      } catch (e) {}
    }

    function careersPayFmtDate(iso) {
      if (!iso) return "—";
      var d = new Date(iso);
      if (isNaN(d.getTime())) return iso;
      return d.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    }

    function validateCareersApplicant() {
      var name = (document.getElementById("careers_pay_name").value || "").trim();
      var email = (document.getElementById("careers_pay_email").value || "").trim();
      var phone = (document.getElementById("careers_pay_phone").value || "").trim();
      if (name.length < 2) {
        alert("Please enter your full name.");
        document.getElementById("careers_pay_name").focus();
        return null;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        alert("Please enter a valid email address.");
        document.getElementById("careers_pay_email").focus();
        return null;
      }
      if (!/^\d{10}$/.test(phone)) {
        alert("Please enter a valid 10-digit mobile number.");
        document.getElementById("careers_pay_phone").focus();
        return null;
      }
      return { name: name, email: email, phone: phone };
    }

    var activeCareersMethod = "UPI";
    var careersPayRoot =
      careersPayMethods.closest(".pay-card--methods") ||
      careersPayMethods.closest(".pay-card") ||
      careersPayMethods.parentElement;
    careersPayMethods.addEventListener("click", function (e) {
      var btn = e.target.closest(".pay-method");
      if (!btn) return;
      activeCareersMethod = btn.getAttribute("data-method");
      careersPayMethods.querySelectorAll(".pay-method").forEach(function (b) {
        var on = b === btn;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-selected", String(on));
      });
      careersPayRoot.querySelectorAll(".pay-panel").forEach(function (p) {
        p.classList.toggle("is-active", p.getAttribute("data-panel") === activeCareersMethod);
      });
    });

    var cCardNum = document.getElementById("careers_card_number");
    if (cCardNum) {
      cCardNum.addEventListener("input", function () {
        var digits = cCardNum.value.replace(/\D/g, "").slice(0, 16);
        cCardNum.value = digits.replace(/(.{4})/g, "$1 ").trim();
      });
    }
    var cCardExp = document.getElementById("careers_card_exp");
    if (cCardExp) {
      cCardExp.addEventListener("input", function () {
        var v = cCardExp.value.replace(/\D/g, "").slice(0, 4);
        if (v.length >= 3) v = v.slice(0, 2) + "/" + v.slice(2);
        cCardExp.value = v;
      });
    }

    function validateCareersPayMethod() {
      if (activeCareersMethod === "UPI") {
        var v = (document.getElementById("careers_upi_id").value || "").trim();
        if (!/^[\w.\-]{2,}@[A-Za-z]{2,}$/.test(v)) {
          alert("Please enter a valid UPI ID (e.g. name@okhdfcbank).");
          return false;
        }
      } else if (activeCareersMethod === "Card") {
        var num = (document.getElementById("careers_card_number").value || "").replace(/\s+/g, "");
        var name = (document.getElementById("careers_card_name").value || "").trim();
        var exp = (document.getElementById("careers_card_exp").value || "").trim();
        var cvv = (document.getElementById("careers_card_cvv").value || "").trim();
        if (name.length < 2) {
          alert("Please enter the cardholder name.");
          return false;
        }
        if (!/^\d{15,16}$/.test(num)) {
          alert("Card number must be 15 or 16 digits.");
          return false;
        }
        if (!/^\d{2}\/\d{2}$/.test(exp)) {
          alert("Expiry must be in MM/YY format.");
          return false;
        }
        if (!/^\d{3,4}$/.test(cvv)) {
          alert("CVV must be 3 or 4 digits.");
          return false;
        }
      } else if (activeCareersMethod === "Net Banking") {
        if (!document.getElementById("careers_bank_select").value) {
          alert("Please select your bank.");
          return false;
        }
      } else if (activeCareersMethod === "Wallet") {
        if (!document.getElementById("careers_wallet_select").value) {
          alert("Please select a wallet.");
          return false;
        }
        if (!/^\d{10}$/.test(document.getElementById("careers_wallet_mobile").value || "")) {
          alert("Enter a valid 10-digit mobile number.");
          return false;
        }
      }
      return true;
    }

    var careersProcessing = document.getElementById("careersPayProcessing");
    var careersSuccess = document.getElementById("careersPaySuccess");
    var careersPayBtn = document.getElementById("careersPayNowBtn");
    var gatewayNote = document.getElementById("careersGatewayNote");

    if (cfg.careersPaymentLink && String(cfg.careersPaymentLink).indexOf("http") === 0) {
      if (gatewayNote) {
        gatewayNote.hidden = false;
        gatewayNote.innerHTML =
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" style="vertical-align:-2px;margin-right:4px"><path d="M12 2l7 4v6c0 5-3.5 9-7 10-3.5-1-7-5-7-10V6l7-4z" stroke="currentColor" stroke-width="1.6"/></svg>' +
          "Your school has enabled a hosted payment link. The Pay button will open Razorpay (or your provider) in this tab.";
      }
    }

    function finishCareersPayment(activeMethod, reference, applicant) {
      var paidAt = new Date().toISOString();
      var record = {
        id: "CMS-CPAY-" + Date.now().toString(36).toUpperCase(),
        purpose: "Careers application fee",
        amount: 100,
        currency: "INR",
        method: activeMethod,
        reference: reference,
        paidAt: paidAt,
        applicant: applicant,
      };
      var list = loadCareersPayments();
      list.unshift(record);
      saveCareersPayments(list);
      try {
        sessionStorage.setItem(CAREERS_FEE_ACK, "1");
      } catch (e) {}
      try {
        sessionStorage.setItem(
          "cms_careers_last_fee_txn",
          JSON.stringify({
            paymentRecordId: record.id,
            reference: reference,
            method: activeMethod,
            paidAt: paidAt,
            amount: record.amount,
            currency: record.currency || "INR",
            applicant: applicant,
          })
        );
      } catch (e2) {}

      if (careersProcessing) careersProcessing.hidden = true;
      var recRef = document.getElementById("careersRecRef");
      var recMethod = document.getElementById("careersRecMethod");
      var recTime = document.getElementById("careersRecTime");
      if (recRef) recRef.textContent = reference;
      if (recMethod) recMethod.textContent = activeMethod;
      if (recTime) recTime.textContent = careersPayFmtDate(paidAt);
      if (careersSuccess) careersSuccess.hidden = false;
    }

    function loadRazorpayScript() {
      return new Promise(function (resolve, reject) {
        if (window.Razorpay) {
          resolve();
          return;
        }
        var s = document.createElement("script");
        s.src = "https://checkout.razorpay.com/v1/checkout.js";
        s.async = true;
        s.onload = function () {
          resolve();
        };
        s.onerror = function () {
          reject(new Error("Razorpay script failed to load"));
        };
        document.head.appendChild(s);
      });
    }

    function runSimulatedCareersPayment(applicant) {
      if (careersProcessing) careersProcessing.hidden = false;
      window.setTimeout(function () {
        var ref = "TXN-C-" + Date.now().toString().slice(-10) + Math.floor(Math.random() * 90 + 10);
        finishCareersPayment(activeCareersMethod, ref, applicant);
      }, 1400);
    }

    if (careersPayBtn) {
      careersPayBtn.addEventListener("click", function () {
        var applicant = validateCareersApplicant();
        if (!applicant) return;

        if (cfg.careersPaymentLink && String(cfg.careersPaymentLink).indexOf("http") === 0) {
          try {
            sessionStorage.setItem(
              "cms_careers_pay_pending",
              JSON.stringify({ applicant: applicant, at: new Date().toISOString() })
            );
          } catch (e) {}
          window.location.href = cfg.careersPaymentLink;
          return;
        }

        if (!validateCareersPayMethod()) return;

        // Call our Node.js backend to initiate SIB payment
        if (careersProcessing) careersProcessing.hidden = false;
        fetch('/api/payment/initiate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                amount: 100, // Careers fee
                purpose: 'Careers Application Fee',
                customerName: applicant.name,
                customerEmail: applicant.email,
                customerPhone: applicant.phone
            })
        })
        .then(r => r.json())
        .then(res => {
            if (res.success && res.gatewayUrl) {
                const form = document.createElement('form');
                form.method = 'POST';
                form.action = res.gatewayUrl;
                Object.keys(res.payload).forEach(key => {
                    const input = document.createElement('input');
                    input.type = 'hidden';
                    input.name = key;
                    input.value = res.payload[key];
                    form.appendChild(input);
                });
                document.body.appendChild(form);
                form.submit();
            } else {
                throw new Error(res.message || 'Payment initiation failed');
            }
        })
        .catch(err => {
            alert("Error connecting to payment gateway: " + err.message);
            if (careersProcessing) careersProcessing.hidden = true;
        });
      });
    }

    var crPrint = document.getElementById("careersPrintReceipt");
    if (crPrint) {
      crPrint.addEventListener("click", function () {
        window.print();
      });
    }
  }

  /* ============================================================
     DONATION PAGE
     ============================================================ */
  const donationForm = document.getElementById("donationForm");
  if (donationForm) {
    const DONATIONS_KEY = "cms_donations_v1";
    const amountsWrap = document.getElementById("donateAmounts");
    const customInput = document.getElementById("customAmount");
    const sumAmount = document.getElementById("sumAmount");
    const sumTotal = document.getElementById("sumTotal");
    const btnText = document.getElementById("donateBtnText");
    const amountErr = document.getElementById("amountError");
    let amount = 2500;

    function loadDonations() {
      try { return JSON.parse(localStorage.getItem(DONATIONS_KEY)) || []; }
      catch (e) { return []; }
    }
    function saveDonations(list) {
      try { localStorage.setItem(DONATIONS_KEY, JSON.stringify(list)); } catch (e) {}
    }

    function fmt(n) { return "₹" + Number(n || 0).toLocaleString("en-IN"); }
    function updateAmountUI() {
      sumAmount.textContent = fmt(amount);
      sumTotal.textContent = fmt(amount);
      btnText.textContent = "DONATE " + fmt(amount) + " NOW";
    }
    updateAmountUI();

    amountsWrap.addEventListener("click", function (e) {
      const btn = e.target.closest(".donate-amount");
      if (!btn) return;
      amount = Number(btn.getAttribute("data-amount")) || 0;
      amountsWrap.querySelectorAll(".donate-amount").forEach(function (b) {
        b.classList.toggle("is-active", b === btn);
      });
      customInput.value = "";
      amountErr.hidden = true;
      updateAmountUI();
    });

    customInput.addEventListener("input", function () {
      const v = parseInt(customInput.value, 10);
      if (!isNaN(v) && v > 0) {
        amount = v;
        amountsWrap.querySelectorAll(".donate-amount").forEach(function (b) { b.classList.remove("is-active"); });
        amountErr.hidden = true;
        updateAmountUI();
      }
    });

    // Auto-uppercase PAN
    const panEl = document.getElementById("donor_pan");
    if (panEl) {
      panEl.addEventListener("input", function () {
        panEl.value = panEl.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
      });
    }

    /* Payment method tabs */
    const donateMethods = document.getElementById("donatePayMethods");
    let activeDonateMethod = "UPI";
    donateMethods.addEventListener("click", function (e) {
      const btn = e.target.closest(".pay-method");
      if (!btn) return;
      activeDonateMethod = btn.getAttribute("data-method");
      donateMethods.querySelectorAll(".pay-method").forEach(function (b) {
        const on = b === btn;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-selected", String(on));
      });
      donationForm.querySelectorAll(".pay-panel").forEach(function (p) {
        p.classList.toggle("is-active", p.getAttribute("data-panel") === activeDonateMethod);
      });
    });

    /* Card formatting */
    const dnCardNum = document.getElementById("don_card_number");
    if (dnCardNum) {
      dnCardNum.addEventListener("input", function () {
        const digits = dnCardNum.value.replace(/\D/g, "").slice(0, 16);
        dnCardNum.value = digits.replace(/(.{4})/g, "$1 ").trim();
      });
    }
    const dnCardExp = document.getElementById("don_card_exp");
    if (dnCardExp) {
      dnCardExp.addEventListener("input", function () {
        let v = dnCardExp.value.replace(/\D/g, "").slice(0, 4);
        if (v.length >= 3) v = v.slice(0, 2) + "/" + v.slice(2);
        dnCardExp.value = v;
      });
    }

    /* Amount → words (Indian numbering, integer rupees) */
    function numberToWordsIN(n) {
      n = Math.floor(Number(n) || 0);
      if (n === 0) return "Zero Rupees Only";
      const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
        "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
      const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
      function twoDigits(x) {
        if (x < 20) return ones[x];
        const t = Math.floor(x / 10), o = x % 10;
        return tens[t] + (o ? " " + ones[o] : "");
      }
      function threeDigits(x) {
        const h = Math.floor(x / 100), r = x % 100;
        let s = "";
        if (h) s += ones[h] + " Hundred";
        if (r) s += (h ? " " : "") + twoDigits(r);
        return s;
      }
      let result = "";
      const crore = Math.floor(n / 10000000); n %= 10000000;
      const lakh = Math.floor(n / 100000); n %= 100000;
      const thousand = Math.floor(n / 1000); n %= 1000;
      const rest = n;
      if (crore) result += twoDigits(crore) + " Crore ";
      if (lakh) result += twoDigits(lakh) + " Lakh ";
      if (thousand) result += twoDigits(thousand) + " Thousand ";
      if (rest) result += threeDigits(rest);
      return result.trim() + " Rupees Only";
    }

    /* Validation */
    function validateDonation() {
      // Amount
      if (!amount || amount < 50) {
        amountErr.hidden = false;
        amountsWrap.scrollIntoView({ behavior: "smooth", block: "center" });
        return false;
      }
      // Required donor fields
      const name = (document.getElementById("donor_name").value || "").trim();
      const mobile = (document.getElementById("donor_mobile").value || "").trim();
      const email = (document.getElementById("donor_email").value || "").trim();
      if (name.length < 2) { alert("Please enter your full name."); document.getElementById("donor_name").focus(); return false; }
      if (!/^\d{10}$/.test(mobile)) { alert("Please enter a valid 10-digit mobile number."); document.getElementById("donor_mobile").focus(); return false; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { alert("Please enter a valid email address."); document.getElementById("donor_email").focus(); return false; }
      // Optional PAN format if provided
      const pan = (document.getElementById("donor_pan").value || "").trim();
      if (pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) {
        alert("PAN looks invalid. Format: 5 letters + 4 digits + 1 letter (e.g. ABCDE1234F).");
        document.getElementById("donor_pan").focus(); return false;
      }
      // Payment method specifics
      if (activeDonateMethod === "UPI") {
        const v = (document.getElementById("don_upi_id").value || "").trim();
        if (!/^[\w.\-]{2,}@[A-Za-z]{2,}$/.test(v)) {
          alert("Please enter a valid UPI ID (e.g. name@okhdfcbank)."); return false;
        }
      } else if (activeDonateMethod === "Card") {
        const num = (document.getElementById("don_card_number").value || "").replace(/\s+/g, "");
        const cardName = (document.getElementById("don_card_name").value || "").trim();
        const exp = (document.getElementById("don_card_exp").value || "").trim();
        const cvv = (document.getElementById("don_card_cvv").value || "").trim();
        if (cardName.length < 2) { alert("Please enter the cardholder name."); return false; }
        if (!/^\d{15,16}$/.test(num)) { alert("Card number must be 15 or 16 digits."); return false; }
        if (!/^\d{2}\/\d{2}$/.test(exp)) { alert("Expiry must be in MM/YY format."); return false; }
        if (!/^\d{3,4}$/.test(cvv)) { alert("CVV must be 3 or 4 digits."); return false; }
      } else if (activeDonateMethod === "Net Banking") {
        if (!document.getElementById("don_bank_select").value) { alert("Please select your bank."); return false; }
      } else if (activeDonateMethod === "Wallet") {
        if (!document.getElementById("don_wallet_select").value) { alert("Please select a wallet."); return false; }
        if (!/^\d{10}$/.test(document.getElementById("don_wallet_mobile").value || "")) {
          alert("Enter a valid 10-digit mobile number."); return false;
        }
      }
      return true;
    }

    /* Submit */
    const processing = document.getElementById("donateProcessing");
    const receiptOverlay = document.getElementById("donateReceipt");

    donationForm.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!validateDonation()) return;
      processing.hidden = false;

      fetch('/api/payment/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: amount,
          purpose: document.getElementById("donor_purpose").value,
          customerName: document.getElementById("donor_name").value.trim(),
          customerEmail: document.getElementById("donor_email").value.trim(),
          customerPhone: document.getElementById("donor_mobile").value.trim()
        })
      })
      .then(r => r.json())
      .then(res => {
        if (res.success && res.gatewayUrl) {
          const form = document.createElement('form');
          form.method = 'POST';
          form.action = res.gatewayUrl;
          Object.keys(res.payload).forEach(key => {
            const input = document.createElement('input');
            input.type = 'hidden';
            input.name = key;
            input.value = res.payload[key];
            form.appendChild(input);
          });
          document.body.appendChild(form);
          form.submit();
        } else {
          throw new Error(res.message || 'Payment failed');
        }
      })
      .catch(err => {
        alert("Error: " + err.message);
        processing.hidden = true;
      });
    });

    document.getElementById("printReceiptBtn").addEventListener("click", function () { window.print(); });
    document.getElementById("closeReceipt").addEventListener("click", function () {
      receiptOverlay.hidden = true;
      donationForm.reset();
      amount = 2500;
      amountsWrap.querySelectorAll(".donate-amount").forEach(function (b) {
        b.classList.toggle("is-active", b.getAttribute("data-amount") === "2500");
      });
      updateAmountUI();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  /* ============================================================
     CAREERS / JOIN OUR MISSION PAGE
     ============================================================ */
  const careersForm = document.getElementById("careersForm");
  if (careersForm) {
    const CAREERS_FEE_ACK = "cms_careers_fee_ack_v1";
    const careersFeeModal = document.getElementById("careersFeeModal");
    const careersFeeBar = document.getElementById("careersFeeBar");
    const careersApplyMain = document.getElementById("applyForm");
    const careersApplyPanel = document.getElementById("careersApplyPanel");

    function careersFeeAcked() {
      try {
        return sessionStorage.getItem(CAREERS_FEE_ACK) === "1";
      } catch (e) {
        return false;
      }
    }
    function careersFeeAck() {
      try {
        sessionStorage.setItem(CAREERS_FEE_ACK, "1");
      } catch (e) {}
    }
    function openCareersFeeModal() {
      if (!careersFeeModal) return;
      careersFeeModal.hidden = false;
      if (careersFeeBar) careersFeeBar.hidden = true;
      var payBtn = document.getElementById("careersFeePayOnlineBtn");
      if (payBtn) payBtn.focus();
    }
    function closeCareersFeeModal() {
      if (careersFeeModal) careersFeeModal.hidden = true;
      if (careersFeeBar && !careersFeeAcked()) {
        careersFeeBar.hidden = false;
      }
    }
    function unlockCareersApplication() {
      careersFeeAck();
      try {
        document.documentElement.classList.add("cms-careers-session-paid");
      } catch (e3) {}
      closeCareersFeeModal();
      if (careersFeeBar) careersFeeBar.hidden = true;
      if (careersApplyMain) careersApplyMain.classList.remove("careers-page--apply-locked");
      try {
        if (window.history && window.history.replaceState) {
          var path = window.location.pathname || "";
          var base = path.split("/").pop() || "careers.html";
          if (base === "careers.html") {
            window.history.replaceState(null, "", "careers.html");
          }
        }
      } catch (e2) {}
    }
    function lockCareersApplication() {
      if (careersApplyMain) careersApplyMain.classList.add("careers-page--apply-locked");
    }
    function showCareersApplyPanel() {
      if (!careersApplyPanel) return;
      careersApplyPanel.hidden = false;
      if (careersApplyMain) careersApplyMain.classList.remove("careers-page--form-collapsed");
      try {
        if (window.history && window.history.replaceState) {
          var path = window.location.pathname || "";
          if ((path.split("/").pop() || "") === "careers.html") {
            window.history.replaceState(null, "", "careers.html#applyForm");
          }
        }
      } catch (e5) {}
      careersApplyPanel.scrollIntoView({ behavior: "smooth", block: "start" });
      var firstInput = careersApplyPanel.querySelector(
        "input:not([type='hidden']):not([type='checkbox']):not([type='radio']), select, textarea"
      );
      if (firstInput) {
        setTimeout(function () {
          firstInput.focus();
        }, 450);
      }
    }
    function careersShouldOpenFeeOnLoad() {
      try {
        var sp = new URLSearchParams(window.location.search || "");
        if (sp.get("apply") === "1") return true;
      } catch (e) {}
      return (window.location.hash || "") === "#applyForm";
    }

    if (careersFeeModal && careersApplyMain) {
      if (!careersFeeAcked()) {
        lockCareersApplication();
        if (careersShouldOpenFeeOnLoad()) {
          window.requestAnimationFrame(function () {
            openCareersFeeModal();
          });
        }
      } else {
        closeCareersFeeModal();
        if (careersFeeBar) careersFeeBar.hidden = true;
        if (careersApplyMain) {
          careersApplyMain.classList.remove("careers-page--apply-locked");
        }
        try {
          document.documentElement.classList.add("cms-careers-session-paid");
        } catch (e4) {}
      }

      document.querySelectorAll('a[href="#applyForm"]').forEach(function (link) {
        link.addEventListener("click", function (e) {
          e.preventDefault();
          if (careersFeeAcked()) {
            showCareersApplyPanel();
            return;
          }
          openCareersFeeModal();
        });
      });

      var officeBtn = document.getElementById("careersFeeOfficeBtn");
      if (officeBtn) {
        officeBtn.addEventListener("click", function () {
          unlockCareersApplication();
          if (careersApplyPanel) {
            showCareersApplyPanel();
          } else {
            var formEl = document.getElementById("careersForm");
            if (formEl) {
              formEl.scrollIntoView({ behavior: "smooth", block: "start" });
            }
          }
        });
      }
      var closeFeeBtn = document.getElementById("careersFeeCloseBtn");
      if (closeFeeBtn) {
        closeFeeBtn.addEventListener("click", function () {
          closeCareersFeeModal();
        });
      }
      var barBtn = document.getElementById("careersFeeBarBtn");
      if (barBtn) {
        barBtn.addEventListener("click", function () {
          openCareersFeeModal();
        });
      }

      var careersFeePayMethods = document.getElementById("careersFeePayMethods");
      var careersFeeProcessingEl = document.getElementById("careersFeeProcessing");
      if (careersFeePayMethods) {
        var feeMethodsRoot =
          careersFeePayMethods.closest(".pay-card--methods") ||
          careersFeePayMethods.closest(".pay-card") ||
          careersFeePayMethods.parentElement;
        var activeCareersFeeMethod = "UPI";
        careersFeePayMethods.addEventListener("click", function (e) {
          var mBtn = e.target.closest(".pay-method");
          if (!mBtn) return;
          activeCareersFeeMethod = mBtn.getAttribute("data-method") || "UPI";
          careersFeePayMethods.querySelectorAll(".pay-method").forEach(function (b) {
            var on = b === mBtn;
            b.classList.toggle("is-active", on);
            b.setAttribute("aria-selected", String(on));
          });
          feeMethodsRoot.querySelectorAll(".pay-panel").forEach(function (p) {
            p.classList.toggle("is-active", p.getAttribute("data-panel") === activeCareersFeeMethod);
          });
        });

        var cfCardNum = document.getElementById("careers_fee_card_number");
        if (cfCardNum) {
          cfCardNum.addEventListener("input", function () {
            var digits = cfCardNum.value.replace(/\D/g, "").slice(0, 16);
            cfCardNum.value = digits.replace(/(.{4})/g, "$1 ").trim();
          });
        }
        var cfCardExp = document.getElementById("careers_fee_card_exp");
        if (cfCardExp) {
          cfCardExp.addEventListener("input", function () {
            var v = cfCardExp.value.replace(/\D/g, "").slice(0, 4);
            if (v.length >= 3) v = v.slice(0, 2) + "/" + v.slice(2);
            cfCardExp.value = v;
          });
        }

        function validateCareersFeeMethod() {
          if (activeCareersFeeMethod === "UPI") {
            var upiV = (document.getElementById("careers_fee_upi_id").value || "").trim();
            if (!/^[\w.\-]{2,}@[A-Za-z]{2,}$/.test(upiV)) {
              alert("Please enter a valid UPI ID (e.g. name@okhdfcbank).");
              return false;
            }
          } else if (activeCareersFeeMethod === "Card") {
            var num = (document.getElementById("careers_fee_card_number").value || "").replace(/\s+/g, "");
            var cname = (document.getElementById("careers_fee_card_name").value || "").trim();
            var exp = (document.getElementById("careers_fee_card_exp").value || "").trim();
            var cvv = (document.getElementById("careers_fee_card_cvv").value || "").trim();
            if (cname.length < 2) {
              alert("Please enter the cardholder name.");
              return false;
            }
            if (!/^\d{15,16}$/.test(num)) {
              alert("Card number must be 15 or 16 digits.");
              return false;
            }
            if (!/^\d{2}\/\d{2}$/.test(exp)) {
              alert("Expiry must be in MM/YY format.");
              return false;
            }
            if (!/^\d{3,4}$/.test(cvv)) {
              alert("CVV must be 3 or 4 digits.");
              return false;
            }
          } else if (activeCareersFeeMethod === "Net Banking") {
            if (!document.getElementById("careers_fee_bank_select").value) {
              alert("Please select your bank.");
              return false;
            }
          } else if (activeCareersFeeMethod === "Wallet") {
            if (!document.getElementById("careers_fee_wallet_select").value) {
              alert("Please select a wallet.");
              return false;
            }
            if (!/^\d{10}$/.test(document.getElementById("careers_fee_wallet_mobile").value || "")) {
              alert("Enter a valid 10-digit mobile number.");
              return false;
            }
          }
          return true;
        }

        var careersFeePayBtn = document.getElementById("careersFeePayOnlineBtn");
        if (careersFeePayBtn) {
          careersFeePayBtn.addEventListener("click", function () {
            if (!validateCareersFeeMethod()) return;
            if (careersFeeProcessingEl) careersFeeProcessingEl.hidden = false;
            window.setTimeout(function () {
              if (careersFeeProcessingEl) careersFeeProcessingEl.hidden = true;
              unlockCareersApplication();
              showCareersApplyPanel();
            }, 1400);
          });
        }
      }

      var prePayModalBtn = document.getElementById("careersPrePayModalBtn");
      if (prePayModalBtn) {
        prePayModalBtn.addEventListener("click", function () {
          openCareersFeeModal();
        });
      }
    } else if (careersApplyMain && careersApplyPanel) {
      document.querySelectorAll('a[href="#applyForm"]').forEach(function (link) {
        link.addEventListener("click", function (e) {
          e.preventDefault();
          showCareersApplyPanel();
        });
      });
    }

    var careersOpenApplyBtn = document.getElementById("careersOpenApplyBtn");
    if (careersOpenApplyBtn) {
      careersOpenApplyBtn.addEventListener("click", function () {
        if (careersFeeModal && !careersFeeAcked()) {
          openCareersFeeModal();
          return;
        }
        showCareersApplyPanel();
      });
    }
    var careersCloseApplyBtn = document.getElementById("careersCloseApplyBtn");
    if (careersApplyPanel && careersCloseApplyBtn) {
      careersCloseApplyBtn.addEventListener("click", function () {
        careersApplyPanel.hidden = true;
        if (careersApplyMain) careersApplyMain.classList.add("careers-page--form-collapsed");
        try {
          if (window.history && window.history.replaceState) {
            var pathClose = window.location.pathname || "";
            if ((pathClose.split("/").pop() || "") === "careers.html") {
              window.history.replaceState(null, "", "careers.html");
            }
          }
        } catch (e6) {}
        var openingsEl = document.getElementById("openings");
        if (openingsEl) openingsEl.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
    if (careersApplyPanel) {
      var openHashApply = (window.location.hash || "") === "#applyForm";
      var applyQuery = false;
      try {
        applyQuery = new URLSearchParams(window.location.search || "").get("apply") === "1";
      } catch (e7) {}
      var needFeeFirstLoad = careersFeeModal && !careersFeeAcked();
      if ((openHashApply || applyQuery) && !needFeeFirstLoad) {
        window.requestAnimationFrame(function () {
          showCareersApplyPanel();
        });
      }
    }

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

    function loadCareers() {
      try { return JSON.parse(localStorage.getItem(CAREERS_KEY)) || []; }
      catch (e) { return []; }
    }
    function loadCareersPaymentsForLink() {
      try {
        return JSON.parse(localStorage.getItem(CAREERS_PAYMENTS_KEY)) || [];
      } catch (e2) {
        return [];
      }
    }
    function normCareersEmail(e) {
      return String(e || "")
        .trim()
        .toLowerCase();
    }
    function normCareersPhone(p) {
      var d = String(p || "").replace(/\D/g, "");
      return d.length >= 10 ? d.slice(-10) : d;
    }
    /** Link ₹100 fee payment to application (session hint, else latest matching localStorage payment). */
    function findCareersFeePaymentForSubmit(personal, submittedAt) {
      var email = normCareersEmail(personal.email);
      var phone = normCareersPhone(personal.mobile);
      if (!email || phone.length !== 10) return null;
      try {
        var raw = sessionStorage.getItem("cms_careers_last_fee_txn");
        if (raw) {
          var hint = JSON.parse(raw);
          if (
            hint &&
            hint.applicant &&
            normCareersEmail(hint.applicant.email) === email &&
            normCareersPhone(hint.applicant.phone) === phone
          ) {
            try {
              sessionStorage.removeItem("cms_careers_last_fee_txn");
            } catch (e0) {}
            return {
              paymentRecordId: hint.paymentRecordId || "",
              transactionReference: hint.reference || "",
              paymentMethod: hint.method || "",
              amount: hint.amount != null ? hint.amount : 100,
              currency: hint.currency || "INR",
              paidAt: hint.paidAt || "",
              payerName: (hint.applicant && hint.applicant.name) || "",
              payerEmail: (hint.applicant && hint.applicant.email) || "",
              payerPhone: (hint.applicant && hint.applicant.phone) || "",
              linkSource: "session",
            };
          }
        }
      } catch (e1) {}
      var submittedMs = new Date(submittedAt).getTime();
      var list = loadCareersPaymentsForLink();
      var candidates = list.filter(function (rec) {
        var ap = rec.applicant || {};
        if (normCareersEmail(ap.email) !== email) return false;
        if (normCareersPhone(ap.phone) !== phone) return false;
        var paidMs = new Date(rec.paidAt || 0).getTime();
        if (isNaN(paidMs)) return false;
        if (paidMs > submittedMs + 180000) return false;
        if (submittedMs - paidMs > 45 * 24 * 3600000) return false;
        return true;
      });
      candidates.sort(function (a, b) {
        return new Date(b.paidAt || 0).getTime() - new Date(a.paidAt || 0).getTime();
      });
      var rec = candidates[0];
      if (!rec) return null;
      var ap2 = rec.applicant || {};
      return {
        paymentRecordId: rec.id || "",
        transactionReference: rec.reference || "",
        paymentMethod: rec.method || "",
        amount: rec.amount != null ? rec.amount : 100,
        currency: rec.currency || "INR",
        paidAt: rec.paidAt || "",
        payerName: ap2.name || "",
        payerEmail: ap2.email || "",
        payerPhone: ap2.phone || "",
        linkSource: "storage",
      };
    }
    function saveCareers(list) {
      try { localStorage.setItem(CAREERS_KEY, JSON.stringify(list)); }
      catch (e) {
        // If storage is full (resume payload too large) save without dataUrl
        try {
          const trimmed = list.map(function (a) {
            if (a.resume && a.resume.dataUrl) {
              return Object.assign({}, a, { resume: Object.assign({}, a.resume, { dataUrl: null, dataUrlOmitted: true }) });
            }
            return a;
          });
          localStorage.setItem(CAREERS_KEY, JSON.stringify(trimmed));
        } catch (e2) {}
      }
    }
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

      const reader = new FileReader();
      reader.onload = function (ev) {
        resumeMeta = {
          name: file.name,
          size: file.size,
          type: file.type || "",
          dataUrl: String(ev.target && ev.target.result || ""),
        };
      };
      reader.onerror = function () {
        resumeMeta = { name: file.name, size: file.size, type: file.type || "", dataUrl: null };
      };
      reader.readAsDataURL(file);
    }
    function clearResume() {
      resumeMeta = null;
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

    // Drag & drop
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
        // Reflect into the input element so the form retains it
        try {
          const dt = new DataTransfer();
          dt.items.add(file);
          resumeInput.files = dt.files;
        } catch (_) {}
        setResume(file);
      }
    });

    function flashInvalid(el) {
      if (!el) return;
      el.classList.add("is-invalid");
      el.focus();
      el.addEventListener("input", function once() {
        el.classList.remove("is-invalid");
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
            alert("Please select " + el.name.replace("c_", "").replace(/_/g, " ") + ".");
            return false;
          }
          continue;
        }
        if (el.type === "checkbox") {
          if (!el.checked) {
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

      const mobile = document.getElementById("c_mobile").value.trim();
      if (!/^\d{10}$/.test(mobile)) {
        alert("Please enter a valid 10-digit mobile number.");
        flashInvalid(document.getElementById("c_mobile"));
        return false;
      }
      const email = document.getElementById("c_email").value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        alert("Please enter a valid email address.");
        flashInvalid(document.getElementById("c_email"));
        return false;
      }

      if (!resumeMeta) {
        resumeErr.textContent = "Please upload your resume (PDF/DOC/DOCX, max 5 MB).";
        resumeErr.hidden = false;
        resumeDrop.scrollIntoView({ behavior: "smooth", block: "center" });
        return false;
      }
      return true;
    }

    const successOverlay = document.getElementById("careersSuccess");
    const refEl = document.getElementById("careersRef");

    careersForm.addEventListener("submit", function (e) {
      e.preventDefault();
      if (careersFeeModal && !careersFeeAcked()) {
        openCareersFeeModal();
        return;
      }
      if (!validateCareers()) return;

      const now = new Date();
      const ref = "CMS-C-" + now.getFullYear()
        + "-" + String(now.getMonth() + 1).padStart(2, "0")
        + "-" + String(now.getTime()).slice(-5);

      const data = new FormData(careersForm);
      const application = {
        id: ref,
        createdAt: now.toISOString(),
        status: "New",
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

      application.feePayment = findCareersFeePaymentForSubmit(application.personal, application.createdAt);

      const list = loadCareers();
      list.unshift(application);
      saveCareers(list);

      refEl.textContent = ref;
      successOverlay.hidden = false;
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    document.getElementById("careersDoneBtn").addEventListener("click", function () {
      successOverlay.hidden = true;
      careersForm.reset();
      careersForm.classList.remove("was-validated");
      clearResume();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  /* ============================================================
     ADMIN LOGIN
     ============================================================ */
  const loginForm = document.getElementById("adminLoginForm");
  if (loginForm) {
    if (sessionStorage.getItem(AUTH_KEY) === "1") {
      window.location.replace("/admin");
    }
    const togglePass = document.getElementById("togglePass");
    const passInput = document.getElementById("admin_pass");
    if (togglePass && passInput) {
      togglePass.addEventListener("click", function () {
        const isPw = passInput.type === "password";
        passInput.type = isPw ? "text" : "password";
        togglePass.setAttribute("aria-label", isPw ? "Hide password" : "Show password");
      });
    }
    loginForm.addEventListener("submit", function (e) {
      e.preventDefault();
      const u = (document.getElementById("admin_user").value || "").trim();
      const p = (document.getElementById("admin_pass").value || "").trim();
      const err = document.getElementById("loginError");
      fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ username: u, password: p }),
      })
        .then(function (r) {
          return r.json().then(function (body) {
            return { ok: r.ok, body: body };
          });
        })
        .then(function (res) {
          if (res.ok && res.body && res.body.success) {
            err.hidden = true;
            sessionStorage.setItem(AUTH_KEY, "1");
            sessionStorage.setItem("cms_admin_user", u);
            if (res.body.token) {
              sessionStorage.setItem("cms_admin_bearer_token", res.body.token);
            }
            var role = res.body.user && res.body.user.role;
            if (role) sessionStorage.setItem("cms_admin_role", role);
            window.location.href = role === "admission_admin" ? "/admin/admissions" : "/admin";
          } else {
            err.hidden = false;
          }
        })
        .catch(function () {
          if (u === ADMIN_USER && p === ADMIN_PASS) {
            err.hidden = true;
            sessionStorage.setItem(AUTH_KEY, "1");
            sessionStorage.setItem("cms_admin_user", u);
            window.location.href = "/admin";
          } else {
            err.hidden = false;
          }
        });
    });
  }

  /* ============================================================
     ADMIN DASHBOARD
     ============================================================ */
  const admTableBody = document.getElementById("admTableBody");
  if (admTableBody) {
    if (sessionStorage.getItem(AUTH_KEY) !== "1") {
      window.location.replace("admin-login.html");
      return;
    }

    const adminWho = document.getElementById("adminWho");
    if (adminWho) adminWho.textContent = sessionStorage.getItem("cms_admin_user") || "Administrator";

    document.getElementById("logoutBtn").addEventListener("click", function () {
      sessionStorage.removeItem(AUTH_KEY);
      sessionStorage.removeItem("cms_admin_user");
      window.location.href = "admin-login.html";
    });

    const searchEl = document.getElementById("adminSearch");
    const statusEl = document.getElementById("filterStatus");
    const payEl = document.getElementById("filterPayment");
    const classEl = document.getElementById("filterClass");
    const emptyEl = document.getElementById("adminEmpty");

    const statTotal = document.getElementById("statTotal");
    const statPending = document.getElementById("statPending");
    const statApproved = document.getElementById("statApproved");
    const statRevenue = document.getElementById("statRevenue");

    function rowHtml(s) {
      const student = s.student || {};
      const father = s.father || {};
      const pay = s.payment || {};
      const payClass = pay.status === "Paid" ? "pill--paid" : pay.status === "Failed" ? "pill--failed" : "pill--pending";
      const statusClass = s.status === "Approved" ? "pill--approved" : s.status === "Rejected" ? "pill--rejected" : "pill--pending";
      return (
        '<tr data-id="' + esc(s.id) + '">' +
        '<td class="cell-id">' + esc(s.id) + '</td>' +
        '<td>' +
          '<div class="cell-student">' + esc(student.fullName || "—") + '</div>' +
          '<div class="cell-sub">DOB ' + esc(student.dob || "—") + '</div>' +
        '</td>' +
        '<td>' + esc(student.classApplying || "—") + '</td>' +
        '<td>' + esc(father.name || (s.declaration && s.declaration.name) || "—") + '</td>' +
        '<td>' +
          '<div>' + esc(father.mobile || student.mobile || "—") + '</div>' +
          '<div class="cell-sub">' + esc(father.email || "") + '</div>' +
        '</td>' +
        '<td>' + esc(fmtDate(s.submittedAt)) + '</td>' +
        '<td>' +
          '<span class="pill ' + payClass + '">' + esc(pay.status || "Pending") + '</span>' +
          '<div class="cell-sub">' + fmtINR(pay.amount) + ' · ' + esc(pay.method || "") + '</div>' +
          (pay.reference ? '<div class="cell-sub" title="Receipt / transaction no.">' + esc(pay.reference) + '</div>' : "") +
        '</td>' +
        '<td><span class="pill ' + statusClass + '">' + esc(s.status || "Pending") + '</span></td>' +
        '<td class="cell-actions">' +
          '<button class="btn-icon" title="View" data-action="view"><svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.6"/></svg></button>' +
          '<button class="btn-icon btn-icon--danger" title="Delete" data-action="delete"><svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m1 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6h12z" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
        '</td>' +
        '</tr>'
      );
    }

    function populateClassFilter(all) {
      const classes = Array.from(new Set(all.map(function (s) { return s.student && s.student.classApplying; }).filter(Boolean))).sort();
      const cur = classEl.value;
      classEl.innerHTML = '<option value="">All Classes</option>' +
        classes.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join("");
      if (classes.indexOf(cur) > -1) classEl.value = cur;
    }

    function applyFilters(all) {
      const q = (searchEl.value || "").trim().toLowerCase();
      const status = statusEl.value;
      const ps = payEl.value;
      const cls = classEl.value;
      return all.filter(function (s) {
        if (status && (s.status || "Pending") !== status) return false;
        if (ps && (s.payment && s.payment.status || "Pending") !== ps) return false;
        if (cls && (s.student && s.student.classApplying) !== cls) return false;
        if (q) {
          const hay = [
            s.id, s.student && s.student.fullName, s.father && s.father.name,
            s.father && s.father.mobile, s.student && s.student.mobile,
            s.father && s.father.email, s.student && s.student.classApplying,
            s.payment && s.payment.reference
          ].join(" ").toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });
    }

    function render() {
      const all = loadAll();
      populateClassFilter(all);
      const filtered = applyFilters(all);

      statTotal.textContent = String(all.length);
      statPending.textContent = String(all.filter(function (s) { return (s.status || "Pending") === "Pending"; }).length);
      statApproved.textContent = String(all.filter(function (s) { return s.status === "Approved"; }).length);
      const paidSum = all.reduce(function (acc, s) {
        return acc + (s.payment && s.payment.status === "Paid" ? Number(s.payment.amount || 0) : 0);
      }, 0);
      statRevenue.textContent = fmtINR(paidSum);

      admTableBody.innerHTML = filtered.map(rowHtml).join("");
      emptyEl.hidden = filtered.length > 0;
    }

    [searchEl, statusEl, payEl, classEl].forEach(function (el) {
      el.addEventListener("input", render);
      el.addEventListener("change", render);
    });

    // Add sample application (for testing & demo purposes)
    const seedBtn = document.getElementById("seedBtn");
    if (seedBtn) {
      seedBtn.addEventListener("click", function () {
        const now = new Date();
        const id = "CMS-" + now.getTime();
        const sample = {
          id: id,
          submittedAt: now.toISOString(),
          status: "Pending",
          payment: {
            amount: 150,
            currency: "INR",
            status: "Paid",
            method: "UPI",
            reference: "TXN" + now.getTime().toString().slice(-10) + "47",
            paidAt: now.toISOString()
          },
          student: {
            classApplying: "Class 5",
            fullName: "Aaradhya Sharma",
            dob: "2015-08-12",
            gender: "Female",
            nationality: "Indian",
            religion: "Hinduism",
            bloodGroup: "B+",
            aadhaar: "1234 5678 9012",
            mobile: ""
          },
          address: {
            address: "House No. 24, Lane 3, Mirganj Road",
            city: "Purnea",
            district: "Purnea",
            state: "Bihar",
            pin: "854304"
          },
          previousSchool: {
            name: "Bal Bharti Public School",
            board: "CBSE",
            lastClass: "Class 4",
            tcNo: "BBPS-2025-0418",
            tcDate: "2025-03-31"
          },
          father: {
            name: "Rajesh Sharma",
            qualification: "M.Com",
            occupation: "Business",
            mobile: "9876543210",
            email: "rajesh.sharma@example.com",
            aadhaar: "5678 9012 3456",
            income: "₹5,00,000 – ₹10,00,000",
            address: ""
          },
          mother: {
            name: "Priya Sharma",
            qualification: "B.Ed",
            occupation: "Homemaker",
            mobile: "9876501234",
            email: "priya.sharma@example.com",
            aadhaar: "9012 3456 7890",
            income: "Below ₹2,00,000",
            address: ""
          },
          documents: [
            { field: "doc_birth", label: "Birth Certificate", fileName: "birth-cert.pdf", size: 184320, type: "application/pdf" },
            { field: "doc_aadhaar_student", label: "Aadhaar Card (Student)", fileName: "aadhaar-student.jpg", size: 220000, type: "image/jpeg" },
            { field: "doc_photo", label: "Passport Size Photograph", fileName: "passport-photo.jpg", size: 90000, type: "image/jpeg" }
          ],
          declaration: {
            name: "Rajesh Sharma",
            date: now.toISOString().slice(0, 10),
            signature: "",
            agreed: true
          }
        };
        const all = loadAll();
        all.unshift(sample);
        saveAll(all);
        render();
      });
    }

    // Clear all stored applications
    const clearBtnEl = document.getElementById("clearBtn");
    if (clearBtnEl) {
      clearBtnEl.addEventListener("click", function () {
        const all = loadAll();
        if (!all.length) { alert("There are no applications to clear."); return; }
        if (confirm("Delete ALL " + all.length + " application(s)? This cannot be undone.")) {
          saveAll([]);
          render();
        }
      });
    }

    // Export CSV
    document.getElementById("exportBtn").addEventListener("click", function () {
      const all = loadAll();
      if (!all.length) { alert("No applications to export."); return; }
      const cols = [
        "Application ID", "Submitted At", "Status",
        "Student Name", "DOB", "Gender", "Class",
        "Father Name", "Father Mobile", "Father Email",
        "Mother Name", "Mother Mobile",
        "Address", "City", "District", "State", "PIN",
        "Payment Status", "Payment Method", "Amount", "Transaction Ref", "Paid At"
      ];
      const rows = all.map(function (s) {
        const st = s.student || {}, f = s.father || {}, m = s.mother || {}, a = s.address || {}, p = s.payment || {};
        return [
          s.id, s.submittedAt, s.status,
          st.fullName, st.dob, st.gender, st.classApplying,
          f.name, f.mobile, f.email,
          m.name, m.mobile,
          a.address, a.city, a.district, a.state, a.pin,
          p.status, p.method, p.amount, p.reference, p.paidAt
        ];
      });
      const csv = [cols].concat(rows).map(function (row) {
        return row.map(function (v) {
          if (v == null) return "";
          const s = String(v).replace(/"/g, '""');
          return /[",\n]/.test(s) ? '"' + s + '"' : s;
        }).join(",");
      }).join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "cms-applications-" + new Date().toISOString().slice(0,10) + ".csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    });

    /* ---- Modal ---- */
    const modal = document.getElementById("appModal");
    const modalBody = document.getElementById("modalBody");
    const modalTitle = document.getElementById("modalTitle");
    const modalSub = document.getElementById("modalSubtitle");
    let currentId = null;

    function detailRow(label, value) {
      return '<div class="detail-row"><strong>' + esc(label) + '</strong><span>' + esc(value || "—") + '</span></div>';
    }
    function detailSection(title, rows) {
      return '<section class="detail-section"><h4>' + esc(title) + '</h4>' + rows + '</section>';
    }

    function openModal(id) {
      const all = loadAll();
      const s = all.find(function (x) { return x.id === id; });
      if (!s) return;
      currentId = id;
      modalTitle.textContent = (s.student && s.student.fullName) || "Application Details";
      modalSub.textContent = "Application ID " + s.id + " · Submitted " + fmtDate(s.submittedAt);

      const st = s.student || {}, f = s.father || {}, m = s.mother || {}, a = s.address || {}, ps = s.previousSchool || {}, p = s.payment || {}, d = s.declaration || {};
      const docs = (s.documents || []).map(function (doc) {
        return '<span class="detail-doc">' + esc(doc.label) + ' · ' + esc(doc.fileName) + '</span>';
      }).join("") || '<span class="cell-sub">No documents uploaded.</span>';
      const sigImg = d.signature ? '<div class="detail-sig"><img src="' + esc(d.signature) + '" alt="Signature"/></div>' : '<span class="cell-sub">No signature on file.</span>';

      modalBody.innerHTML =
        '<div class="detail-grid">' +
          detailSection("Student",
            detailRow("Full Name", st.fullName) +
            detailRow("Date of Birth", st.dob) +
            detailRow("Gender", st.gender) +
            detailRow("Class Applying", st.classApplying) +
            detailRow("Nationality", st.nationality) +
            detailRow("Religion", st.religion) +
            detailRow("Blood Group", st.bloodGroup) +
            detailRow("Aadhaar", st.aadhaar) +
            detailRow("Mobile", st.mobile)
          ) +
          detailSection("Payment & receipt",
            detailRow("Application ID (school)", s.id) +
            detailRow("Payment status", p.status) +
            detailRow("Amount paid", fmtINR(p.amount)) +
            detailRow("Payment method", p.method) +
            detailRow("Receipt / transaction number", p.reference || "—") +
            detailRow("Paid at", fmtDate(p.paidAt))
          ) +
          detailSection("Address",
            detailRow("Address", a.address) +
            detailRow("City / Town", a.city) +
            detailRow("District", a.district) +
            detailRow("State", a.state) +
            detailRow("PIN", a.pin)
          ) +
          detailSection("Previous School",
            detailRow("School Name", ps.name) +
            detailRow("Board", ps.board) +
            detailRow("Last Class", ps.lastClass) +
            detailRow("TC Number", ps.tcNo) +
            detailRow("TC Date", ps.tcDate)
          ) +
          detailSection("Father / Guardian",
            detailRow("Name", f.name) +
            detailRow("Qualification", f.qualification) +
            detailRow("Occupation", f.occupation) +
            detailRow("Mobile", f.mobile) +
            detailRow("Email", f.email) +
            detailRow("Aadhaar", f.aadhaar) +
            detailRow("Annual Income", f.income) +
            detailRow("Address", f.address)
          ) +
          detailSection("Mother / Guardian",
            detailRow("Name", m.name) +
            detailRow("Qualification", m.qualification) +
            detailRow("Occupation", m.occupation) +
            detailRow("Mobile", m.mobile) +
            detailRow("Email", m.email) +
            detailRow("Aadhaar", m.aadhaar) +
            detailRow("Annual Income", m.income) +
            detailRow("Address", m.address)
          ) +
          detailSection("Declaration",
            detailRow("Signed By", d.name) +
            detailRow("Date", d.date) +
            detailRow("Agreed", d.agreed ? "Yes" : "No") +
            '<div class="detail-row"><strong>Signature</strong><span>' + sigImg + '</span></div>'
          ) +
        '</div>' +
        '<div class="detail-section"><h4>Documents Uploaded</h4><div class="detail-doc-list">' + docs + '</div></div>';

      modal.hidden = false;
      document.body.style.overflow = "hidden";
    }
    function closeModal() {
      modal.hidden = true;
      currentId = null;
      document.body.style.overflow = "";
    }

    admTableBody.addEventListener("click", function (e) {
      const btn = e.target.closest("button[data-action]");
      const row = e.target.closest("tr[data-id]");
      if (!btn || !row) return;
      const id = row.getAttribute("data-id");
      const action = btn.getAttribute("data-action");
      if (action === "view") openModal(id);
      if (action === "delete") {
        if (confirm("Delete this application? This cannot be undone.")) {
          const all = loadAll().filter(function (s) { return s.id !== id; });
          saveAll(all);
          render();
        }
      }
    });

    modal.addEventListener("click", function (e) {
      if (e.target.matches("[data-close]")) closeModal();
      const action = e.target.closest("[data-action]");
      if (!action || !currentId) return;
      const verb = action.getAttribute("data-action");
      if (verb === "approve" || verb === "reject") {
        const all = loadAll();
        const idx = all.findIndex(function (s) { return s.id === currentId; });
        if (idx > -1) {
          all[idx].status = verb === "approve" ? "Approved" : "Rejected";
          saveAll(all);
        }
        closeModal();
        render();
      }
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !modal.hidden) closeModal();
    });

    render();

    /* ---- Tabs (Applications / Donations) ---- */
    const tabBtns = document.querySelectorAll(".admin-tab");
    const panes = document.querySelectorAll(".admin-pane");
    tabBtns.forEach(function (b) {
      b.addEventListener("click", function () {
        const target = b.getAttribute("data-tab");
        tabBtns.forEach(function (x) {
          const on = x === b;
          x.classList.toggle("is-active", on);
          x.setAttribute("aria-selected", String(on));
        });
        panes.forEach(function (p) {
          p.hidden = p.getAttribute("data-pane") !== target;
        });
        if (target === "donations") renderDonations();
        if (target === "careers") {
          renderCareers();
          renderCareersFees();
        }
      });
    });

    /* ---- Donations ---- */
    const DONATIONS_KEY = "cms_donations_v1";
    const donTableBody = document.getElementById("donTableBody");
    const donEmpty = document.getElementById("donEmpty");
    const donSearch = document.getElementById("donSearch");
    const donFilterPurpose = document.getElementById("donFilterPurpose");
    const donFilterMethod = document.getElementById("donFilterMethod");
    const donStatCount = document.getElementById("donStatCount");
    const donStatAvg = document.getElementById("donStatAvg");
    const donStatMax = document.getElementById("donStatMax");
    const donStatTotal = document.getElementById("donStatTotal");

    function loadDonations() {
      try { return JSON.parse(localStorage.getItem(DONATIONS_KEY)) || []; }
      catch (e) { return []; }
    }
    function saveDonations(list) {
      try { localStorage.setItem(DONATIONS_KEY, JSON.stringify(list)); } catch (e) {}
    }
    function donRowHtml(d) {
      const donor = d.donor || {};
      const pay = d.payment || {};
      return (
        '<tr data-id="' + esc(d.id) + '">' +
        '<td class="cell-id">' + esc(d.id) + '</td>' +
        '<td>' +
          '<div class="cell-student">' + esc(d.anonymous ? "Anonymous" : (donor.name || "—")) + '</div>' +
          '<div class="cell-sub">' + esc(donor.mobile || "") + (donor.email ? ' · ' + esc(donor.email) : "") + '</div>' +
        '</td>' +
        '<td><strong>' + fmtINR(d.amount) + '</strong></td>' +
        '<td>' + esc(d.purpose || "—") + '</td>' +
        '<td>' + esc(pay.method || "—") + '</td>' +
        '<td class="cell-sub" style="font-family: ui-monospace, Menlo, monospace; font-size: 11.5px;">' + esc(pay.reference || "—") + '</td>' +
        '<td>' + esc(fmtDate(d.createdAt)) + '</td>' +
        '<td class="cell-actions">' +
          '<button class="btn-icon" title="View" data-don-action="view"><svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.6"/></svg></button>' +
          '<button class="btn-icon btn-icon--danger" title="Delete" data-don-action="delete"><svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m1 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6h12z" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
        '</td>' +
        '</tr>'
      );
    }
    function populateDonationPurposes(all) {
      const purposes = Array.from(new Set(all.map(function (d) { return d.purpose; }).filter(Boolean))).sort();
      const cur = donFilterPurpose.value;
      donFilterPurpose.innerHTML = '<option value="">All Purposes</option>' +
        purposes.map(function (p) { return '<option value="' + esc(p) + '">' + esc(p) + '</option>'; }).join("");
      if (purposes.indexOf(cur) > -1) donFilterPurpose.value = cur;
    }
    function applyDonationFilters(all) {
      const q = (donSearch.value || "").trim().toLowerCase();
      const purpose = donFilterPurpose.value;
      const method = donFilterMethod.value;
      return all.filter(function (d) {
        if (purpose && d.purpose !== purpose) return false;
        if (method && (d.payment && d.payment.method) !== method) return false;
        if (q) {
          const hay = [
            d.id, d.donor && d.donor.name, d.donor && d.donor.mobile, d.donor && d.donor.email,
            d.payment && d.payment.reference, d.purpose
          ].join(" ").toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });
    }
    function renderDonations() {
      const all = loadDonations();
      populateDonationPurposes(all);
      const filtered = applyDonationFilters(all);
      donStatCount.textContent = String(all.length);
      const sum = all.reduce(function (a, d) { return a + Number(d.amount || 0); }, 0);
      const max = all.reduce(function (a, d) { return Math.max(a, Number(d.amount || 0)); }, 0);
      donStatTotal.textContent = fmtINR(sum);
      donStatAvg.textContent = fmtINR(all.length ? Math.round(sum / all.length) : 0);
      donStatMax.textContent = fmtINR(max);
      donTableBody.innerHTML = filtered.map(donRowHtml).join("");
      donEmpty.hidden = filtered.length > 0;
    }
    [donSearch, donFilterPurpose, donFilterMethod].forEach(function (el) {
      el.addEventListener("input", renderDonations);
      el.addEventListener("change", renderDonations);
    });
    document.getElementById("donExportBtn").addEventListener("click", function () {
      const all = loadDonations();
      if (!all.length) { alert("No donations to export."); return; }
      const cols = ["Receipt No", "Date", "Donor", "Mobile", "Email", "PAN", "Amount (INR)", "Purpose", "Method", "Transaction Ref", "Anonymous", "Message"];
      const rows = all.map(function (d) {
        const dn = d.donor || {}, p = d.payment || {};
        return [d.id, d.createdAt, dn.name, dn.mobile, dn.email, dn.pan, d.amount, d.purpose, p.method, p.reference, d.anonymous ? "Yes" : "No", d.message];
      });
      const csv = [cols].concat(rows).map(function (r) {
        return r.map(function (v) {
          if (v == null) return "";
          const s = String(v).replace(/"/g, '""');
          return /[",\n]/.test(s) ? '"' + s + '"' : s;
        }).join(",");
      }).join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "cms-donations-" + new Date().toISOString().slice(0, 10) + ".csv";
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
    });
    document.getElementById("donClearBtn").addEventListener("click", function () {
      const all = loadDonations();
      if (!all.length) { alert("There are no donations to clear."); return; }
      if (confirm("Delete ALL " + all.length + " donation(s)? This cannot be undone.")) {
        saveDonations([]);
        renderDonations();
      }
    });

    /* Donation row actions — View opens the same modal with donor details */
    donTableBody.addEventListener("click", function (e) {
      const btn = e.target.closest("button[data-don-action]");
      const row = e.target.closest("tr[data-id]");
      if (!btn || !row) return;
      const id = row.getAttribute("data-id");
      const action = btn.getAttribute("data-don-action");
      const all = loadDonations();
      const d = all.find(function (x) { return x.id === id; });
      if (!d) return;
      if (action === "delete") {
        if (confirm("Delete this donation receipt? This cannot be undone.")) {
          saveDonations(all.filter(function (x) { return x.id !== id; }));
          renderDonations();
        }
        return;
      }
      if (action === "view") {
        const dn = d.donor || {}, p = d.payment || {};
        modalTitle.textContent = d.anonymous ? "Anonymous Donor" : (dn.name || "Donation");
        modalSub.textContent = "Receipt " + d.id + " · " + fmtDate(d.createdAt);
        modalBody.innerHTML =
          '<div class="detail-grid">' +
            '<section class="detail-section"><h4>Donation</h4>' +
              '<div class="detail-row"><strong>Amount</strong><span style="color: var(--gold-deep); font-weight: 700; font-size: 18px;">' + esc(fmtINR(d.amount)) + '</span></div>' +
              '<div class="detail-row"><strong>Purpose</strong><span>' + esc(d.purpose || "—") + '</span></div>' +
              '<div class="detail-row"><strong>Anonymous</strong><span>' + (d.anonymous ? "Yes" : "No") + '</span></div>' +
              '<div class="detail-row"><strong>Message</strong><span>' + esc(d.message || "—") + '</span></div>' +
            '</section>' +
            '<section class="detail-section"><h4>Donor</h4>' +
              '<div class="detail-row"><strong>Name</strong><span>' + esc(dn.name || "—") + '</span></div>' +
              '<div class="detail-row"><strong>Mobile</strong><span>' + esc(dn.mobile || "—") + '</span></div>' +
              '<div class="detail-row"><strong>Email</strong><span>' + esc(dn.email || "—") + '</span></div>' +
              '<div class="detail-row"><strong>PAN</strong><span>' + esc(dn.pan || "—") + '</span></div>' +
            '</section>' +
            '<section class="detail-section"><h4>Payment</h4>' +
              '<div class="detail-row"><strong>Method</strong><span>' + esc(p.method || "—") + '</span></div>' +
              '<div class="detail-row"><strong>Transaction Ref</strong><span>' + esc(p.reference || "—") + '</span></div>' +
              '<div class="detail-row"><strong>Status</strong><span>' + esc(p.status || "—") + '</span></div>' +
              '<div class="detail-row"><strong>Paid At</strong><span>' + esc(fmtDate(p.paidAt)) + '</span></div>' +
            '</section>' +
          '</div>';
        // Hide Approve/Reject in donation view
        const foot = document.querySelector(".adm-modal__foot");
        if (foot) foot.style.display = "none";
        modal.hidden = false;
        document.body.style.overflow = "hidden";
      }
    });

    // When closing modal, restore default footer (Approve / Reject for admissions)
    const DEFAULT_MODAL_FOOTER =
      '<button type="button" class="pay-btn pay-btn--ghost" data-action="reject">Reject</button>' +
      '<button type="button" class="pay-btn pay-btn--primary" data-action="approve">Approve</button>';
    modal.addEventListener("click", function (e) {
      if (e.target.matches("[data-close]")) {
        const foot = document.querySelector(".adm-modal__foot");
        if (foot) {
          foot.style.display = "";
          foot.innerHTML = DEFAULT_MODAL_FOOTER;
        }
        document.body.style.overflow = "";
      }
    });

    /* ---- Career Applications ---- */
    const CAREERS_KEY = "cms_careers_v1";
    const careersTableBody = document.getElementById("careersTableBody");
    const careersEmpty = document.getElementById("careersEmpty");
    const careersSearch = document.getElementById("careersSearch");
    const careersFilterPosition = document.getElementById("careersFilterPosition");
    const careersFilterStatus = document.getElementById("careersFilterStatus");
    const careersStatTotal = document.getElementById("careersStatTotal");
    const careersStatNew = document.getElementById("careersStatNew");
    const careersStatShort = document.getElementById("careersStatShort");
    const careersStatHired = document.getElementById("careersStatHired");
    const CAREERS_PAYMENTS_KEY_ADMIN = "cms_careers_payments_v1";
    const careersPayTableBody = document.getElementById("careersPayTableBody");
    const careersPayEmpty = document.getElementById("careersPayEmpty");

    function loadCareersPaymentsAdmin() {
      try {
        return JSON.parse(localStorage.getItem(CAREERS_PAYMENTS_KEY_ADMIN)) || [];
      } catch (e) {
        return [];
      }
    }
    function saveCareersPaymentsAdmin(list) {
      try {
        localStorage.setItem(CAREERS_PAYMENTS_KEY_ADMIN, JSON.stringify(list));
      } catch (e) {}
    }
    /** Match stored fee payment to an application (for older records without feePayment). */
    function adminResolveCareersFeePayment(a) {
      if (a.feePayment && (a.feePayment.transactionReference || a.feePayment.paymentRecordId)) {
        return a.feePayment;
      }
      const per = a.personal || {};
      const email = String(per.email || "")
        .trim()
        .toLowerCase();
      const phone = String(per.mobile || "")
        .replace(/\D/g, "")
        .slice(-10);
      if (!email || phone.length !== 10) return null;
      const submittedMs = new Date(a.createdAt || 0).getTime();
      const list = loadCareersPaymentsAdmin();
      const candidates = list.filter(function (rec) {
        const ap = rec.applicant || {};
        if (String(ap.email || "")
          .trim()
          .toLowerCase() !== email) {
          return false;
        }
        if (String(ap.phone || "")
          .replace(/\D/g, "")
          .slice(-10) !== phone) {
          return false;
        }
        const paidMs = new Date(rec.paidAt || 0).getTime();
        if (isNaN(paidMs) || paidMs > submittedMs + 180000) return false;
        if (submittedMs - paidMs > 45 * 24 * 3600000) return false;
        return true;
      });
      candidates.sort(function (x, y) {
        return new Date(y.paidAt || 0).getTime() - new Date(x.paidAt || 0).getTime();
      });
      const rec = candidates[0];
      if (!rec) return null;
      const ap2 = rec.applicant || {};
      return {
        paymentRecordId: rec.id,
        transactionReference: rec.reference,
        paymentMethod: rec.method,
        amount: rec.amount,
        currency: rec.currency || "INR",
        paidAt: rec.paidAt,
        payerName: ap2.name,
        payerEmail: ap2.email,
        payerPhone: ap2.phone,
        linkSource: "retro-match",
      };
    }

    function careersPayRowHtml(p) {
      const ap = p.applicant || {};
      return (
        '<tr data-pay-id="' + esc(p.id) + '">' +
        '<td class="cell-id">' + esc(p.id) + '</td>' +
        '<td class="cell-id">' + esc(p.reference || "—") + '</td>' +
        '<td>' + esc(fmtINR(p.amount)) + " " + esc(p.currency || "INR") + "</td>" +
        '<td>' + esc(p.method || "—") + "</td>" +
        '<td>' + esc(fmtDate(p.paidAt)) + "</td>" +
        '<td>' + esc(ap.name || "—") + "</td>" +
        '<td><span class="cell-sub">' + esc(ap.email || "—") + "</span></td>" +
        '<td>' + esc(ap.phone || "—") + "</td>" +
        '<td class="cell-actions">' +
        '<button type="button" class="btn-icon" title="View payment" data-careers-pay-action="view"><svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.6"/></svg></button>' +
        "</td>" +
        "</tr>"
      );
    }

    function renderCareersFees() {
      if (!careersPayTableBody) return;
      const all = loadCareersPaymentsAdmin().slice().sort(function (a, b) {
        return new Date(b.paidAt || 0).getTime() - new Date(a.paidAt || 0).getTime();
      });
      careersPayTableBody.innerHTML = all.map(careersPayRowHtml).join("");
      if (careersPayEmpty) careersPayEmpty.hidden = all.length > 0;
    }

    function loadCareers() {
      try { return JSON.parse(localStorage.getItem(CAREERS_KEY)) || []; }
      catch (e) { return []; }
    }
    function saveCareers(list) {
      try { localStorage.setItem(CAREERS_KEY, JSON.stringify(list)); } catch (e) {}
    }
    function statusPill(s) {
      const cls = (s === "Hired") ? "pill--paid"
        : (s === "Shortlisted") ? "pill--gold"
        : (s === "Rejected") ? "pill--rejected"
        : "pill--pending";
      return '<span class="pill ' + cls + '">' + esc(s || "New") + '</span>';
    }
    function careersRowHtml(a) {
      const per = a.personal || {};
      const pos = a.position || {};
      const exp = a.experience || {};
      const resume = a.resume || null;
      const fee = adminResolveCareersFeePayment(a);
      const feeCell = fee && fee.transactionReference
        ? '<div class="cell-id" title="' + esc(fee.paymentRecordId || "") + '">' + esc(fee.transactionReference) + "</div>" +
          '<div class="cell-sub">' + esc(fee.paymentMethod || "") + " · " + esc(fmtDate(fee.paidAt)) + "</div>"
        : '<span class="cell-sub">Not linked</span>';
      const resumeCell = resume
        ? '<button class="btn-icon" data-careers-action="download" title="Download resume"><svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>'
        : '<span class="cell-sub">—</span>';
      return (
        '<tr data-id="' + esc(a.id) + '">' +
        '<td class="cell-id">' + esc(a.id) + '</td>' +
        '<td>' +
          '<div class="cell-student">' + esc(per.name || "—") + '</div>' +
          '<div class="cell-sub">' + esc(per.gender || "") + (per.dob ? ' · DOB ' + esc(per.dob) : "") + '</div>' +
        '</td>' +
        '<td>' +
          '<div>' + esc(pos.role || "—") + '</div>' +
          (pos.subject ? '<div class="cell-sub">' + esc(pos.subject) + '</div>' : "") +
        '</td>' +
        '<td>' + feeCell + "</td>" +
        '<td>' + esc(exp.years ? exp.years + " yrs" : "Fresher") + '</td>' +
        '<td>' +
          '<div>' + esc(per.mobile || "—") + '</div>' +
          '<div class="cell-sub">' + esc(per.email || "") + '</div>' +
        '</td>' +
        '<td>' + esc(fmtDate(a.createdAt)) + '</td>' +
        '<td>' + resumeCell + '</td>' +
        '<td>' + statusPill(a.status) + '</td>' +
        '<td class="cell-actions">' +
          '<button class="btn-icon" title="View" data-careers-action="view"><svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.6"/></svg></button>' +
          '<button class="btn-icon btn-icon--danger" title="Delete" data-careers-action="delete"><svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m1 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6h12z" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
        '</td>' +
        '</tr>'
      );
    }
    function populateCareersPositions(all) {
      const positions = Array.from(new Set(
        all.map(function (a) { return a.position && a.position.role; }).filter(Boolean)
      )).sort();
      const cur = careersFilterPosition.value;
      careersFilterPosition.innerHTML = '<option value="">All Positions</option>' +
        positions.map(function (p) { return '<option value="' + esc(p) + '">' + esc(p) + '</option>'; }).join("");
      if (positions.indexOf(cur) > -1) careersFilterPosition.value = cur;
    }
    function applyCareersFilters(all) {
      const q = (careersSearch.value || "").trim().toLowerCase();
      const pos = careersFilterPosition.value;
      const st = careersFilterStatus.value;
      return all.filter(function (a) {
        if (pos && (a.position && a.position.role) !== pos) return false;
        if (st && (a.status || "New") !== st) return false;
        if (q) {
          const per = a.personal || {}; const ps = a.position || {};
          const fee = adminResolveCareersFeePayment(a);
          const hay = [
            a.id, per.name, per.mobile, per.email, ps.role, ps.subject,
            fee && fee.transactionReference, fee && fee.paymentRecordId
          ].join(" ").toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });
    }
    function renderCareers() {
      const all = loadCareers();
      populateCareersPositions(all);
      const filtered = applyCareersFilters(all);
      careersStatTotal.textContent = String(all.length);
      careersStatNew.textContent = String(all.filter(function (a) { return (a.status || "New") === "New"; }).length);
      careersStatShort.textContent = String(all.filter(function (a) { return a.status === "Shortlisted"; }).length);
      careersStatHired.textContent = String(all.filter(function (a) { return a.status === "Hired"; }).length);
      careersTableBody.innerHTML = filtered.map(careersRowHtml).join("");
      careersEmpty.hidden = filtered.length > 0;
      renderCareersFees();
    }
    [careersSearch, careersFilterPosition, careersFilterStatus].forEach(function (el) {
      if (!el) return;
      el.addEventListener("input", renderCareers);
      el.addEventListener("change", renderCareers);
    });

    document.getElementById("careersExportBtn").addEventListener("click", function () {
      const all = loadCareers();
      if (!all.length) { alert("No career applications to export."); return; }
      const cols = [
        "Application Ref", "Submitted",
        "Fee payment ID", "Receipt txn no", "Fee method", "Fee amount", "Fee paid at", "Fee payer email",
        "Name", "Gender", "DOB", "Mobile", "Email", "Address", "Position", "Subject", "Grade", "Earliest Join",
        "Qualification", "University", "Year", "B.Ed.", "Experience (yrs)", "Employer", "Designation", "Expected Salary",
        "Skills", "Languages", "Cover letter", "Resume File", "Resume Size (bytes)", "Status"
      ];
      const rows = all.map(function (a) {
        const p = a.personal || {}, ps = a.position || {}, ed = a.education || {}, ex = a.experience || {}, r = a.resume || {};
        const fee = adminResolveCareersFeePayment(a) || {};
        return [
          a.id, a.createdAt,
          fee.paymentRecordId || "", fee.transactionReference || "", fee.paymentMethod || "", fee.amount != null ? fee.amount : "", fee.paidAt || "", fee.payerEmail || "",
          p.name, p.gender, p.dob, p.mobile, p.email, p.address,
          ps.role, ps.subject, ps.grade, ps.joinDate,
          ed.qualification, ed.university, ed.year, ed.bed,
          ex.years, ex.employer, ex.designation, ex.expectedSalary,
          a.skills, a.languages, a.coverLetter || "",
          r && r.name || "", r && r.size || "",
          a.status || "New"
        ];
      });
      const csv = [cols].concat(rows).map(function (r) {
        return r.map(function (v) {
          if (v == null) return "";
          const s = String(v).replace(/"/g, '""');
          return /[",\n]/.test(s) ? '"' + s + '"' : s;
        }).join(",");
      }).join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "cms-careers-" + new Date().toISOString().slice(0, 10) + ".csv";
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
    });

    document.getElementById("careersClearBtn").addEventListener("click", function () {
      const all = loadCareers();
      if (!all.length) { alert("There are no career applications to clear."); return; }
      if (confirm("Delete ALL " + all.length + " career application(s)? This cannot be undone.")) {
        saveCareers([]);
        renderCareers();
      }
    });

    careersTableBody.addEventListener("click", function (e) {
      const btn = e.target.closest("button[data-careers-action]");
      const row = e.target.closest("tr[data-id]");
      if (!btn || !row) return;
      const id = row.getAttribute("data-id");
      const action = btn.getAttribute("data-careers-action");
      const all = loadCareers();
      const a = all.find(function (x) { return x.id === id; });
      if (!a) return;

      if (action === "download") {
        const r = a.resume;
        if (!r || !r.dataUrl) {
          alert("Resume file is unavailable for this application (it may have been removed due to storage limits).");
          return;
        }
        const link = document.createElement("a");
        link.href = r.dataUrl;
        link.download = r.name || (a.id + "-resume");
        document.body.appendChild(link); link.click(); link.remove();
        return;
      }

      if (action === "delete") {
        if (confirm("Delete this career application? This cannot be undone.")) {
          saveCareers(all.filter(function (x) { return x.id !== id; }));
          renderCareers();
        }
        return;
      }

      if (action === "view") {
        const per = a.personal || {}, pos = a.position || {}, ed = a.education || {}, ex = a.experience || {}, r = a.resume || null;
        const fee = adminResolveCareersFeePayment(a);
        modalTitle.textContent = per.name || "Career Application";
        modalSub.textContent = "Application ref. " + a.id + " · Submitted " + fmtDate(a.createdAt);

        const resumeBlock = r
          ? '<div class="detail-row"><strong>File</strong><span>' + esc(r.name || "—") + ' <span class="cell-sub">(' + esc(r.size ? (Math.round(r.size / 1024) + " KB") : "—") + ')</span></span></div>'
            + (r.dataUrl
                ? '<div class="detail-row"><strong>Action</strong><span><a class="pay-btn pay-btn--ghost pay-btn--small" href="' + r.dataUrl + '" download="' + esc(r.name || (a.id + "-resume")) + '"><svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg> Download Resume</a></span></div>'
                : '<div class="detail-row"><strong>Action</strong><span class="cell-sub">Resume payload not stored.</span></div>')
          : '<div class="detail-row"><strong>Resume</strong><span class="cell-sub">No file uploaded.</span></div>';

        const feeSectionHtml =
          fee && (fee.transactionReference || fee.paymentRecordId)
            ? '<section class="detail-section detail-section--span-2"><h4>₹100 fee — payment &amp; receipt</h4>' +
              '<div class="detail-row"><strong>School payment record ID</strong><span class="cell-id">' + esc(fee.paymentRecordId || "—") + "</span></div>" +
              '<div class="detail-row"><strong>Receipt / transaction number</strong><span class="cell-id">' + esc(fee.transactionReference || "—") + "</span></div>" +
              '<div class="detail-row"><strong>Payment method</strong><span>' + esc(fee.paymentMethod || "—") + "</span></div>" +
              '<div class="detail-row"><strong>Amount</strong><span>' + esc(fmtINR(fee.amount)) + " " + esc(fee.currency || "INR") + "</span></div>" +
              '<div class="detail-row"><strong>Paid at</strong><span>' + esc(fmtDate(fee.paidAt)) + "</span></div>" +
              '<div class="detail-row"><strong>Payer name (at checkout)</strong><span>' + esc(fee.payerName || "—") + "</span></div>" +
              '<div class="detail-row"><strong>Payer email</strong><span>' + esc(fee.payerEmail || "—") + "</span></div>" +
              '<div class="detail-row"><strong>Payer mobile</strong><span>' + esc(fee.payerPhone || "—") + "</span></div>" +
              (fee.linkSource
                ? '<div class="detail-row"><strong>How linked</strong><span>' + esc(String(fee.linkSource)) + "</span></div>"
                : "") +
              "</section>"
            : '<section class="detail-section detail-section--span-2"><h4>₹100 fee — payment &amp; receipt</h4>' +
              '<p class="cell-sub" style="margin:0">No matching fee payment found for this application. Check that the candidate used the same email and mobile on the payment page as on the form, or open <strong>Careers fee payments</strong> below to look up the receipt manually.</p></section>';

        modalBody.innerHTML =
          '<div class="detail-grid">' +
            feeSectionHtml +
            '<section class="detail-section"><h4>Personal</h4>' +
              '<div class="detail-row"><strong>Name</strong><span>' + esc(per.name || "—") + '</span></div>' +
              '<div class="detail-row"><strong>Gender</strong><span>' + esc(per.gender || "—") + '</span></div>' +
              '<div class="detail-row"><strong>DOB</strong><span>' + esc(per.dob || "—") + '</span></div>' +
              '<div class="detail-row"><strong>Mobile</strong><span>' + esc(per.mobile || "—") + '</span></div>' +
              '<div class="detail-row"><strong>Email</strong><span>' + esc(per.email || "—") + '</span></div>' +
              '<div class="detail-row"><strong>Marital</strong><span>' + esc(per.marital || "—") + '</span></div>' +
              '<div class="detail-row"><strong>Address</strong><span>' + esc(per.address || "—") + '</span></div>' +
            '</section>' +
            '<section class="detail-section"><h4>Position</h4>' +
              '<div class="detail-row"><strong>Role</strong><span>' + esc(pos.role || "—") + '</span></div>' +
              '<div class="detail-row"><strong>Subject</strong><span>' + esc(pos.subject || "—") + '</span></div>' +
              '<div class="detail-row"><strong>Grade</strong><span>' + esc(pos.grade || "—") + '</span></div>' +
              '<div class="detail-row"><strong>Earliest Joining</strong><span>' + esc(pos.joinDate || "—") + '</span></div>' +
              '<div class="detail-row"><strong>Status</strong><span>' + statusPill(a.status) + '</span></div>' +
            '</section>' +
            '<section class="detail-section"><h4>Education</h4>' +
              '<div class="detail-row"><strong>Qualification</strong><span>' + esc(ed.qualification || "—") + '</span></div>' +
              '<div class="detail-row"><strong>University</strong><span>' + esc(ed.university || "—") + '</span></div>' +
              '<div class="detail-row"><strong>Year</strong><span>' + esc(ed.year || "—") + '</span></div>' +
              '<div class="detail-row"><strong>B.Ed.</strong><span>' + esc(ed.bed || "—") + '</span></div>' +
            '</section>' +
            '<section class="detail-section"><h4>Experience</h4>' +
              '<div class="detail-row"><strong>Total Years</strong><span>' + esc(ex.years ? ex.years + " yrs" : "Fresher") + '</span></div>' +
              '<div class="detail-row"><strong>Employer</strong><span>' + esc(ex.employer || "—") + '</span></div>' +
              '<div class="detail-row"><strong>Designation</strong><span>' + esc(ex.designation || "—") + '</span></div>' +
              '<div class="detail-row"><strong>Expected Salary</strong><span>' + (ex.expectedSalary ? esc(fmtINR(ex.expectedSalary)) : "—") + '</span></div>' +
            '</section>' +
            '<section class="detail-section detail-section--span-2"><h4>Skills, Languages &amp; Cover Letter</h4>' +
              '<div class="detail-row"><strong>Skills</strong><span>' + esc(a.skills || "—") + '</span></div>' +
              '<div class="detail-row"><strong>Languages</strong><span>' + esc(a.languages || "—") + '</span></div>' +
              '<div class="detail-row"><strong>Why Join CMS</strong><span>' + esc(a.coverLetter || "—") + '</span></div>' +
            '</section>' +
            '<section class="detail-section detail-section--span-2"><h4>Resume</h4>' + resumeBlock + '</section>' +
          '</div>';

        // Repurpose Approve/Reject footer to Shortlist / Reject / Hire
        const foot = document.querySelector(".adm-modal__foot");
        if (foot) {
          foot.style.display = "";
          foot.innerHTML =
            '<button type="button" class="pay-btn pay-btn--ghost" data-careers-status="Rejected">Reject</button>' +
            '<button type="button" class="pay-btn pay-btn--ghost" data-careers-status="Shortlisted">Shortlist</button>' +
            '<button type="button" class="pay-btn pay-btn--primary" data-careers-status="Hired">Mark Hired</button>';

          foot.querySelectorAll("button[data-careers-status]").forEach(function (b) {
            b.addEventListener("click", function () {
              const target = b.getAttribute("data-careers-status");
              const list = loadCareers();
              const idx = list.findIndex(function (x) { return x.id === id; });
              if (idx > -1) {
                list[idx].status = target;
                saveCareers(list);
                renderCareers();
              }
              modal.hidden = true;
              document.body.style.overflow = "";
            });
          });
        }

        modal.hidden = false;
        document.body.style.overflow = "hidden";
      }
    });

    var careersPayExportBtnEl = document.getElementById("careersPayExportBtn");
    if (careersPayExportBtnEl) {
      careersPayExportBtnEl.addEventListener("click", function () {
        var allPay = loadCareersPaymentsAdmin();
        if (!allPay.length) {
          alert("No careers fee payments to export.");
          return;
        }
        var cols = [
          "School payment ID", "Receipt txn no", "Amount", "Currency", "Method", "Paid at", "Purpose",
          "Payer name", "Payer email", "Payer mobile"
        ];
        var rows = allPay.map(function (p) {
          var ap = p.applicant || {};
          return [
            p.id, p.reference, p.amount, p.currency || "INR", p.method, p.paidAt, p.purpose || "",
            ap.name, ap.email, ap.phone
          ];
        });
        var csv = [cols].concat(rows).map(function (r) {
          return r.map(function (v) {
            if (v == null) return "";
            var s = String(v).replace(/"/g, '""');
            return /[",\n]/.test(s) ? '"' + s + '"' : s;
          }).join(",");
        }).join("\n");
        var blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = "cms-careers-fees-" + new Date().toISOString().slice(0, 10) + ".csv";
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      });
    }

    var careersPayClearBtnEl = document.getElementById("careersPayClearBtn");
    if (careersPayClearBtnEl) {
      careersPayClearBtnEl.addEventListener("click", function () {
        var allPay = loadCareersPaymentsAdmin();
        if (!allPay.length) {
          alert("No careers fee payment records to clear.");
          return;
        }
        if (confirm("Delete ALL " + allPay.length + " careers fee payment record(s) from this browser? Application rows keep their saved receipt snapshot when already submitted.")) {
          saveCareersPaymentsAdmin([]);
          renderCareersFees();
        }
      });
    }

    if (careersPayTableBody) {
      careersPayTableBody.addEventListener("click", function (e) {
        var btn = e.target.closest("button[data-careers-pay-action]");
        var row = e.target.closest("tr[data-pay-id]");
        if (!btn || !row) return;
        var payId = row.getAttribute("data-pay-id");
        var allPay = loadCareersPaymentsAdmin();
        var p = allPay.find(function (x) { return x.id === payId; });
        if (!p) return;
        var ap = p.applicant || {};
        modalTitle.textContent = "Careers fee payment";
        modalSub.textContent = (p.id || "") + " · Paid " + fmtDate(p.paidAt);
        modalBody.innerHTML =
          '<div class="detail-grid">' +
            '<section class="detail-section detail-section--span-2"><h4>Receipt &amp; payment</h4>' +
            '<div class="detail-row"><strong>School payment record ID</strong><span class="cell-id">' + esc(p.id) + "</span></div>" +
            '<div class="detail-row"><strong>Receipt / transaction number</strong><span class="cell-id">' + esc(p.reference || "—") + "</span></div>" +
            '<div class="detail-row"><strong>Method</strong><span>' + esc(p.method || "—") + "</span></div>" +
            '<div class="detail-row"><strong>Amount</strong><span>' + esc(fmtINR(p.amount)) + "</span></div>" +
            '<div class="detail-row"><strong>Currency</strong><span>' + esc(p.currency || "INR") + "</span></div>" +
            '<div class="detail-row"><strong>Paid at</strong><span>' + esc(fmtDate(p.paidAt)) + "</span></div>" +
            '<div class="detail-row"><strong>Purpose</strong><span>' + esc(p.purpose || "—") + "</span></div>" +
            "</section>" +
            '<section class="detail-section detail-section--span-2"><h4>Payer (entered at checkout)</h4>' +
            '<div class="detail-row"><strong>Name</strong><span>' + esc(ap.name || "—") + "</span></div>" +
            '<div class="detail-row"><strong>Email</strong><span>' + esc(ap.email || "—") + "</span></div>" +
            '<div class="detail-row"><strong>Mobile</strong><span>' + esc(ap.phone || "—") + "</span></div>" +
            "</section>" +
          "</div>";
        var footPay = document.querySelector(".adm-modal__foot");
        if (footPay) footPay.style.display = "none";
        modal.hidden = false;
        document.body.style.overflow = "hidden";
      });
    }

    // Initial render not required (donations tab is hidden by default and only renders when shown).
    // But render once now so badges are fresh if user lands on the careers tab via deep-link in future.
    renderCareers();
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

        // 2. Dynamic Footer Social Links
        var social = cfg.social;
        if (social && social.platforms) {
          var p = social.platforms;
          var socialUl = document.querySelector(".site-footer .socials");
          if (socialUl) {
            var links = [];
            var addIcon = function (href, label, svg) {
              links.push(
                '<li><a href="' +
                  esc(href) +
                  '" target="_blank" rel="noopener noreferrer" aria-label="' +
                  esc(label) +
                  '" title="' +
                  esc(label) +
                  '">' +
                  svg +
                  "</a></li>"
              );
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
              var waDigits = String(p.whatsapp.phone || "").replace(/\D/g, "");
              var waHref = "https://wa.me/" + waDigits + (p.whatsapp.greeting ? "?text=" + encodeURIComponent(p.whatsapp.greeting) : "");
              addIcon(waHref, "WhatsApp", '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M20.5 3.5A11.8 11.8 0 0 0 12 0C5.4 0 .1 5.3.1 11.9c0 2.1.6 4.2 1.6 6L0 24l6.3-1.7a11.9 11.9 0 0 0 5.7 1.5h.01c6.6 0 11.9-5.3 11.9-11.9 0-3.2-1.2-6.2-3.4-8.4z"/></svg>');
            }
            if (p.twitter && p.twitter.enabled && p.twitter.placements && p.twitter.placements.footer) {
              addIcon(p.twitter.url, "X (Twitter)", '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>');
            }
            if (p.linkedin && p.linkedin.enabled && p.linkedin.placements && p.linkedin.placements.footer) {
              addIcon(p.linkedin.url, "LinkedIn", '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6zM2 9h4v12H2z"/><circle cx="4" cy="4" r="2"/></svg>');
            }
            (social.customLinks || []).forEach(function (cl) {
              if (cl.enabled && cl.placements && cl.placements.footer) {
                addIcon(cl.url, cl.label, '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/></svg>');
              }
            });
            if (links.length > 0) {
              socialUl.innerHTML = links.join("");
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
          mount.innerHTML =
            '<div style="background:#fff;border:1px solid #fecdd3;border-top:4px solid #e11d48;border-radius:16px;padding:36px 24px;text-align:center;box-shadow:0 8px 24px rgba(15,23,42,.06);margin:20px 0 40px;">' +
              '<h2 style="font-family:Cormorant Garamond,Georgia,serif;font-size:28px;color:#1E3A5F;margin:0 0 10px;">Admissions Closed (' + esc(session.academicYear) + ')</h2>' +
              '<p style="color:#475569;max-width:560px;margin:0 auto;line-height:1.65;font-size:15px;">' + esc(session.window.closedBannerMessage) + "</p>" +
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
                    var feeTag = session.submission.paymentEnabled ? " (₹" + g.fee + ")" : "";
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
              var inputHtml = "";
              if (f.type === "textarea") {
                inputHtml = '<textarea name="' + esc(f.key) + '" rows="3" placeholder="' + esc(f.placeholder || "") + '"' + (f.required ? " required" : "") + "></textarea>";
              } else if (f.type === "select") {
                inputHtml =
                  '<select name="' + esc(f.key) + '"' + (f.required ? " required" : "") + '>' +
                    '<option value="">' + esc(f.placeholder || "Select an option") + "</option>" +
                    (f.options || []).map(function (o) { return '<option value="' + esc(o) + '">' + esc(o) + "</option>"; }).join("") +
                  "</select>";
              } else if (f.type === "radio") {
                inputHtml =
                  '<div class="adm-inline-radios">' +
                    (f.options || []).map(function (o) {
                      return '<label class="adm-radio"><input type="radio" name="' + esc(f.key) + '" value="' + esc(o) + '"' + (f.required ? " required" : "") + ' /><span>' + esc(o) + "</span></label>";
                    }).join("") +
                  "</div>";
              } else if (f.type === "checkbox") {
                inputHtml =
                  '<div class="adm-inline-radios">' +
                    (f.options || []).map(function (o) {
                      return '<label class="adm-radio"><input type="checkbox" name="' + esc(f.key) + '" value="' + esc(o) + '" /><span>' + esc(o) + "</span></label>";
                    }).join("") +
                  "</div>";
              } else if (f.type === "file") {
                var accept = (f.validation && f.validation.acceptedFormats ? f.validation.acceptedFormats.map(function (x) { return "." + x.toLowerCase(); }).join(",") : ".pdf,.jpg,.jpeg,.png");
                inputHtml = '<input type="file" name="' + esc(f.key) + '" accept="' + esc(accept) + '"' + (f.required ? " required" : "") + " />";
              } else {
                var t = f.type === "phone" ? "tel" : f.type;
                inputHtml =
                  '<input type="' + esc(t) + '" name="' + esc(f.key) + '" placeholder="' + esc(f.placeholder || "") + '"' +
                  (f.required ? " required" : "") +
                  (f.validation && f.validation.minLength ? ' minlength="' + f.validation.minLength + '"' : "") +
                  (f.validation && f.validation.maxLength ? ' maxlength="' + f.validation.maxLength + '"' : "") +
                  (f.validation && f.validation.pattern ? ' pattern="' + esc(f.validation.pattern) + '"' : "") +
                  " />";
              }
              return (
                '<div class="adm-field" data-dyn-field="' + esc(f.key) + '" style="' + spanStyle + '">' +
                  '<label>' + esc(f.label) + reqStar + "</label>" +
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
                  : '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;">' + fieldsHtml + "</div>") +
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
                '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;">' +
                  activeDocs
                    .map(function (doc) {
                      var accept = (doc.acceptedFormats || ["PDF", "JPG", "PNG"]).map(function (x) { return "." + x.toLowerCase(); }).join(",");
                      return (
                        '<div class="adm-field" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px;">' +
                          '<label style="font-weight:600;color:#1E3A5F;">' + esc(doc.label) + (doc.status === "mandatory" ? ' <span class="req">*</span>' : ' <span style="font-weight:400;color:#64748b;">(Optional)</span>') + "</label>" +
                          '<p style="margin:2px 0 8px;font-size:11px;color:#64748b;">' + esc(doc.description) + " · " + esc((doc.acceptedFormats || []).join("/")) + " (Max " + doc.maxSizeMb + "MB)</p>" +
                          '<input type="file" data-doc-key="' + esc(doc.key) + '" data-doc-label="' + esc(doc.label) + '" data-doc-max="' + doc.maxSizeMb + '" accept="' + esc(accept) + '"' + (doc.status === "mandatory" ? " required" : "") + " />" +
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
        var pm = session.submission.paymentMethods || { upi: true, qr: true, razorpay: true, manualOffline: true };
        var methodLabels = [];
        if (pm.upi !== false) methodLabels.push("UPI");
        if (pm.qr !== false) methodLabels.push("QR Code");
        if (pm.razorpay !== false) methodLabels.push("Razorpay / Card & Net Banking");
        if (pm.manualOffline !== false) methodLabels.push("Manual Office Counter");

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
              '<div id="dynFormError" style="display:none;margin-top:12px;padding:10px 14px;border-radius:10px;background:#fff1f2;border:1px solid #fecdd3;color:#be123c;font-size:13px;font-weight:500;"></div>' +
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
          modal.innerHTML =
            '<div class="cms-crop-card">' +
              '<div class="cms-crop-head">' +
                '<span>' + esc(titleText || "Adjust Passport Photo (3.5 × 4.5)") + '</span>' +
                '<button type="button" id="cmsCropClose" style="background:none;border:0;color:#fff;font-size:18px;cursor:pointer;">&times;</button>' +
              "</div>" +
              '<div class="cms-crop-body">' +
                '<p style="margin:0;font-size:12px;color:#64748b;text-align:center;">Drag photo to center the face inside the oval passport guide, then adjust zoom.</p>' +
                '<div class="cms-crop-stage" id="cmsCropStage">' +
                  '<img id="cmsCropImg" src="' + srcUrl + '" alt="Crop preview" />' +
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

          cropStage.addEventListener("mousedown", function (ev) { startDrag(ev.clientX, ev.clientY); });
          window.addEventListener("mousemove", function onMove(ev) {
            if (!document.body.contains(modal)) { window.removeEventListener("mousemove", onMove); return; }
            moveDrag(ev.clientX, ev.clientY);
          });
          window.addEventListener("mouseup", function onUp() {
            dragging = false;
            if (!document.body.contains(modal)) window.removeEventListener("mouseup", onUp);
          });
          cropStage.addEventListener("touchstart", function (ev) {
            if (ev.touches[0]) startDrag(ev.touches[0].clientX, ev.touches[0].clientY);
          }, { passive: true });
          cropStage.addEventListener("touchmove", function (ev) {
            if (ev.touches[0]) moveDrag(ev.touches[0].clientX, ev.touches[0].clientY);
          }, { passive: true });
          cropStage.addEventListener("touchend", function () { dragging = false; });

          function closeModal() { modal.remove(); }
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

          // Validate uploaded document sizes
          var uploadedDocs = [];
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
              uploadedDocs.push({
                id: "doc-" + Date.now() + "-" + i,
                label: inp.getAttribute("data-doc-label"),
                fileName: file.name,
                size: file.size,
                type: file.type || "application/octet-stream",
              });
            }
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

          // Always persist to backend first (Payment Pending draft when ON, or Submitted Free when OFF)
          fetch("/api/public/admissions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
            .then(function (r) {
              if (!r.ok) throw new Error("Server returned " + r.status);
              return r.json();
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
                    name: savedApp.parent && savedApp.parent.fatherName,
                    mobile: savedApp.parent && savedApp.parent.phone,
                    email: savedApp.parent && savedApp.parent.email,
                  },
                  mother: { name: savedApp.parent && savedApp.parent.motherName },
                });
                sessionStorage.setItem("cms_pending_submission", JSON.stringify(checkoutPayload));
                window.location.href = "payment.html?appId=" + encodeURIComponent(appId);
              } else {
                try {
                  sessionStorage.setItem(
                    "cms_latest_receipt",
                    JSON.stringify({
                      id: appId,
                      phone: phoneDigits,
                      studentName: savedApp.student && savedApp.student.fullName,
                      submittedMode: "free",
                      confirmationTitle: session.submission.confirmationTitle,
                      confirmationMessage: session.submission.confirmationMessage,
                    })
                  );
                } catch (errStore) {}
                window.location.href =
                  "/admission-status?id=" +
                  encodeURIComponent(appId) +
                  (phoneDigits ? "&phone=" + encodeURIComponent(phoneDigits) : "") +
                  "&submitted=free";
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
})();
