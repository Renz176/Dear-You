import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const config = window.DEAR_YOU_CONFIG || {};
const supabase = config.url && config.anonKey
  ? createClient(config.url, config.anonKey, {
      auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true },
    })
  : null;

const PAGE_SIZE = 12;
const categories = [
  "Confession", "Crush Confession", "Appreciation", "Compliment",
  "Friendship", "Questions", "Greetings", "Random Thoughts",
];
const noteColors = new Set(["rose", "lilac", "peach", "sage", "sky", "cream"]);
const noteFonts = new Set(["classic", "handwritten", "typewriter"]);
const noteAlignments = new Set(["left", "center", "right"]);
const noteDecorationGlyphs = new Map([
  ["heart", "♡"], ["flower", "🌸"], ["sparkle", "✨"], ["butterfly", "🦋"],
  ["envelope", "💌"], ["star", "⭐"], ["moon", "🌙"], ["sun", "☀️"],
  ["cloud", "☁️"], ["leaf", "🍃"], ["tulip", "🌷"], ["ribbon", "🎀"],
]);
const noteDecorations = new Set(["none", ...noteDecorationGlyphs.keys()]);
let currentPage = 0;
let wallChannel;
let adminChannel;
let toastTimer;
let adminUser = null;
const starterHugs = [
  ["For the days that feel too long", "For Your Heavy Days", "You don't have to solve everything today. Choose one small thing you can do, then let that be enough for now. A hard day is something you're going through; it doesn't define who you are."],
  ["A note for when you feel alone", "You Are Loved", "Even when the room is quiet and your phone is silent, your place in the world is real. There are people you have yet to meet who will be glad you are here. Until then, I hope this little note keeps you company."],
  ["You are allowed to begin again", "A Little Comfort", "A rough moment doesn't change the good things about you. Take a breath, get a little water, and start again from wherever you are. You don't need a perfect plan to take one gentle next step."],
  ["For the quiet doubters", "You're Enough", "You don't have to be the best, loudest, or most certain person in the room to belong there. Your way of noticing, caring, and trying matters. You are enough while you are still figuring things out."],
  ["A little room to breathe", "For Your Heavy Days", "If everything feels like too much, it's okay to pause. Pick the next kind thing you can do for yourself, even if it is small. You can take life one manageable piece at a time."],
  ["Someone is cheering for you", "Keep Going", "The effort no one sees still counts. Every time you try again, ask for help, or keep a promise to yourself, you are building confidence in yourself. I hope you give yourself credit for getting this far."],
  ["A future with room for surprises", "A Little Hope", "You don't have to know how everything will turn out. Plans can change, and good things can arrive from directions you didn't expect. For today, it's enough to stay curious about what comes next."],
  ["Just because you deserve kindness", "Just Because", "You don't need a special reason to deserve a kind word. So here's one: the world is better with your laugh, your ideas, and the way you see things. I hope something makes you smile today."],
  ["When you wish someone understood", "A Gentle Reminder", "It can feel frustrating when the words don't come out quite right. Your feelings still count, even if someone else doesn't understand them yet. Keep looking for people who listen with care."],
  ["For the person missing someone", "A Little Comfort", "Missing someone is one way love keeps showing up. You can carry the good memories and still make space for new moments. I hope you find a small comfort in something familiar today."],
  ["You don't have to earn your rest", "You're Enough", "Rest is part of being human, not a prize for finishing every task. Taking a break doesn't cancel your effort. I hope you let yourself put something down for a little while."],
  ["A reminder that you matter", "You Are Loved", "Your value isn't decided by how useful you were today or how many things you got done. You matter on the ordinary days, the messy days, and the days when all you managed was showing up."],
  ["For a day that didn't go to plan", "A Little Comfort", "Some days don't go to plan. You can feel disappointed and still treat yourself gently. Tomorrow is another page, and you don't need to write it all tonight."],
  ["Keep your own pace", "Keep Going", "Someone else's timeline cannot tell you what yours should be. Your progress can be quiet, uneven, and still real. Keep choosing the next step that feels right for you."],
];
let hugLetters = starterHugs.map(([title, category, content], index) => ({ id: `starter-${index}`, title, category, content, signature: "Someone who wishes you well", paper_style: "cream", font_style: "serif", decoration: { greeting: "Dear friend,", symbol: "♡" }, created_at: new Date(Date.now() - index * 3600000).toISOString(), starter: true }));
let activeHug = null;
let showOnlySavedHugs = false;

const $ = (selector) => document.querySelector(selector);
const messageForm = $("#messageForm");
const messageText = $("#messageText");
const messagesGrid = $("#messagesGrid");
const toastElement = $("#toast");

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;",
  })[character]);
}

function hugPaperClass(letter) { return `paper-${/^(classic|pink|lavender|cream|sticky|grid|lined|floral|minimal|parchment|baby-blue|mint|peach)$/.test(letter.paper_style) ? letter.paper_style : "cream"} font-${/^(handwritten|serif|rounded|sans)$/.test(letter.font_style) ? letter.font_style : "serif"}`; }
function hugLayoutClass(letter) { const alignment = /^(left|center|right)$/.test(letter.decoration?.alignment) ? letter.decoration.alignment : "left"; const size = /^(small|medium|large)$/.test(letter.decoration?.font_size) ? letter.decoration.font_size : "medium"; return `align-${alignment} text-${size}`; }
function hugDecor(letter) { return letter.decoration?.symbol && letter.decoration.symbol !== "none" ? letter.decoration.symbol : ""; }
function letterMarkup(letter) {
  const signature = letter.decoration?.include_signature === false ? "" : letter.signature || "Someone who wishes you well";
  return `<article class="hug-paper ${hugPaperClass(letter)} ${hugLayoutClass(letter)}"><div class="hug-paper-decoration" aria-hidden="true">${escapeHTML(hugDecor(letter))}</div><p class="hug-greeting">${escapeHTML(letter.decoration?.greeting || "Dear friend,")}</p><h3>${escapeHTML(letter.title)}</h3><div class="hug-letter-content">${escapeHTML(letter.content).replace(/\n/g, "<br>")}</div>${signature ? `<p class="hug-signature">${escapeHTML(signature)}</p>` : ""}</article>`;
}
function savedHugIds() { try { return JSON.parse(localStorage.getItem("dear-you-saved-hugs") || "[]"); } catch { return []; } }
function hugShareText(letter) { return `${letter.title}\n\n${letter.content}\n\n— ${letter.signature || "Someone who wishes you well"}\n\nA Letter Hug from Dear You`; }
function customizeHugForPrint(letter, sticky = false) {
  const selectedPaper = $("#hugPrintPaper")?.value || "auto";
  const selectedFont = $("#hugPrintFont")?.value || "auto";
  const selectedTextSize = $("#hugPrintTextSize")?.value || "auto";
  const includeDecoration = $("#hugPrintDecoration")?.checked !== false;
  const includeSignature = $("#hugPrintSignature")?.checked !== false;
  return {
    ...letter,
    paper_style: selectedPaper === "auto" ? (sticky ? "sticky" : letter.paper_style) : selectedPaper,
    font_style: selectedFont === "auto" ? letter.font_style : selectedFont,
    signature: includeSignature ? letter.signature : "",
    decoration: {
      ...(letter.decoration || {}),
      symbol: includeDecoration ? (letter.decoration?.symbol || "none") : "none",
      font_size: selectedTextSize === "auto" ? (letter.decoration?.font_size || "medium") : selectedTextSize,
      include_signature: includeSignature,
    },
  };
}
function printFontSize(letter, sticky, size) {
  const noteScale = size === "3in" ? 100 : size === "4in" ? 160 : 220;
  const base = letter.decoration?.font_size === "small" ? 14 : letter.decoration?.font_size === "large" ? 19 : 16;
  return sticky ? Math.max(8, Math.round((14 - Math.floor(letter.content.length / noteScale)) * (base / 16))) : base;
}
function updateHugPrintPreview(letter = activeHug, format = $("#hugPrintFormat")?.value || "letter") {
  if (!letter) return;
  const sticky = format === "sticky";
  const size = sticky ? ($("#hugStickySize")?.value || "3in") : ($("#hugPrintSize")?.value || "a4");
  const orientation = $("#hugPrintOrientation")?.value || "portrait";
  const preview = $("#hugPrintPreview");
  const printLetter = customizeHugForPrint(letter, sticky);
  preview.className = `hug-print-preview preview-${sticky ? "sticky" : "letter"} ${hugPaperClass(printLetter)} ${hugLayoutClass(printLetter)}`;
  preview.dataset.size = size;
  preview.dataset.orientation = orientation;
  preview.innerHTML = letterMarkup(printLetter);
  preview.style.setProperty("--hug-print-font", `${printFontSize(printLetter, sticky, size)}px`);
  const orientationControl = $("#hugPrintOrientation");
  orientationControl.disabled = sticky;
  $("#hugPrintLetterSizeControl").hidden = sticky;
  $("#hugPrintStickySizeControl").hidden = !sticky;
  $("#hugPrintOrientationControl").hidden = sticky;
  $("#printHugChoice").textContent = `PRINT ${sticky ? "STICKY NOTE" : "LETTER"}`;
  $("#hugPrintPreviewSize").textContent = sticky
    ? `${size.replace("in", "")} × ${size.replace("in", "")} inches · Square`
    : `${size === "a4" ? "A4" : "US Letter"} · ${orientation[0].toUpperCase()}${orientation.slice(1)}`;
}
function printHug(letter, sticky = false) {
  const root = $("#hugPrint");
  const selectedSize = $(sticky ? "#hugStickySize" : "#hugPrintSize")?.value || (sticky ? "3in" : "a4");
  const size = sticky ? (/^(3in|4in|5in)$/.test(selectedSize) ? selectedSize : "3in") : (/^(a4|letter)$/.test(selectedSize) ? selectedSize : "a4");
  const orientation = $("#hugPrintOrientation")?.value || "portrait";
  const printLetter = customizeHugForPrint(letter, sticky);
  root.className = `hug-print ${sticky ? "print-sticky" : "print-letter"} ${hugPaperClass(printLetter)}`;
  root.dataset.size = sticky ? size : "letter";
  root.dataset.orientation = orientation;
  root.style.setProperty("--hug-print-font", `${printFontSize(printLetter, sticky, size)}px`);
  root.innerHTML = letterMarkup(printLetter);
  root.hidden = false;
  document.body.classList.add("printing-hug");
  const printStyle = document.createElement("style");
  printStyle.id = "activeHugPrintStyle";
  const pageSize = { "3in": "3in 3in", "4in": "4in 4in", "5in": "5in 5in", a4: `A4 ${orientation}`, letter: `Letter ${orientation}` }[size];
  printStyle.textContent = `@page { size: ${pageSize}; margin: ${sticky ? "0.12in" : "0.55in"}; }`;
  document.head.append(printStyle);
  window.addEventListener("afterprint", () => { document.body.classList.remove("printing-hug"); root.hidden = true; root.replaceChildren(); root.style.removeProperty("--hug-print-font"); printStyle.remove(); }, { once: true });
  window.print();
}
function renderHugGrid() {
  const search = $("#hugSearch").value.trim().toLocaleLowerCase();
  const category = $("#hugCategory").value;
  const saved = savedHugIds();
  const rows = hugLetters.filter((letter) => (!showOnlySavedHugs || saved.includes(letter.id)) && (category === "all" || letter.category === category) && (!search || `${letter.title} ${letter.content} ${letter.category} ${letter.signature || ""}`.toLocaleLowerCase().includes(search)));
  const featured = hugLetters.find((letter) => letter.is_featured);
  const featuredRoot = $("#hugFeatured");
  featuredRoot.hidden = showOnlySavedHugs || !featured;
  featuredRoot.innerHTML = featured ? `<p class="eyebrow">FEATURED LETTER</p>${letterMarkup(featured)}<button class="outline-btn" type="button" data-featured-open="${escapeHTML(featured.id)}">OPEN FEATURED LETTER</button>` : "";
  $("#showSavedHugs").textContent = showOnlySavedHugs ? "ALL LETTERS" : "SAVED LETTERS";
  $("#hugGrid").innerHTML = rows.length ? rows.map((letter) => `<article class="hug-grid-card ${hugPaperClass(letter)}"><span class="hug-card-theme">${escapeHTML(letter.category)}</span><h4>${escapeHTML(letter.title)}</h4><p>${escapeHTML(letter.content.slice(0, 145))}${letter.content.length > 145 ? "…" : ""}</p><div class="hug-card-actions"><button type="button" data-hug-open="${escapeHTML(letter.id)}">OPEN</button><button type="button" data-hug-save="${escapeHTML(letter.id)}">${saved.includes(letter.id) ? "SAVED ♥" : "SAVE ♡"}</button><button type="button" data-hug-print="${escapeHTML(letter.id)}">PRINT</button></div></article>`).join("") : `<div class="empty-state"><h3>${showOnlySavedHugs ? "No saved letters yet" : "No letters found"}</h3><p>Try another search or theme.</p></div>`;
}
function revealHug(letter) {
  activeHug = letter;
  const saved = savedHugIds().includes(letter.id);
  $("#hugReveal").innerHTML = `
    <div class="hug-open-envelope" aria-hidden="true">✉</div>
    <p class="eyebrow">THIS LETTER FOUND YOU FOR A REASON</p>
    ${letterMarkup(letter)}
    <div class="hug-reveal-actions">
      <button class="outline-btn" id="anotherHug" type="button">GIVE ME ANOTHER LETTER</button>
      <button class="outline-btn" id="saveActiveHug" type="button">${saved ? "SAVED ♥" : "SAVE THIS LETTER ♡"}</button>
      <button class="outline-btn" id="shareActiveHug" type="button">SHARE</button>
    </div>
    <section class="hug-print-customizer" id="hugPrintCustomizer" aria-labelledby="hugPrintHeading">
      <div class="hug-print-heading"><div><p class="eyebrow">MAKE IT YOURS</p><h3 id="hugPrintHeading">Customize your print</h3></div>
        <label>PRINT FORMAT <select id="hugPrintFormat"><option value="letter">Letter</option><option value="sticky">Sticky note</option></select></label>
      </div>
      <div class="hug-print-options">
        <label>PAPER STYLE <select id="hugPrintPaper"><option value="auto">Match format</option><option value="classic">White</option><option value="cream">Cream</option><option value="pink">Soft pink</option><option value="lavender">Lavender</option><option value="baby-blue">Baby blue</option><option value="mint">Mint green</option><option value="peach">Peach</option><option value="sticky">Butter yellow</option><option value="grid">Notebook grid</option><option value="lined">Lined notebook</option><option value="floral">Floral</option><option value="minimal">Minimalist</option><option value="parchment">Vintage parchment</option></select></label>
        <label>TYPE STYLE <select id="hugPrintFont"><option value="auto">Original style</option><option value="handwritten">Handwritten</option><option value="serif">Elegant serif</option><option value="rounded">Soft rounded</option><option value="sans">Minimal sans-serif</option></select></label>
        <label>TEXT SIZE <select id="hugPrintTextSize"><option value="auto">Original size</option><option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option></select></label>
        <label id="hugPrintLetterSizeControl">LETTER SIZE <select id="hugPrintSize"><option value="a4">A4</option><option value="letter">US Letter</option></select></label>
        <label id="hugPrintStickySizeControl" hidden>STICKY NOTE SIZE <select id="hugStickySize"><option value="3in">3 × 3 in</option><option value="4in">4 × 4 in</option><option value="5in">5 × 5 in</option></select></label>
        <label id="hugPrintOrientationControl">ORIENTATION <select id="hugPrintOrientation"><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></label>
        <label class="hug-print-check"><input id="hugPrintDecoration" type="checkbox" checked> Include decoration</label>
        <label class="hug-print-check"><input id="hugPrintSignature" type="checkbox" checked> Include signature</label>
      </div>
      <div class="hug-print-preview-heading"><span>LIVE PREVIEW</span><span id="hugPrintPreviewSize">A4 · Portrait</span></div>
      <div id="hugPrintPreview" class="hug-print-preview" aria-live="polite"></div>
      <div class="hug-print-buttons"><button class="primary-btn" id="printHugChoice" type="button">PRINT LETTER</button></div>
    </section>`;
  $("#hugReveal").hidden = false;
  updateHugPrintPreview(letter);
  $("#hugReveal").scrollIntoView({ behavior: "smooth", block: "center" });
}
async function loadApprovedHugs() {
  if (supabase) {
    const { data, error } = await supabase.from("letter_hugs").select("id,title,content,category,paper_style,font_style,decoration,signature,created_at,is_featured").eq("status", "approved").order("is_featured", { ascending: false }).order("created_at", { ascending: false }).limit(100);
    if (error) { console.warn("Approved Letter Hugs could not load:", error); showToast("Community letters couldn't load, but you can still read the comforting notes.", "error"); }
    else if (data) hugLetters = [...data, ...starterHugs.map(([title, category, content], index) => ({ id: `starter-${index}`, title, category, content, signature: "Someone who wishes you well", paper_style: "cream", font_style: "serif", decoration: { greeting: "Dear friend,", symbol: "♡" }, created_at: new Date(Date.now() - index * 3600000).toISOString(), starter: true }))];
  }
  renderHugGrid();
}

function showToast(message, type = "success") {
  toastElement.textContent = message;
  toastElement.dataset.type = type;
  toastElement.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastElement.classList.remove("visible"), 4400);
}

function setLoading(button, loading, text) {
  button.disabled = loading;
  button.classList.toggle("is-loading", loading);
  if (!button.dataset.defaultLabel) button.dataset.defaultLabel = button.innerHTML;
  button.innerHTML = loading ? `<span class="button-spinner" aria-hidden="true"></span>${text}` : button.dataset.defaultLabel;
}

function showEmpty(container, title, description) {
  container.innerHTML = `<div class="empty-state"><span>✳</span><h3>${escapeHTML(title)}</h3><p>${escapeHTML(description)}</p></div>`;
}

function getNoteColor(message) {
  return noteColors.has(message?.note_color) ? message.note_color : "rose";
}

function getNoteFont(message) {
  return noteFonts.has(message?.note_font) ? message.note_font : "classic";
}

function getNoteAlignment(message) {
  return noteAlignments.has(message?.note_alignment) ? message.note_alignment : "left";
}

function getNoteDecoration(message) {
  return noteDecorations.has(message?.note_decoration) ? message.note_decoration : "none";
}

function renderNoteDecoration(message) {
  const glyph = noteDecorationGlyphs.get(getNoteDecoration(message));
  return glyph ? `<span class="note-decoration" aria-hidden="true">${escapeHTML(glyph)}</span>` : "";
}

function updateWritingStats() {
  const text = messageText.value;
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
  $("#charCount").textContent = text.length.toLocaleString();
  $("#wordCount").textContent = `${wordCount} ${wordCount === 1 ? "word" : "words"}`;
  $("#charCount").parentElement.classList.toggle("near-limit", text.length >= 450);
}

function renderMessageCard(message, admin = false) {
  const date = new Date(message.created_at);
  const dateText = Number.isNaN(date.getTime()) ? "Recently" : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  const noteColor = getNoteColor(message);
  const noteFont = getNoteFont(message);
  const noteAlignment = getNoteAlignment(message);
  const noteDecoration = getNoteDecoration(message);
  const textActions = `<button type="button" data-copy-message>COPY TEXT</button>
        <button type="button" data-print-message>PRINT</button>`;
  const actions = admin
    ? `<div class="note-actions">${message.status !== "approved" ? `<button type="button" data-action="approve" data-id="${escapeHTML(message.id)}">APPROVE ✓</button>` : ""}
        ${message.status !== "rejected" ? `<button type="button" data-action="reject" data-id="${escapeHTML(message.id)}">REJECT ×</button>` : ""}
        <button type="button" data-action="delete" data-id="${escapeHTML(message.id)}">DELETE</button>${textActions}</div>`
    : `<div class="note-actions">${textActions}<button type="button" data-report="${escapeHTML(message.id)}">REPORT MESSAGE ⚑</button></div>`;
  const body = message.message || "";
  return `<article class="note-card message-card note-color-${noteColor} note-font-${noteFont} note-align-${noteAlignment}${noteDecoration === "none" ? "" : " has-decoration"}">
    <div class="note-meta"><span><span class="anonymous-avatar" aria-hidden="true">D.</span> ${escapeHTML(message.category || "A thought")}</span><time>${escapeHTML(dateText)}</time></div>
    ${renderNoteDecoration(message)}
    ${message.status ? `<span class="status-pill status-${escapeHTML(message.status)}">${escapeHTML(message.status)}</span>` : ""}
    ${message.reason ? `<p class="report-reason">Report reason: ${escapeHTML(message.reason)}</p>` : ""}
    <p class="note-text">${escapeHTML(body)}</p>${message.report_count ? `<p class="report-count">${Number(message.report_count)} report(s)</p>` : ""}
    ${actions}
  </article>`;
}

function buildWallQuery(from = currentPage * PAGE_SIZE, to = from + PAGE_SIZE - 1) {
  const category = $("#filterCategory").value;
  const search = $("#searchMessages").value.trim();
  let query = supabase.from("messages")
    .select("id,message,category,note_color,note_font,note_alignment,note_decoration,created_at", { count: "exact" })
    .eq("status", "approved")
    .order("created_at", { ascending: false })
    .range(from, to);
  if (category !== "all") query = query.eq("category", category);
  if (search) query = query.ilike("message", `%${search.replace(/[%_]/g, "\\$&")}%`);
  return query;
}

async function fetchAllWallMessages() {
  const batchSize = 500;
  const messages = [];
  for (let offset = 0; ; offset += batchSize) {
    const { data, error } = await buildWallQuery(offset, offset + batchSize - 1);
    if (error) throw error;
    messages.push(...(data || []));
    if (!data || data.length < batchSize) return messages;
  }
}

function messageExportText(messages) {
  return messages.map((message, index) => {
    const date = new Date(message.created_at);
    const dateText = Number.isNaN(date.getTime()) ? "Recently" : date.toLocaleString();
    return `${index + 1}. ${message.category || "A thought"} (${getNoteColor(message)}, ${getNoteFont(message)}, ${getNoteAlignment(message)} aligned, ${getNoteDecoration(message)} decoration) - ${dateText}\n${message.message}`;
  }).join("\n\n");
}

async function exportWallMessages(print = false) {
  if (!supabase) return showToast("Connect Supabase before exporting messages.", "error");
  const button = print ? $("#printAllMessages") : $("#exportMessagesTxt");
  setLoading(button, true, print ? "PREPARING PRINT..." : "PREPARING TXT...");
  try {
    const messages = await fetchAllWallMessages();
    if (!messages.length) {
      showToast("There are no approved messages to export.", "error");
      return;
    }
    const text = messageExportText(messages);
    if (print) {
      const printCollection = $("#printCollection");
      printCollection.innerHTML = `<h1>Dear You</h1><p class="print-subtitle">${messages.length} community ${messages.length === 1 ? "message" : "messages"}</p>${messages.map((message) => {
        const date = new Date(message.created_at);
        const dateText = Number.isNaN(date.getTime()) ? "Recently" : date.toLocaleString();
        const decoration = getNoteDecoration(message);
        return `<article class="print-message note-color-${getNoteColor(message)} note-font-${getNoteFont(message)} note-align-${getNoteAlignment(message)}${decoration === "none" ? "" : " has-decoration"}"><p class="print-meta">${escapeHTML(message.category || "A thought")} · ${getNoteColor(message)} · ${escapeHTML(dateText)}</p>${renderNoteDecoration(message)}<p class="note-text">${escapeHTML(message.message)}</p></article>`;
      }).join("")}`;
      printCollection.hidden = false;
      document.body.classList.add("printing-all");
      window.addEventListener("afterprint", () => {
        document.body.classList.remove("printing-all");
        printCollection.hidden = true;
        printCollection.replaceChildren();
      }, { once: true });
      window.print();
    } else {
      const file = new Blob(["\uFEFF", text], { type: "text/plain;charset=utf-8" });
      const downloadUrl = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = "dear-you-messages.txt";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
      showToast(`${messages.length} messages exported as TXT.`);
    }
  } catch (error) {
    console.error("Could not export messages:", error);
    showToast("Messages could not be exported. Please try again.", "error");
  } finally {
    setLoading(button, false);
  }
}

async function loadWall() {
  if (!supabase) {
    showEmpty(messagesGrid, "Connect your Supabase project", "Add your project URL and publishable key in supabase/supabase-config.js to load the message wall.");
    $("#approvedCount").textContent = "—";
    $("#wallCount").textContent = "—";
    return;
  }
  messagesGrid.setAttribute("aria-busy", "true");
  try {
    const [{ data, error, count }, { count: total, error: countError }] = await Promise.all([
      buildWallQuery(),
      supabase.from("messages").select("id", { count: "exact", head: true }).eq("status", "approved"),
    ]);
    if (error) throw error;
    if (countError) throw countError;
    $("#approvedCount").textContent = Number(total || 0).toLocaleString();
    $("#wallCount").textContent = Number(count || 0).toLocaleString();
    $("#pageLabel").textContent = `Page ${currentPage + 1}`;
    $("#previousPage").disabled = currentPage === 0;
    $("#nextPage").disabled = (currentPage + 1) * PAGE_SIZE >= (count || 0);
    if (!data?.length) {
      showEmpty(messagesGrid, "Nothing here. Yet.", "Approved messages will find their way here. Share a thought to start.");
    } else {
      messagesGrid.innerHTML = data.map((message) => renderMessageCard(message)).join("");
    }
  } catch (error) {
    console.error("Could not load approved messages:", error);
    showEmpty(messagesGrid, "Messages could not load", "Check your connection and Supabase setup, then try refreshing.");
    showToast("Could not load the message wall. Please try again.", "error");
  } finally {
    messagesGrid.removeAttribute("aria-busy");
  }
}

async function loadFeatured(random = false) {
  if (!supabase) {
    showToast("Add your Supabase project URL and publishable key first.", "error");
    return;
  }
  const button = random ? $("#randomMessage") : $("#featuredMessage");
  setLoading(button, true, "FINDING A MESSAGE...");
  try {
    const { count, error: countError } = await supabase.from("messages")
      .select("id", { count: "exact", head: true }).eq("status", "approved");
    if (countError) throw countError;
    if (!count) {
      $("#featuredCard").hidden = false;
      $("#featuredCard").innerHTML = "<p>No approved messages to feature just yet.</p>";
      return;
    }
    let index;
    if (random) {
      index = Math.floor(Math.random() * count);
    } else {
      const dayNumber = Math.floor(Date.now() / 86400000);
      index = dayNumber % count;
    }
    const { data, error } = await supabase.from("messages")
      .select("id,message,category,note_color,note_font,note_alignment,note_decoration,created_at").eq("status", "approved")
      .order("created_at", { ascending: false }).range(index, index).maybeSingle();
    if (error) throw error;
    if (!data) throw new Error("The featured message is not available.");
    const card = $("#featuredCard");
    card.hidden = false;
    card.innerHTML = `<p class="eyebrow">${random ? "A RANDOM THOUGHT" : "TODAY'S FEATURED MESSAGE"}</p>${renderMessageCard(data)}`;
  } catch (error) {
    console.error("Could not load a featured message:", error);
    showToast("Could not load a featured message. Please try again.", "error");
  } finally {
    setLoading(button, false);
  }
}

function celebrate() {
  const colors = ["#8ff5e7", "#b8a5ff", "#ff9ed2", "#ffe16b"];
  const confetti = $("#confetti");
  confetti.innerHTML = Array.from({ length: 28 }, (_, index) =>
    `<i style="--i:${index};--confetti-color:${colors[index % colors.length]}"></i>`).join("");
  confetti.classList.remove("active");
  requestAnimationFrame(() => confetti.classList.add("active"));
  setTimeout(() => { confetti.classList.remove("active"); confetti.replaceChildren(); }, 1800);
}

messageText.addEventListener("input", updateWritingStats);
messageForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!supabase) {
    showToast("This site is not connected to Supabase yet. Please try again later.", "error");
    return;
  }
  const message = messageText.value.trim();
  const category = $("#messageCategory").value;
  const noteColor = messageForm.elements.noteColor.value;
  const noteFont = messageForm.elements.noteFont.value;
  const noteAlignment = messageForm.elements.noteAlignment.value;
  const noteDecoration = messageForm.elements.noteDecoration.value;
  const trap = $("#website").value;
  if (trap) return;
  if (message.length < 2 || message.length > 500 || !categories.includes(category)
    || !noteColors.has(noteColor) || !noteFonts.has(noteFont) || !noteAlignments.has(noteAlignment)
    || !noteDecorations.has(noteDecoration)) {
    showToast("Please check your message and note customization choices.", "error");
    return;
  }
  const button = $("#submitMessage");
  setLoading(button, true, "SENDING...");
  try {
    const { error } = await supabase.functions.invoke("message-gateway", {
      body: { action: "submit", message, category, noteColor, noteFont, noteAlignment, noteDecoration },
    });
    if (error) {
      const detail = error.context?.json ? await error.context.json().catch(() => null) : null;
      throw new Error(detail?.error || error.message || "Submission failed.");
    }
    messageForm.reset();
    updateWritingStats();
    showToast("Your message has been sent anonymously. Thank you for sharing your thoughts with Dear You.");
    celebrate();
  } catch (error) {
    console.error("Message submission failed:", error);
    showToast(error.message || "Your message could not be sent. Please try again.", "error");
  } finally {
    setLoading(button, false);
  }
});

$("#searchMessages").addEventListener("input", () => {
  clearTimeout($("#searchMessages").searchTimer);
  $("#searchMessages").searchTimer = setTimeout(() => { currentPage = 0; loadWall(); }, 250);
});
$("#filterCategory").addEventListener("change", () => { currentPage = 0; loadWall(); });
$("#refreshWall").addEventListener("click", loadWall);
$("#printAllMessages").addEventListener("click", () => exportWallMessages(true));
$("#exportMessagesTxt").addEventListener("click", () => exportWallMessages(false));
$("#previousPage").addEventListener("click", () => { if (currentPage > 0) { currentPage--; loadWall(); } });
$("#nextPage").addEventListener("click", () => { currentPage++; loadWall(); });
$("#featuredMessage").addEventListener("click", () => loadFeatured(false));
$("#randomMessage").addEventListener("click", () => loadFeatured(true));

document.addEventListener("click", async (event) => {
  const copyButton = event.target.closest("[data-copy-message]");
  if (copyButton) {
    const text = copyButton.closest(".note-card")?.querySelector(".note-text")?.textContent?.trim();
    if (!text) return showToast("There is no message text to copy.", "error");
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const helper = document.createElement("textarea");
        helper.value = text;
        helper.setAttribute("readonly", "");
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.append(helper);
        helper.select();
        const copied = document.execCommand("copy");
        helper.remove();
        if (!copied) throw new Error("Copy is not available in this browser.");
      }
      showToast("Message copied.");
    } catch (error) {
      console.error("Could not copy message:", error);
      showToast("Could not copy the message. Try selecting its text instead.", "error");
    }
    return;
  }

  const printButton = event.target.closest("[data-print-message]");
  if (printButton) {
    const card = printButton.closest(".note-card");
    if (!card) return;
    document.querySelectorAll(".print-target").forEach((target) => target.classList.remove("print-target"));
    card.classList.add("print-target");
    document.body.classList.add("printing-message");
    window.addEventListener("afterprint", () => {
      card.classList.remove("print-target");
      document.body.classList.remove("printing-message");
    }, { once: true });
    window.print();
    return;
  }

  const reportButton = event.target.closest("[data-report]");
  if (!reportButton) return;
  $("#reportMessageId").value = reportButton.dataset.report;
  $("#reportDialog").showModal();
});
$("#cancelReport").addEventListener("click", () => $("#reportDialog").close());
$("#reportForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!supabase) return showToast("Reports are temporarily unavailable.", "error");
  const submitButton = $("#reportForm button[type=submit]");
  setLoading(submitButton, true, "SENDING...");
  try {
    const { error } = await supabase.functions.invoke("message-gateway", {
      body: {
        action: "report",
        messageId: $("#reportMessageId").value,
        reason: $("#reportReason").value,
      },
    });
    if (error) {
      const detail = error.context?.json ? await error.context.json().catch(() => null) : null;
      throw new Error(detail?.error || error.message || "Report failed.");
    }
    $("#reportDialog").close();
    showToast("Thank you. The report has been sent to the moderation team.");
  } catch (error) {
    console.error("Report submission failed:", error);
    showToast(error.message || "Your report could not be sent. Please try again.", "error");
  } finally {
    setLoading(submitButton, false);
  }
});

function setAdminVisible(user) {
  adminUser = user;
  $("#adminLoginForm").hidden = Boolean(user);
  $("#adminDashboard").hidden = !user;
  if (user) {
    $("#adminIdentity").textContent = `Signed in as ${user.email}`;
    loadAdminDashboard();
  }
}

function subscribeAdminRealtime() {
  if (!supabase || adminChannel) return;
  adminChannel = supabase.channel("admin-moderation-updates")
    .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, loadAdminDashboard)
    .on("postgres_changes", { event: "*", schema: "public", table: "reports" }, loadAdminDashboard)
    .on("postgres_changes", { event: "*", schema: "public", table: "letter_hugs" }, loadAdminDashboard)
    .subscribe();
}

async function verifyAdmin(user) {
  const { data, error } = await supabase.from("admin_profiles")
    .select("role").eq("id", user.id).maybeSingle();
  if (error) throw error;
  if (!data || data.role !== "admin") {
    await supabase.auth.signOut();
    throw new Error("This account is not authorized to use the administrator dashboard.");
  }
  setAdminVisible(user);
  subscribeAdminRealtime();
}

$("#adminLoginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!supabase) return showToast("Connect the Supabase project before signing in.", "error");
  const button = event.currentTarget.querySelector("button[type=submit]");
  setLoading(button, true, "SIGNING IN...");
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: $("#adminEmail").value.trim(),
      password: $("#adminPassword").value,
    });
    if (error) throw error;
    await verifyAdmin(data.user);
    showToast("Signed in to the moderation dashboard.");
  } catch (error) {
    console.error("Administrator sign-in failed:", error);
    showToast(error.message || "Sign-in failed. Check your credentials and administrator access.", "error");
  } finally {
    setLoading(button, false);
  }
});

$("#adminSignOut").addEventListener("click", async () => {
  const { error } = await supabase.auth.signOut();
  if (error) {
    console.error("Administrator sign-out failed:", error);
    showToast("Could not sign out. Please try again.", "error");
    return;
  }
  setAdminVisible(null);
  showToast("You have signed out.");
});

async function loadAdminDashboard() {
  if (!supabase || !adminUser) return;
  const grid = $("#adminGrid");
  grid.setAttribute("aria-busy", "true");
  try {
    const counts = await Promise.all(["pending", "approved", "rejected"].map((status) =>
      supabase.from("messages").select("id", { count: "exact", head: true }).eq("status", status)));
    counts.forEach(({ error }) => { if (error) throw error; });
    const { count: reports, error: reportError } = await supabase.from("reports")
      .select("id", { count: "exact", head: true }).eq("status", "pending");
    if (reportError) throw reportError;
    $("#analytics").innerHTML = [
      ["Total", counts.reduce((total, item) => total + (item.count || 0), 0)],
      ["Pending", counts[0].count], ["Approved", counts[1].count],
      ["Rejected", counts[2].count], ["Reports", reports],
    ].map(([label, count]) => `<div class="metric"><span>${escapeHTML(label)}</span><strong>${Number(count || 0).toLocaleString()}</strong></div>`).join("");
    await loadAdminQueue();
  } catch (error) {
    console.error("Could not load administrator data:", error);
    showEmpty(grid, "Dashboard could not load", "Check your administrator permissions and try refreshing.");
    showToast("Could not load moderation data.", "error");
  } finally {
    grid.removeAttribute("aria-busy");
  }
}

async function loadAdminQueue() {
  if (!adminUser) return;
  const status = $("#adminQueue").value;
  const category = $("#adminCategory").value;
  const search = $("#adminSearch").value.trim();
  const grid = $("#adminGrid");
  try {
    if (status.startsWith("letters-")) {
      const letterStatus = status.slice("letters-".length);
      let letterQuery = supabase.from("letter_hugs").select("id,title,content,category,paper_style,font_style,decoration,signature,created_at,status,is_featured").eq("status", letterStatus).order("created_at", { ascending: false }).limit(100);
      if (category !== "all") letterQuery = letterQuery.eq("category", category);
      const { data: letterRows, error: letterError } = await letterQuery;
      if (letterError) throw letterError;
      const filteredLetters = (letterRows || []).filter((letter) => !search || `${letter.title} ${letter.content}`.toLocaleLowerCase().includes(search.toLocaleLowerCase()));
      if (!filteredLetters.length) return showEmpty(grid, "No matching letters", `There are no ${letterStatus} Letter Hugs matching these filters.`);
      grid.innerHTML = filteredLetters.map((letter) => `<article class="hug-admin-card">${letterMarkup(letter)}<div class="note-actions"><button type="button" data-letter-action="approve" data-id="${escapeHTML(letter.id)}">APPROVE</button><button type="button" data-letter-action="reject" data-id="${escapeHTML(letter.id)}">REJECT</button>${letter.status === "approved" ? `<button type="button" data-letter-action="feature" data-id="${escapeHTML(letter.id)}">${letter.is_featured ? "UNFEATURE" : "FEATURE"}</button>` : ""}<button type="button" data-letter-action="delete" data-id="${escapeHTML(letter.id)}">DELETE</button></div></article>`).join("");
      return;
    }
    if (status === "reports") {
      let reportQuery = supabase.from("reports")
        .select("id,message_id,reason,created_at,status")
        .eq("status", "pending").order("created_at", { ascending: false }).limit(80);
      const { data: reportRows, error } = await reportQuery;
      if (error) throw error;
      if (!reportRows?.length) return showEmpty(grid, "No pending reports", "Reports submitted by the community will appear here.");
      const ids = [...new Set(reportRows.map((report) => report.message_id))];
      const { data: messages, error: messageError } = await supabase.from("messages")
        .select("id,message,category,note_color,note_font,note_alignment,note_decoration,created_at,status,report_count").in("id", ids);
      if (messageError) throw messageError;
      const byId = new Map((messages || []).map((message) => [message.id, message]));
      const rows = reportRows.map((report) => ({
        ...report,
        message: byId.get(report.message_id)?.message || "[Message has been deleted]",
        category: byId.get(report.message_id)?.category || "Unavailable",
        note_color: byId.get(report.message_id)?.note_color || "rose",
        note_font: byId.get(report.message_id)?.note_font || "classic",
        note_alignment: byId.get(report.message_id)?.note_alignment || "left",
        note_decoration: byId.get(report.message_id)?.note_decoration || "none",
      })).filter((report) =>
        (category === "all" || report.category === category)
        && (!search || `${report.reason} ${report.message}`.toLocaleLowerCase().includes(search.toLocaleLowerCase())));
      if (!rows.length) return showEmpty(grid, "No matching reports", "Try changing the search or category filter.");
      grid.innerHTML = rows.map((report) => `<article class="note-card message-card note-color-${getNoteColor(report)} note-font-${getNoteFont(report)} note-align-${getNoteAlignment(report)}${getNoteDecoration(report) === "none" ? "" : " has-decoration"}">
        <div class="note-meta"><span>COMMUNITY REPORT</span><time>${escapeHTML(new Date(report.created_at).toLocaleString())}</time></div>
        ${renderNoteDecoration(report)}
        <p class="report-reason">Reason: ${escapeHTML(report.reason || "Not specified")}</p>
        <p class="note-text">${escapeHTML(report.message)}</p>
        <div class="note-actions"><button type="button" data-action="review-report" data-id="${escapeHTML(report.id)}">MARK REVIEWED ✓</button>
        <button type="button" data-action="reject" data-id="${escapeHTML(report.message_id)}">REJECT MESSAGE ×</button>
        <button type="button" data-action="delete" data-id="${escapeHTML(report.message_id)}">DELETE MESSAGE</button></div>
      </article>`).join("");
      return;
    }
    let query = supabase.from("messages")
      .select("id,message,category,note_color,note_font,note_alignment,note_decoration,created_at,status,report_count")
      .eq("status", status).order("created_at", { ascending: false }).limit(100);
    if (category !== "all") query = query.eq("category", category);
    if (search) query = query.ilike("message", `%${search.replace(/[%_]/g, "\\$&")}%`);
    const { data, error } = await query;
    if (error) throw error;
    if (!data?.length) return showEmpty(grid, "Queue is clear", `There are no ${status} messages matching these filters.`);
    grid.innerHTML = data.map((message) => renderMessageCard(message, true)).join("");
  } catch (error) {
    console.error("Could not load moderation queue:", error);
    showEmpty(grid, "Queue could not load", "Check your administrator permissions and try again.");
    showToast("Could not load moderation queue.", "error");
  }
}

$("#openHug").addEventListener("click", () => {
  if (!hugLetters.length) return showToast("No letters are available right now. Please try again soon.", "error");
  let seen = [];
  try { seen = JSON.parse(sessionStorage.getItem("dear-you-hugs-seen") || "[]"); } catch { seen = []; }
  let options = hugLetters.filter((letter) => !seen.includes(letter.id));
  if (!options.length) { options = hugLetters; seen = []; }
  const letter = options[Math.floor(Math.random() * options.length)];
  seen.push(letter.id);
  try { sessionStorage.setItem("dear-you-hugs-seen", JSON.stringify(seen)); } catch { /* private browsing may disable storage */ }
  revealHug(letter);
});
$("#writeHug").addEventListener("click", () => $("#hugEditorDialog").showModal());
$("#cancelHugEditor").addEventListener("click", () => $("#hugEditorDialog").close());
$("#showSavedHugs").addEventListener("click", () => { showOnlySavedHugs = !showOnlySavedHugs; renderHugGrid(); });
$("#hugSearch").addEventListener("input", renderHugGrid);
$("#hugSearchForm").addEventListener("submit", (event) => {
  event.preventDefault();
  renderHugGrid();
});
$("#hugCategory").addEventListener("change", renderHugGrid);
$("#hugGrid").addEventListener("click", async (event) => {
  const open = event.target.closest("[data-hug-open]");
  const save = event.target.closest("[data-hug-save]");
  const print = event.target.closest("[data-hug-print]");
  const letter = hugLetters.find((item) => item.id === (open?.dataset.hugOpen || save?.dataset.hugSave || print?.dataset.hugPrint));
  if (!letter) return;
  if (open) return revealHug(letter);
  if (print) {
    revealHug(letter);
    $("#hugPrintCustomizer").scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  const ids = savedHugIds();
  const next = ids.includes(letter.id) ? ids.filter((id) => id !== letter.id) : [...ids, letter.id];
  localStorage.setItem("dear-you-saved-hugs", JSON.stringify(next));
  renderHugGrid();
  if (activeHug?.id === letter.id) $("#saveActiveHug").textContent = next.includes(letter.id) ? "SAVED ♥" : "SAVE THIS LETTER ♡";
  showToast(next.includes(letter.id) ? "Letter saved on this device." : "Letter removed from saved letters.");
});
$("#hugFeatured").addEventListener("click", (event) => {
  const button = event.target.closest("[data-featured-open]");
  const letter = hugLetters.find((item) => item.id === button?.dataset.featuredOpen);
  if (letter) revealHug(letter);
});
$("#hugReveal").addEventListener("click", async (event) => {
  if (event.target.closest("#anotherHug")) return $("#openHug").click();
  if (event.target.closest("#saveActiveHug")) {
    const ids = savedHugIds();
    const next = ids.includes(activeHug.id) ? ids.filter((id) => id !== activeHug.id) : [...ids, activeHug.id];
    try { localStorage.setItem("dear-you-saved-hugs", JSON.stringify(next)); } catch { showToast("Saving is unavailable in this browser.", "error"); return; }
    event.target.closest("button").textContent = next.includes(activeHug.id) ? "SAVED ♥" : "SAVE THIS LETTER ♡";
    renderHugGrid();
    showToast(next.includes(activeHug.id) ? "Letter saved on this device." : "Letter removed from saved letters.");
  }
  if (event.target.closest("#shareActiveHug")) {
    try { if (navigator.share) await navigator.share({ title: activeHug.title, text: hugShareText(activeHug) }); else { await navigator.clipboard.writeText(hugShareText(activeHug)); showToast("Letter copied so you can share it."); } } catch (error) { if (error.name !== "AbortError") showToast("Could not share this letter.", "error"); }
  }
  if (event.target.closest("#printHugChoice")) printHug(activeHug, $("#hugPrintFormat").value === "sticky");
});
$("#hugReveal").addEventListener("change", (event) => {
  if (event.target.closest("#hugPrintFormat, #hugPrintPaper, #hugPrintFont, #hugPrintTextSize, #hugPrintSize, #hugStickySize, #hugPrintOrientation, #hugPrintDecoration, #hugPrintSignature")) {
    updateHugPrintPreview(activeHug, $("#hugPrintFormat").value);
  }
});
$("#previewHug").addEventListener("click", () => {
  const letter = { title: $("#hugTitle").value || "Your letter title", content: $("#hugContent").value || "Your letter will appear here.", signature: $("#hugSignature").value, paper_style: $("#hugPaper").value, font_style: $("#hugFont").value, decoration: { greeting: $("#hugGreeting").value || "Dear friend,", symbol: $("#hugDecoration").value, alignment: $("#hugAlignment").value, font_size: $("#hugFontSize").value } };
  const preview = $("#hugEditorPreview"); preview.innerHTML = `<p class="eyebrow">PREVIEW</p>${letterMarkup(letter)}`; preview.hidden = false;
});
$("#hugEditorForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!supabase) return showToast("Letter sending is unavailable until Supabase is connected.", "error");
  const button = event.currentTarget.querySelector("button[type=submit]");
  setLoading(button, true, "SENDING...");
  try {
    const payload = { title: $("#hugTitle").value.trim(), content: $("#hugContent").value.trim(), category: $("#hugCategoryInput").value, paper_style: $("#hugPaper").value, font_style: $("#hugFont").value, decoration: { greeting: $("#hugGreeting").value.trim(), symbol: $("#hugDecoration").value, alignment: $("#hugAlignment").value, font_size: $("#hugFontSize").value }, signature: $("#hugSignature").value.trim(), status: "pending" };
    const { error } = await supabase.functions.invoke("message-gateway", {
      body: { action: "submit-letter", title: payload.title, content: payload.content, category: payload.category, paperStyle: payload.paper_style, fontStyle: payload.font_style, signature: payload.signature, decoration: payload.decoration },
    });
    if (error) {
      const detail = error.context?.json ? await error.context.json().catch(() => null) : null;
      throw new Error(detail?.error || error.message || "Letter submission failed.");
    }
    event.currentTarget.reset(); $("#hugEditorPreview").hidden = true; $("#hugEditorDialog").close();
    showToast("Your Letter Hug was sent anonymously and is waiting for review.");
    celebrate();
  } catch (error) { console.error("Letter Hug submission failed:", error); showToast(error.message || "Your letter could not be sent. Please try again.", "error"); }
  finally { setLoading(button, false); }
});
$("#adminGrid").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-letter-action]");
  if (!button || !adminUser) return;
  const action = button.dataset.letterAction;
  if (action === "delete" && !window.confirm("Permanently delete this letter? This cannot be undone.")) return;
  setLoading(button, true, "UPDATING...");
  try {
    let result;
    if (action === "delete") result = await supabase.from("letter_hugs").delete().eq("id", button.dataset.id);
    else if (action === "feature") {
      const { data: existing, error } = await supabase.from("letter_hugs").select("is_featured").eq("id", button.dataset.id).single();
      if (error) throw error;
      if (!existing.is_featured) {
        const { error: clearError } = await supabase.from("letter_hugs").update({ is_featured: false }).eq("is_featured", true);
        if (clearError) throw clearError;
      }
      result = await supabase.from("letter_hugs").update({ is_featured: !existing.is_featured }).eq("id", button.dataset.id);
    } else result = await supabase.from("letter_hugs").update({ status: action === "approve" ? "approved" : "rejected" }).eq("id", button.dataset.id);
    if (result.error) throw result.error;
    const actionMessage = { approve: "approved", reject: "rejected", delete: "deleted" }[action];
    showToast(action === "feature" ? "Featured letter updated." : `Letter ${actionMessage}.`);
    await loadAdminDashboard();
  } catch (error) { showToast(error.message || "Could not update this letter.", "error"); setLoading(button, false); }
});

$("#adminQueue").addEventListener("change", loadAdminQueue);
$("#adminCategory").addEventListener("change", loadAdminQueue);
$("#adminSearch").addEventListener("input", () => {
  clearTimeout($("#adminSearch").searchTimer);
  $("#adminSearch").searchTimer = setTimeout(loadAdminQueue, 250);
});

$("#adminGrid").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action]");
  if (!button || !adminUser) return;
  const { action, id } = button.dataset;
  if (action === "delete" && !window.confirm("Permanently delete this message? This cannot be undone.")) return;
  setLoading(button, true, "UPDATING...");
  try {
    let result;
    if (action === "approve" || action === "reject") {
      result = await supabase.from("messages").update({ status: action === "approve" ? "approved" : "rejected" }).eq("id", id);
    } else if (action === "delete") {
      result = await supabase.from("messages").delete().eq("id", id).select("id").maybeSingle();
    } else if (action === "review-report") {
      result = await supabase.from("reports").update({ status: "reviewed" }).eq("id", id);
    }
    if (result?.error) throw result.error;
    if (action === "delete" && !result?.data) {
      throw new Error("The message was not deleted. Check administrator access and refresh the page.");
    }
    const actionMessage = { approve: "approved", reject: "rejected", delete: "deleted" };
    showToast(action === "review-report" ? "Report marked as reviewed." : `Message ${actionMessage[action]}.`);
    await loadAdminDashboard();
  } catch (error) {
    console.error("Moderation action failed:", error);
    showToast(error.message || "The moderation action failed.", "error");
    setLoading(button, false);
  }
});

async function connectRealtime() {
  if (!supabase) return;
  wallChannel = supabase.channel("public-approved-messages")
    .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, () => loadWall())
    .on("postgres_changes", { event: "*", schema: "public", table: "letter_hugs" }, () => loadApprovedHugs())
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        console.error("Public realtime subscription status:", status);
      }
    });
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) {
    console.error("Could not restore administrator session:", error);
    showToast("Could not restore your sign-in session.", "error");
  } else if (session?.user) {
    try {
      await verifyAdmin(session.user);
    } catch (adminError) {
      console.error("Stored session has no administrator access:", adminError);
    }
  }
  supabase.auth.onAuthStateChange((_event, sessionState) => {
    if (!sessionState?.user) {
      setAdminVisible(null);
      if (adminChannel) {
        supabase.removeChannel(adminChannel);
        adminChannel = null;
      }
    } else if (adminUser?.id !== sessionState.user.id) {
      queueMicrotask(async () => {
        try {
          await verifyAdmin(sessionState.user);
        } catch (adminError) {
          console.error("Administrator session verification failed:", adminError);
        }
      });
    }
  });
  window.addEventListener("beforeunload", () => {
    if (wallChannel) supabase.removeChannel(wallChannel);
    if (adminChannel) supabase.removeChannel(adminChannel);
  }, { once: true });
}

const themeToggle = $("#themeToggle");
themeToggle.addEventListener("click", () => {
  const lightMode = document.body.classList.toggle("light-mode");
  themeToggle.setAttribute("aria-label", lightMode ? "Switch to dark mode" : "Switch to light mode");
  themeToggle.textContent = lightMode ? "☾" : "☼";
});

$("#shareSite").addEventListener("click", async () => {
  try {
    if (navigator.share) {
      await navigator.share({ title: "DEAR YOU", text: "Some words are easier left anonymous.", url: window.location.href });
    } else if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(window.location.href);
      showToast("Dear You link copied. Share it with someone who might need it.");
    } else {
      throw new Error("Sharing is not available in this browser.");
    }
  } catch (error) {
    if (error.name !== "AbortError") {
      console.error("Could not share the website:", error);
      showToast(error.message || "Could not share the website link.", "error");
    }
  }
});

updateWritingStats();
loadWall();
loadApprovedHugs();
connectRealtime();
if (supabase) loadFeatured(false);
