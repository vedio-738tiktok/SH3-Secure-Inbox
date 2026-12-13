(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  const authPanel = $("auth-panel");
  const dashboard = $("dashboard");
  const authStatus = $("auth-status");
  const dataStatus = $("data-status");

  const config = window.SH3_SUPABASE_CONFIG;

  if (!config || !window.supabase) {
    authStatus.textContent =
      "تعذر تحميل إعدادات الاتصال. تحقق من config.js والاتصال بالإنترنت.";
    authStatus.className = "status error";
    return;
  }

  const db = window.supabase.createClient(
    config.url,
    config.publishableKey,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    }
  );

  let rows = [];
  let currentUser = null;
  let sessionCheckInProgress = false;

  const statusNames = {
    new: "جديد",
    in_review: "قيد المراجعة",
    resolved: "تم الحل",
    archived: "مؤرشف"
  };

  const esc = (v) =>
    String(v ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c]));

  const setStatus = (el, msg, kind = "") => {
    el.textContent = msg;
    el.className = "status " + kind;
  };

  function formatDate(value) {
    if (!value) return "غير متوفر";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "غير متوفر";
    }

    return new Intl.DateTimeFormat("ar", {
      dateStyle: "long",
      timeStyle: "short"
    }).format(date);
  }

  function showLogin() {
    dashboard.hidden = true;
    authPanel.hidden = false;
    $("signout").hidden = true;
  }

  // إرسال رابط الدخول
  $("otp-form").addEventListener("submit", async (e) => {
    e.preventDefault();

    const email = $("email").value.trim().toLowerCase();

    if (!email) return;

    $("otp-button").disabled = true;

    setStatus(authStatus, "جارٍ إرسال رابط الدخول...");

    try {
      const { error } = await db.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo:
            "https://vedio-738tiktok.github.io/SH3-Secure-Inbox/admin.html"
        }
      });

      if (error) throw error;

      setStatus(
        authStatus,
        "إذا كان هذا البريد مسجلاً لمسؤول، فستصله رسالة تحتوي رابط دخول آمن.",
        "ok"
      );

    } catch (err) {
      setStatus(
        authStatus,
        "تعذر إرسال رابط الدخول: " + err.message,
        "error"
      );

    } finally {
      $("otp-button").disabled = false;
    }
  });

  // تسجيل الخروج
  $("signout").addEventListener("click", async () => {
    await db.auth.signOut();

    rows = [];
    currentUser = null;

    showLogin();

    setStatus(authStatus, "تم تسجيل الخروج.");
  });

  // التحقق من جلسة المسؤول وصلاحياته
  async function startSession(session) {
    if (sessionCheckInProgress) return;

    if (!session?.user) {
      currentUser = null;
      showLogin();
      return;
    }

    sessionCheckInProgress = true;
    currentUser = session.user;

    setStatus(authStatus, "جارٍ التحقق من صلاحيات المسؤول...");

    try {
      const { data: admin, error } = await db
        .from("admin_users")
        .select("email,is_active")
        .eq("user_id", currentUser.id)
        .maybeSingle();

      if (error) {
        showLogin();

        setStatus(
          authStatus,
          "خطأ في قراءة بيانات المسؤول: " + error.message,
          "error"
        );

        return;
      }

      if (!admin) {
        showLogin();

        setStatus(
          authStatus,
          "لم يتم العثور على سجل لهذا المستخدم. UID: " +
            currentUser.id,
          "error"
        );

        return;
      }

      if (admin.is_active !== true) {
        showLogin();

        setStatus(
          authStatus,
          "حساب المسؤول موجود، لكن صلاحياته غير مفعّلة.",
          "error"
        );

        return;
      }

      authPanel.hidden = true;
      dashboard.hidden = false;
      $("signout").hidden = false;

      $("admin-email").textContent =
        admin.email || currentUser.email || "";

      await loadMessages();

    } catch (err) {
      showLogin();

      setStatus(
        authStatus,
        "حدث خطأ أثناء التحقق: " + err.message,
        "error"
      );

    } finally {
      sessionCheckInProgress = false;
    }
  }

  // تحميل البلاغات مع رقم البلاغ
  async function loadMessages() {
    setStatus(dataStatus, "جارٍ تحميل البلاغات...");

    const { data, error } = await db
      .from("inbox_messages")
      .select(
        "id,created_at,reference_number,sender_name,sender_email,subject,message,status"
      )
      .order("created_at", { ascending: false })
      .limit(500);

    if (error) {
      setStatus(
        dataStatus,
        "تعذر تحميل البلاغات. تحقق من سياسات RLS: " +
          error.message,
        "error"
      );

      return;
    }

    rows = data || [];

    setStatus(
      dataStatus,
      rows.length
        ? "تم تحميل البلاغات."
        : "لا توجد بلاغات حالياً.",
      "ok"
    );

    render();
  }

  // عرض البلاغات والإحصائيات
  function render() {
    const q = $("search").value.trim().toLowerCase();
    const filter = $("filter").value;

    const visible = rows.filter((r) => {
      const matchStatus =
        filter === "all" || r.status === filter;

      const hay = [
        r.reference_number,
        r.subject,
        r.message,
        r.sender_name,
        r.sender_email
      ].join(" ").toLowerCase();

      return matchStatus && hay.includes(q);
    });

    $("count-all").textContent = rows.length;

    $("count-new").textContent =
      rows.filter((r) => r.status === "new").length;

    $("count-review").textContent =
      rows.filter((r) => r.status === "in_review").length;

    $("count-resolved").textContent =
      rows.filter((r) => r.status === "resolved").length;

    const host = $("messages");

    if (!visible.length) {
      host.innerHTML =
        '<div class="empty">لا توجد بلاغات تطابق البحث.</div>';
      return;
    }

    host.innerHTML = visible.map((r) => {
      const date = formatDate(r.created_at);

      return (
        '<article class="message">' +

          '<div class="message-head">' +
            '<div>' +

              '<h3>' + esc(r.subject) + '</h3>' +

              '<div class="meta">' +
                esc(r.sender_name || "بدون اسم") +
                " · " +
                esc(r.sender_email || "بدون بريد") +
                "<br>" +
                "رقم البلاغ: " +
                esc(r.reference_number || "غير متوفر") +
                "<br>" +
                "تاريخ الاستقبال: " +
                esc(date) +
              '</div>' +

            '</div>' +

            '<span class="tag">' +
              esc(statusNames[r.status] || r.status || "—") +
            '</span>' +

          '</div>' +

          '<p class="preview">' +
            esc(r.message) +
          '</p>' +

          '<div class="actions">' +

            '<button type="button" class="secondary details" data-id="' +
              esc(r.id) +
            '">' +
              "عرض التفاصيل" +
            '</button>' +

            '<select class="change-status" data-id="' +
              esc(r.id) +
              '" aria-label="تغيير حالة البلاغ">' +

              Object.entries(statusNames).map(([v, n]) =>
                '<option value="' + v + '"' +
                (r.status === v ? " selected" : "") +
                ">" + n + "</option>"
              ).join("") +

            '</select>' +

          '</div>' +

        '</article>'
      );
    }).join("");
  }

  // عرض تفاصيل البلاغ
  $("messages").addEventListener("click", (e) => {
    const btn = e.target.closest(".details");

    if (!btn) return;

    const r = rows.find(
      (x) => String(x.id) === btn.dataset.id
    );

    if (!r) return;

    $("detail-content").innerHTML =

      '<p class="meta">رقم البلاغ: ' +
        esc(r.reference_number || "غير متوفر") +
      '</p>' +

      '<p class="meta">العنوان: ' +
        esc(r.subject) +
      '</p>' +

      '<p class="meta">الاسم: ' +
        esc(r.sender_name || "بدون اسم") +
      '</p>' +

      '<p class="meta">البريد: ' +
        esc(r.sender_email || "بدون بريد") +
      '</p>' +

      '<p class="meta">تاريخ الاستقبال: ' +
        esc(formatDate(r.created_at)) +
      '</p>' +

      '<p class="detail-text">' +
        esc(r.message) +
      '</p>';

    $("detail-dialog").showModal();
  });

  // تغيير حالة البلاغ
  $("messages").addEventListener("change", async (e) => {
    if (!e.target.matches(".change-status")) return;

    const id = e.target.dataset.id;
    const status = e.target.value;

    e.target.disabled = true;

    const { error } = await db
      .from("inbox_messages")
      .update({ status })
      .eq("id", id);

    e.target.disabled = false;

    if (error) {
      setStatus(
        dataStatus,
        "تعذر تحديث الحالة: " + error.message,
        "error"
      );

      await loadMessages();
      return;
    }

    const row = rows.find(
      (x) => String(x.id) === id
    );

    if (row) row.status = status;

    setStatus(
      dataStatus,
      "تم تحديث حالة البلاغ.",
      "ok"
    );

    render();
  });

  // البحث والفلترة والتحديث
  $("search").addEventListener("input", render);

  $("filter").addEventListener("change", render);

  $("refresh").addEventListener("click", loadMessages);

  $("close-dialog").addEventListener("click", () => {
    $("detail-dialog").close();
  });

  // مراقبة تغيّر جلسة الدخول
  db.auth.onAuthStateChange((_event, session) => {
    if (!session) {
      currentUser = null;
      showLogin();
      return;
    }

    if (!currentUser || currentUser.id !== session.user.id) {
      setTimeout(() => startSession(session), 0);
    }
  });

  // فحص الجلسة المحفوظة عند فتح الصفحة
  db.auth.getSession().then(({ data, error }) => {
    if (error) {
      showLogin();

      setStatus(
        authStatus,
        "تعذر استعادة جلسة الدخول: " + error.message,
        "error"
      );

      return;
    }

    startSession(data.session);
  });

})();
      
