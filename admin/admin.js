(() => {
  const S = window.SITE, T = window.I18N;
  const $ = s => document.querySelector(s);
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

  const TOUR = [
    ["walk-1", T.s1_t[0], "images/umbrella-lounge.webp"],
    ["walk-2", T.s2_t[0], "images/flower-ceiling.webp"],
    ["walk-3", T.s3_t[0], "images/lounge.webp"],
    ["walk-4", T.s4_t[0], "images/birthday-stage.webp"],
    ["walk-5", "Projector (last stop)", "images/movie-night.webp"],
    ["tour-card", "Instagram video cover", "images/storefront.webp"]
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

  function picker(label, onFile, plain = false) {
    const input = el("input", { type: "file", accept: "image/*", hidden: true });
    input.onchange = () => { if (input.files[0]) onFile(input.files[0]); input.value = ""; };
    const wrap = el("label", { className: "button" + (plain ? " plain" : ""), tabIndex: 0 }, label, input);
    wrap.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } };
    return wrap;
  }
  const button = (text, onclick, props = {}) => el("button", { type: "button", className: "plain", textContent: text, onclick, ...props });

  function render() {
    $("#tour").replaceChildren(...TOUR.map(([id, name, original]) => {
      const mine = list.slots[id];
      const card = el("div", { className: "card" },
        el("img", { src: address(mine || original), alt: name }),
        el("h3", { textContent: name }),
        picker("Change photo", file => change((next, url) => { next.slots[id] = url; }, file)));
      if (mine) card.append(button("Use original", () => change(next => { delete next.slots[id]; })));
      return card;
    }));

    const items = gallery();
    $("#gallery").replaceChildren(...items.map((g, i) => {
      const name = el("input", { type: "text", value: titleOf(g), maxLength: 40, ariaLabel: "Photo name" });
      name.onchange = () => change(editGallery(all => { all[i] = { src: all[i].src, title: name.value }; if (!name.value.trim()) all[i].key = g.key; }));
      const move = by => change(editGallery(all => { all.splice(i + by, 0, ...all.splice(i, 1)); }));
      // Removing needs a second tap, so one slip of the thumb cannot delete a photo.
      const remove = button("Remove", () => {
        if (remove.dataset.sure) return change(editGallery(all => { all.splice(i, 1); }));
        remove.dataset.sure = "1"; remove.textContent = "Tap again to remove";
        setTimeout(() => { delete remove.dataset.sure; remove.textContent = "Remove"; }, 4000);
      });
      return el("div", { className: "card" },
        el("img", { src: address(g.src), alt: titleOf(g), loading: "lazy" }),
        name,
        picker("Change photo", file => change(editGallery((all, url) => { all[i] = { ...all[i], src: url }; }), file)),
        el("div", { className: "pair" },
          button("← Move", () => move(-1), { disabled: i === 0 }),
          button("Move →", () => move(1), { disabled: i === items.length - 1 })),
        remove);
    }));
    $("#restore").hidden = !list.gallery;
  }

  $("#add").onchange = e => {
    const file = e.target.files[0];
    if (file) change(editGallery((all, url) => { all.push({ src: url, title: "New photo" }); }), file);
    e.target.value = "";
  };
  $("#restore").onclick = () => {
    const b = $("#restore");
    if (b.dataset.sure) { delete b.dataset.sure; b.textContent = "Bring back the original gallery"; return change(next => { next.gallery = null; }); }
    b.dataset.sure = "1"; b.textContent = "Tap again: your gallery changes will be lost";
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
  $("#signout").onclick = async () => { await api("logout", "{}").catch(() => {}); say(""); show("login"); };
  open();
})();
