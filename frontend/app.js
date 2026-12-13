(() => {
  "use strict";

  const form = document.getElementById("contact");
  const button = document.getElementById("submit-button");
  const statusBox = document.getElementById("form-status");

  function showStatus(message, type) {
    if (!statusBox) return;
    statusBox.textContent = message;
    statusBox.className = type;
  }

  if (!form || !button || !statusBox) return;

  const config = window.SH3_SUPABASE_CONFIG;

  if (!config || !config.url || !config.publishableKey ||
      config.publishableKey.includes("PASTE_YOUR")) {
    showStatus("تعذر إعداد خدمة الاستقبال. يرجى المحاولة لاحقاً.", "error");
    button.disabled = true;
    return;
  }

  if (!window.supabase ||
      typeof window.supabase.createClient !== "function") {
    showStatus("تعذر تحميل خدمة الاتصال. تحقق من الإنترنت ثم أعد المحاولة.", "error");
    button.disabled = true;
    return;
  }

  const client = window.supabase.createClient(
    config.url,
    config.publishableKey
  );

  let lastSubmitAt = 0;

  function addReceiptPrintStyles() {
    if (document.getElementById("sh3-print-styles")) return;

    const style = document.createElement("style");
    style.id = "sh3-print-styles";
    style.textContent = `
      @media print {
        body { background: #fff !important; color: #111 !important; }
        body * { visibility: hidden !important; }
        #sh3-receipt, #sh3-receipt * { visibility: visible !important; }
        #sh3-receipt {
          position: absolute !important;
          inset: 0 auto auto 0 !important;
          width: 100% !important;
          max-width: 100% !important;
          border: 0 !important;
          background: #fff !important;
          color: #111 !important;
          box-shadow: none !important;
        }
        #sh3-receipt .receipt-muted { color: #444 !important; }
        #sh3-print-button { display: none !important; }
        @page { margin: 18mm; }
      }
    `;
    document.head.appendChild(style);
  }

  function showReceipt(referenceNumber, receivedAt) {
    const card = form.closest(".card");
    if (!card) {
      showStatus("تم استلام البلاغ بنجاح.", "success");
      return;
    }

    const date = new Date(receivedAt);
    const formattedDate = Number.isNaN(date.getTime())
      ? "وقت الاستقبال غير متاح"
      : new Intl.DateTimeFormat("ar", {
          dateStyle: "long",
          timeStyle: "short"
        }).format(date);

    card.replaceChildren();

    const receipt = document.createElement("section");
    receipt.id = "sh3-receipt";
    receipt.setAttribute("aria-live", "polite");
    receipt.style.cssText =
      "text-align:center;padding:22px 8px;overflow-wrap:anywhere;";

    const mark = document.createElement("div");
    mark.textContent = "✓";
    mark.style.cssText =
      "width:58px;height:58px;margin:0 auto 16px;border-radius:50%;" +
      "display:flex;align-items:center;justify-content:center;" +
      "background:#103329;color:#b8f3d7;font-size:32px;font-weight:bold;";

    const title = document.createElement("h2");
    title.textContent = "تم استلام بلاغك بنجاح";

    const intro = document.createElement("p");
    intro.className = "receipt-muted";
    intro.textContent =
      "شكراً لتواصلك مع SH3. احتفظ برقم البلاغ لاستخدامه عند الحاجة.";

    const refLabel = document.createElement("p");
    refLabel.className = "receipt-muted";
    refLabel.textContent = "رقم البلاغ";

    const ref = document.createElement("div");
    ref.textContent = referenceNumber || "غير متاح";
    ref.dir = "ltr";
    ref.style.cssText =
      "margin:8px 0 18px;padding:14px;border:1px dashed #39708e;" +
      "border-radius:10px;color:#59c8f2;font-size:22px;font-weight:bold;" +
      "letter-spacing:1px;";

    const timeLabel = document.createElement("p");
    timeLabel.className = "receipt-muted";
    timeLabel.textContent = "وقت الاستقبال";

    const time = document.createElement("p");
    time.textContent = formattedDate;
    time.style.cssText = "font-weight:bold;";

    const note = document.createElement("p");
    note.className = "receipt-muted";
    note.textContent =
      "هذا الإيصال يؤكد استلام البلاغ إلكترونياً، ولا يعني صدور نتيجة بشأنه.";

    const printButton = document.createElement("button");
    printButton.id = "sh3-print-button";
    printButton.type = "button";
    printButton.textContent = "طباعة / حفظ الإيصال PDF";
    printButton.addEventListener("click", () => window.print());

    receipt.append(mark, title, intro, refLabel, ref, timeLabel, time, note, printButton);
    card.appendChild(receipt);
    addReceiptPrintStyles();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    statusBox.className = "";
    statusBox.textContent = "";

    if (form.elements.website && form.elements.website.value.trim() !== "") {
      showStatus("تعذر إرسال البلاغ.", "error");
      return;
    }

    if (Date.now() - lastSubmitAt < 15000) {
      showStatus("يرجى الانتظار قليلاً قبل إرسال بلاغ آخر.", "error");
      return;
    }

    const senderName = form.elements.sender_name.value.trim() || null;
    const senderEmail = form.elements.sender_email.value.trim();
    const subject = form.elements.subject.value.trim();
    const message = form.elements.message.value.trim();

    if (!senderEmail || !form.elements.sender_email.checkValidity()) {
      showStatus("يرجى إدخال بريد إلكتروني صحيح.", "error");
      form.elements.sender_email.focus();
      return;
    }

    if (!subject || !message) {
      showStatus("يرجى كتابة عنوان البلاغ وتفاصيله.", "error");
      return;
    }

    if (subject.length > 200 || message.length > 10000 ||
        (senderName && senderName.length > 100) || senderEmail.length > 254) {
      showStatus("تجاوز أحد الحقول الحد المسموح به.", "error");
      return;
    }

    button.disabled = true;
    button.textContent = "جارٍ إرسال البلاغ...";

    try {
      const { data, error } = await client.rpc("submit_inbox_report", {
        p_sender_name: senderName,
        p_sender_email: senderEmail,
        p_subject: subject,
        p_message: message
      });

      if (error) throw error;

      const result = Array.isArray(data) ? data[0] : data;
      if (!result || !result.reference_number || !result.received_at) {
        throw new Error("The receipt data was not returned by the server.");
      }

      lastSubmitAt = Date.now();
      showReceipt(result.reference_number, result.received_at);
    } catch (error) {
      console.error("SH3 inbox submission failed:", error);
      showStatus(
        "لم نتمكن من إرسال البلاغ حالياً. يرجى المحاولة لاحقاً.",
        "error"
      );
      button.disabled = false;
      button.textContent = "إرسال البلاغ";
    }
  });
})();
