(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const authPanel = $("auth-panel"), dashboard = $("dashboard");
  const authStatus = $("auth-status"), dataStatus = $("data-status");
  const config = window.SH3_SUPABASE_CONFIG;
  if (!config || !window.supabase) {
    authStatus.textContent = "تعذر تحميل إعدادات الاتصال. تحقق من config.js والاتصال بالإنترنت.";
    authStatus.className = "status error";
    return;
  }
  const db = window.supabase.createClient(config.url, config.publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  let rows = [];
  let currentUser = null;
  const statusNames = {new:"جديد", in_review:"قيد المراجعة", resolved:"تم الحل", archived:"مؤرشف"};
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const setStatus = (el, msg, kind="") => { el.textContent = msg; el.className = "status " + kind; };

  $("otp-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = $("email").value.trim().toLowerCase();
    if (!email) return;
    $("otp-button").disabled = true;
    setStatus(authStatus, "جارٍ إرسال رابط الدخول...");
    try {
      const { error } = await db.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: window.location.href.split("#")[0] }
      });
      if (error) throw error;
      setStatus(authStatus, "إذا كان هذا البريد مسجلاً لمسؤول، فستصله رسالة تحتوي رابط دخول آمن.", "ok");
    } catch (err) {
      setStatus(authStatus, "تعذر إرسال رابط الدخول: " + err.message, "error");
    } finally { $("otp-button").disabled = false; }
  });

  $("signout").addEventListener("click", async () => {
    await db.auth.signOut();
    rows = []; currentUser = null;
    dashboard.hidden = true; authPanel.hidden = false; $("signout").hidden = true;
    setStatus(authStatus, "تم تسجيل الخروج.");
  });

  async function startSession(session) {
    if (!session?.user) return showLogin();
    currentUser = session.user;
    const { data: admin, error } = await db.from("admin_users")
      .select("email,is_active").eq("user_id", currentUser.id).maybeSingle();
    if (error || !admin || admin.is_active !== true) {
      await db.auth.signOut();
      showLogin();
      setStatus(authStatus, "هذا الحساب غير مضاف إلى قائمة مسؤولي SH3 أو أن صلاحياته موقوفة.", "error");
      return;
    }
    authPanel.hidden = true; dashboard.hidden = false; $("signout").hidden = false;
    $("admin-email").textContent = admin.email || currentUser.email || "";
    await loadMessages();
  }

  function showLogin() {
    dashboard.hidden = true; authPanel.hidden = false; $("signout").hidden = true;
  }

  async function loadMessages() {
    setStatus(dataStatus, "جارٍ تحميل البلاغات...");
    const { data, error } = await db.from("inbox_messages")
      .select("id,created_at,sender_name,sender_email,subject,message,status")
      .order("created_at", { ascending: false }).limit(500);
    if (error) {
      setStatus(dataStatus, "تعذر تحميل البلاغات. تحقق من سياسات RLS: " + error.message, "error");
      return;
    }
    rows = data || [];
    setStatus(dataStatus, rows.length ? "تم تحميل البلاغات." : "لا توجد بلاغات حالياً.", "ok");
    render();
  }

  function render() {
    const q = $("search").value.trim().toLowerCase();
    const filter = $("filter").value;
    const visible = rows.filter(r => {
      const matchStatus = filter === "all" || r.status === filter;
      const hay = [r.subject,r.message,r.sender_name,r.sender_email].join(" ").toLowerCase();
      return matchStatus && hay.includes(q);
    });
    $("count-all").textContent = rows.length;
    $("count-new").textContent = rows.filter(r=>r.status==="new").length;
    $("count-review").textContent = rows.filter(r=>r.status==="in_review").length;
    $("count-resolved").textContent = rows.filter(r=>r.status==="resolved").length;
    const host = $("messages");
    if (!visible.length) { host.innerHTML = '<div class="empty">لا توجد بلاغات تطابق البحث.</div>'; return; }
    host.innerHTML = visible.map(r => {
      const date = r.created_at ? new Date(r.created_at).toLocaleString("ar") : "—";
      return '<article class="message"><div class="message-head"><div><h3>' + esc(r.subject) + '</h3><div class="meta">' +
        esc(r.sender_name || "بدون اسم") + ' · ' + esc(r.sender_email || "بدون بريد") + '<br>' + esc(date) +
        '</div></div><span class="tag">' + esc(statusNames[r.status] || r.status || "—") + '</span></div>' +
        '<p class="preview">' + esc(r.message) + '</p><div class="actions">' +
        '<button type="button" class="secondary details" data-id="' + esc(r.id) + '">عرض التفاصيل</button>' +
        '<select class="change-status" data-id="' + esc(r.id) + '" aria-label="تغيير حالة البلاغ">' +
        Object.entries(statusNames).map(([v,n]) => '<option value="' + v + '"' + (r.status===v?' selected':'') + '>' + n + '</option>').join("") +
        '</select></div></article>';
    }).join("");
  }

  $("messages").addEventListener("click", (e) => {
    const btn = e.target.closest(".details");
    if (!btn) return;
    const r = rows.find(x => String(x.id) === btn.dataset.id);
    if (!r) return;
    $("detail-content").innerHTML =
      '<p class="meta">العنوان: ' + esc(r.subject) + '</p>' +
      '<p class="meta">الاسم: ' + esc(r.sender_name || "بدون اسم") + '</p>' +
      '<p class="meta">البريد: ' + esc(r.sender_email || "بدون بريد") + '</p>' +
      '<p class="meta">التاريخ: ' + esc(r.created_at ? new Date(r.created_at).toLocaleString("ar") : "—") + '</p>' +
      '<p class="detail-text">' + esc(r.message) + '</p>';
    $("detail-dialog").showModal();
  });

  $("messages").addEventListener("change", async (e) => {
    if (!e.target.matches(".change-status")) return;
    const id = e.target.dataset.id, status = e.target.value;
    e.target.disabled = true;
    const { error } = await db.from("inbox_messages").update({status}).eq("id", id);
    e.target.disabled = false;
    if (error) { setStatus(dataStatus, "تعذر تحديث الحالة: " + error.message, "error"); await loadMessages(); return; }
    const row = rows.find(x => String(x.id) === id);
    if (row) row.status = status;
    setStatus(dataStatus, "تم تحديث حالة البلاغ.", "ok");
    render();
  });

  $("search").addEventListener("input", render);
  $("filter").addEventListener("change", render);
  $("refresh").addEventListener("click", loadMessages);
  $("close-dialog").addEventListener("click", () => $("detail-dialog").close());

  db.auth.onAuthStateChange((_event, session) => {
    if (session?.user && !currentUser) setTimeout(() => startSession(session), 0);
    if (!session) { currentUser = null; showLogin(); }
  });
  db.auth.getSession().then(({data}) => startSession(data.session));
})();
