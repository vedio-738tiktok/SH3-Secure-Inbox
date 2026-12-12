
(() => {
  "use strict";

  const form = document.getElementById("contact");
  const button = document.getElementById("submit-button");
  const statusBox = document.getElementById("form-status");

  function showStatus(message, type) {
    statusBox.textContent = message;
    statusBox.className = type;
  }

  if (!form || !button || !statusBox) return;

  const config = window.SH3_SUPABASE_CONFIG;

  if (
    !config ||
    !config.url ||
    !config.publishableKey ||
    config.publishableKey.includes("PASTE_YOUR")
  ) {
    showStatus(
      "تعذر إعداد خدمة الاستقبال. يرجى المحاولة لاحقاً.",
      "error"
    );
    button.disabled = true;
    return;
  }

  if (
    !window.supabase ||
    typeof window.supabase.createClient !== "function"
  ) {
    showStatus(
      "تعذر تحميل مكتبة الاتصال. تحقق من اتصال الإنترنت ثم أعد المحاولة.",
      "error"
    );
    button.disabled = true;
    return;
  }

  const client = window.supabase.createClient(
    config.url,
    config.publishableKey
  );

  let lastSubmitAt = 0;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    statusBox.className = "";
    statusBox.textContent = "";

    // Honeypot anti-spam check
    if (
      form.elements.website &&
      form.elements.website.value.trim() !== ""
    ) {
      showStatus("تعذر إرسال الرسالة.", "error");
      return;
    }

    const now = Date.now();

    if (now - lastSubmitAt < 15000) {
      showStatus(
        "يرجى الانتظار قليلاً قبل إرسال رسالة أخرى.",
        "error"
      );
      return;
    }

    const sender_name =
      form.elements.sender_name.value.trim() || null;

    const sender_email =
      form.elements.sender_email.value.trim() || null;

    const subject = form.elements.subject.value.trim();
    const message = form.elements.message.value.trim();

    if (!subject || !message) {
      showStatus(
        "يرجى كتابة عنوان الرسالة ومحتواها.",
        "error"
      );
      return;
    }

    if (
      subject.length > 200 ||
      message.length > 10000 ||
      (sender_name && sender_name.length > 100) ||
      (sender_email && sender_email.length > 254)
    ) {
      showStatus(
        "تجاوز أحد الحقول الحد المسموح به.",
        "error"
      );
      return;
    }

    button.disabled = true;
    button.textContent = "جارٍ إرسال الرسالة...";

    try {
      const { error } = await client
        .from("inbox_messages")
        .insert([
          {
            sender_name,
            sender_email,
            subject,
            message,
            status: "new"
          }
        ]);

      if (error) throw error;

      lastSubmitAt = Date.now();

      form.reset();

      showStatus(
        "تم استلام رسالتك بنجاح. شكراً لتواصلك مع فريق SH3.",
        "success"
      );

    } catch (error) {
      console.error(
        "SH3 inbox submission failed:",
        error
      );

      showStatus(
        "لم نتمكن من إرسال الرسالة حالياً. يرجى المحاولة لاحقاً.",
        "error"
      );

    } finally {
      button.disabled = false;
      button.textContent = "إرسال الرسالة";
    }
  });
})();
