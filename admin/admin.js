(() => {
  const S = window.SITE, T = window.I18N;
  const $ = s => document.querySelector(s);
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

  // [slot, name, original photo, words shown next to it on the website]
  const TOUR = [
    ["walk-1", T.s1_t[0], "images/umbrella-lounge.webp", T.s1_p[0]],
    ["walk-2", T.s2_t[0], "images/flower-ceiling.webp", T.s2_p[0]],
    ["walk-3", T.s3_t[0], "images/lounge.webp", T.s3_p[0]],
    ["walk-4", T.s4_t[0], "images/birthday-stage.webp", T.s4_p[0]],
    ["walk-5", T.s5_t[0], "images/movie-night.webp", T.s5_p[0]]
  ];
  const MESSAGES = {
    password: "That password is not correct.",
    locked: "Too many wrong tries. Please wait 15 minutes.",
    setup: "The password has not been set up yet. Please ask your website team.",
    signin: "Please sign in again.",
    size: "That photo is too large. Please pick another one.",
    type: "This file could not be read. Please pick a JPG or PNG photo.",
    storage: "Could not save. Please try again in a moment."
  };

  let list = { slots: {}, gallery: null };
  const address = src => /^https:/.test(src) ? src : "/" + src;
  const gallery = () => list.gallery || S.gallery;
  const titleOf = g => g.title || T[g.key]?.[0] || "Photo";

  function say(text, bad = false) {
    const box = $("#status");
    box.textContent = text; box.classList.toggle("bad", bad);
    clearTimeout(say.timer);
    if (text && !text.endsWith("…")) say.timer = setTimeout(() => { box.textContent = ""; }, 6000);
  }

  async function api(action, body, type = "application/json") {
    const response = await fetch("/api/admin" + (action ? "?action=" + action : ""), action ? {
      method: "POST", headers: { "X-Admin": "1", "Content-Type": type }, body
    } : {});
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || (response.status === 413 ? "size" : "storage"));
    return data;
  }

  function show(view) {
    $("#loading").hidden = true;
    $("#login").hidden = view !== "login";
    $("#panel").hidden = $("#signout").hidden = view !== "panel";
  }
  function fail(error) {
    const code = error.message;
    say(MESSAGES[code] || MESSAGES.storage, true);
    if (code === "signin") show("login");
  }

  // Phone photos are huge: shrink to at most 1600 px before uploading.
  async function shrink(file) {
    let picture;
    try { picture = await createImageBitmap(file, { imageOrientation: "from-image" }); }
    catch { throw new Error("type"); }
    const k = Math.min(1, 1600 / Math.max(picture.width, picture.height));
    const canvas = el("canvas", { width: Math.round(picture.width * k), height: Math.round(picture.height * k) });
    canvas.getContext("2d").drawImage(picture, 0, 0, canvas.width, canvas.height);
    const encode = type => new Promise(done => canvas.toBlob(done, type, 0.84));
    const webp = await encode("image/webp");
    return webp && webp.type === "image/webp" ? webp : encode("image/jpeg"); // some iPhones cannot make WebP
  }

  // One change at a time: optionally upload a photo, apply the change, save the list.
  async function change(edit, file) {
    document.body.classList.add("busy");
    try {
      let url;
      if (file) {
        say("Uploading photo…");
        const small = await shrink(file);
        url = (await api("upload", small, small.type)).url;
      }
      say("Saving…");
      const next = structuredClone(list);
      edit(next, url);
      list = await api("save", JSON.stringify(next));
      say("Saved ✓ It will show on the website in a few minutes.");
    } catch (error) { fail(error); }
    document.body.classList.remove("busy");
    render();
  }
  const editGallery = edit => (next, url) => { next.gallery = next.gallery || structuredClone(S.gallery); edit(next.gallery, url); };

  function picker(label, onFile) {
    const input = el("input", { type: "file", accept: "image/*", hidden: true });
    input.onchange = () => { if (input.files[0]) onFile(input.files[0]); input.value = ""; };
    const wrap = el("label", { className: "button", tabIndex: 0 }, label, input);
    wrap.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } };
    return wrap;
  }
  const button = (text, onclick, props = {}) => el("button", { type: "button", className: "plain", textContent: text, onclick, ...props });
  const seeIt = spot => el("a", { className: "see", href: "/?spot=" + spot, target: "_blank", rel: "noopener", textContent: "See it on the real website ↗" });

  /* ---------- The panel for one photo ---------- */
  const sheet = $("#sheet");
  let current = null;      // which photo the panel is showing: a tour slot, "tour-card" or a gallery number
  let changed = null;    // the photo to outline after saving
  const closeSheet = () => { current = null; if (sheet.open) sheet.close(); };
  $("#close").onclick = closeSheet;
  sheet.addEventListener("close", () => { current = null; });
  sheet.addEventListener("click", e => { if (e.target === sheet && e.clientY < sheet.getBoundingClientRect().top) closeSheet(); });

  // A change closes the panel first, so the progress message is visible.
  function apply(spot, edit, file) { closeSheet(); changed = spot; return change(edit, file); }

  function fillSheet() {
    if (current === null) return;
    const body = $("#sheetBody");
    if (typeof current === "string") {
      const i = TOUR.findIndex(t => t[0] === current), id = current;
      const [, name, original] = i < 0 ? [id, "Video cover", "images/storefront.webp"] : TOUR[i];
      $("#sheetTitle").textContent = name;
      $("#sheetPhoto").src = address(list.slots[id] || original);
      body.replaceChildren(
        picker("📷 Choose new photo", file => apply(id, (next, url) => { next.slots[id] = url; }, file)),
        ...(list.slots[id] ? [button("Go back to the original photo", () => apply(id, next => { delete next.slots[id]; }))] : []),
        el("p", { className: "note", textContent: i < 0 ? "This picture is behind the ▶ button for your Instagram video." : "Pick a photo of the same spot, because the words next to it stay the same." }),
        seeIt(id));
      return;
    }
    const i = current, items = gallery(), g = items[i];
    $("#sheetTitle").textContent = titleOf(g);
    $("#sheetPhoto").src = address(g.src);
    const name = el("input", { type: "text", value: titleOf(g), maxLength: 40 });
    name.onchange = () => change(editGallery(all => { all[i] = { src: all[i].src, title: name.value }; if (!name.value.trim()) all[i].key = g.key; }));
    // Moving keeps the panel open, so it can be tapped several times.
    const move = by => { current = changed = i + by; change(editGallery(all => { all.splice(i + by, 0, ...all.splice(i, 1)); })); };
    // Removing needs a second tap, so one slip of the thumb cannot delete a photo.
    const remove = button("Remove this photo", () => {
      if (remove.dataset.sure) return apply(null, editGallery(all => { all.splice(i, 1); }));
      remove.dataset.sure = "1"; remove.textContent = "Tap again to remove it";
    });
    body.replaceChildren(
      picker("📷 Choose new photo", file => apply(i, editGallery((all, url) => { all[i] = { ...all[i], src: url }; }), file)),
      el("label", {}, el("span", { textContent: "Name written on the photo" }), name),
      el("div", { className: "pair" },
        button("◀ Move left", () => move(-1), { disabled: i === 0 }),
        button("Move right ▶", () => move(1), { disabled: i === items.length - 1 })),
      el("p", { className: "note", textContent: `Photo ${i + 2} of ${items.length + 1} in the row` }),
      remove,
      seeIt("gallery-" + i));
  }
  function openSheet(spot) { current = spot; fillSheet(); sheet.showModal(); sheet.scrollTop = 0; }

  /* ---------- The small copy of the website ---------- */
  function photo(spot, src, label, extra = []) {
    const b = el("button", { type: "button", className: "photo" + (spot === changed ? " changed" : ""), onclick: () => openSheet(spot) },
      el("img", { src: address(src), alt: "", loading: "lazy" }), ...extra,
      el("span", { className: "edit", textContent: "✎ Change" }));
    b.setAttribute("aria-label", "Change photo: " + label);
    return b;
  }

  function render() {
    $("#tour").replaceChildren(...TOUR.map(([id, name, original, words], i) =>
      el("li", {},
        photo(id, list.slots[id] || original, name),
        el("div", {},
          el("h3", { textContent: name }),
          el("p", { textContent: words }),
          el("div", { className: "bars" }, ...TOUR.map((_, n) => el("i", { className: n <= i ? "done" : "" })))))));

    const strip = $("#gallery"), at = strip.scrollLeft;
    const cover = photo("tour-card", list.slots["tour-card"] || "images/storefront.webp", "Video cover",
      [el("span", { className: "play", textContent: "▶" }), el("span", { className: "title", textContent: "Instagram video" })]);
    cover.classList.add("tour-card");
    const input = el("input", { type: "file", accept: "image/*", hidden: true });
    input.onchange = () => {
      const file = input.files[0];
      if (file) { changed = gallery().length; change(editGallery((all, url) => { all.push({ src: url, title: "New photo" }); }), file); }
    };
    const add = el("label", { className: "add", tabIndex: 0 }, el("b", { textContent: "+" }), "Add a photo", input);
    add.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } };
    strip.replaceChildren(cover, ...gallery().map((g, i) =>
      photo(i, g.src, titleOf(g), [el("span", { className: "title", textContent: titleOf(g) })])), add);
    strip.scrollLeft = at;
    $("#restore").hidden = !list.gallery;
    fillSheet();
  }

  $("#restore").onclick = () => {
    const b = $("#restore");
    if (b.dataset.sure) { delete b.dataset.sure; b.textContent = "Bring back the original row"; changed = null; return change(next => { next.gallery = null; }); }
    b.dataset.sure = "1"; b.textContent = "Tap again: your changes to this row will be lost";
  };

  async function open() {
    try { list = await api(); render(); show("panel"); }
    catch (error) {
      show("login");
      if (error.message !== "signin") say(MESSAGES[error.message] || MESSAGES.storage, true);
    }
  }
  $("#login").onsubmit = async e => {
    e.preventDefault();
    const submit = $("#login button");
    submit.disabled = true; $("#loginError").textContent = "";
    try { await api("login", JSON.stringify({ password: $("#password").value })); $("#password").value = ""; say(""); await open(); }
    catch (error) { $("#loginError").textContent = MESSAGES[error.message] || MESSAGES.storage; }
    submit.disabled = false;
  };
  $("#show").onchange = e => { $("#password").type = e.target.checked ? "text" : "password"; };
  $("#signout").onclick = async () => { closeSheet(); await api("logout", "{}").catch(() => {}); say(""); show("login"); };
  open();
})();
