// "Suggest a fact": visitors send a fact to the server. An admin reads it before it can appear as trivia.
addEventListener("DOMContentLoaded", async () => {
  const make = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    el.append(...kids);
    return el;
  };
  let bodies = [];
  try { bodies = await (await fetch("/api/bodies")).json(); } catch { /* the dialog still works for general facts */ }

  const select = make("select", { id: "suggestBody", name: "body" }, make("option", { value: "" }, "Anything about space"));
  for (const b of bodies) select.append(make("option", { value: b.id }, b.name));
  const text = make("textarea", { id: "suggestText", name: "text", rows: "4", maxlength: "300", required: "", minlength: "15",
    placeholder: "Share an interesting fact (15 to 300 characters)" });
  const trap = make("input", { name: "website", tabindex: "-1", autocomplete: "off", "aria-hidden": "true", class: "trap" }); // bots fill this, people never see it
  const status = make("p", { id: "suggestStatus", role: "status" });
  const send = make("button", { type: "submit", class: "primary" }, "Send");
  const cancel = make("button", { type: "button" }, "Cancel");
  const form = make("form", {},
    make("h2", {}, "Suggest a fact"),
    make("label", { for: "suggestBody" }, "About"), select,
    make("label", { for: "suggestText" }, "Your fact"), text, trap, status,
    make("div", { class: "actions" }, cancel, send));
  const dialog = make("dialog", { id: "suggestDialog", "aria-label": "Suggest a fact" }, form);
  document.body.append(dialog);

  document.getElementById("suggestButton").onclick = () => { status.textContent = ""; dialog.showModal(); text.focus(); };
  cancel.onclick = () => dialog.close();
  form.onsubmit = async (e) => {
    e.preventDefault();
    send.disabled = true;
    status.className = "";
    try {
      const res = await fetch("/api/suggestions", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ body: select.value || null, text: text.value, website: trap.value }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not send");
      status.textContent = "Thank you! We will read it before it goes live.";
      text.value = "";
      setTimeout(() => dialog.close(), 1800);
    } catch (err) {
      status.className = "error";
      status.textContent = err.message;
    } finally { send.disabled = false; }
  };
});
