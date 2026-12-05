(() => {
"use strict";

const $ = id => document.getElementById(id);
const WORKER_URL = "https://telegram.sichoplus.workers.dev";
const state = {
  groups: [], htmlMessages: [], plainMessages: [], configs: [],
  sent: false, sentCount: 0, sentIndices: new Set(), sendingIndices: new Set(),
  firstNumber: 1, firstMessageNumber: 1, dayKey: "",
  duplicates: [], allowDuplicates: false
};

const TAGS = [
  "#فیلترشکن", "#کانفیگ_رایگان", "#v2ray", "#v2rayng", "#vpn",
  "#اینترنت_آزاد", "#کانفیگ_تست", "#کانفیگ_جدید", "#فیلترشکن_قوی",
  "#vless", "#vmess", "#trojan", "#سرور_رایگان", "#آپدیت_کانفیگ",
  "#کانفیگ_روز", "#اینترنت_بدون_فیلتر", "#کانفیگ_موبایل",
  "#اندروید", "#ios", "#proxy"
];
const OP_TAG = {
  "ایرانسل": { tag: "#ایرانسل", emoji: "🟡" },
  "مخابرات": { tag: "#مخابرات", emoji: "⚪" },
  "رایتل": { tag: "#رایتل", emoji: "🟣" },
  "همراه_اول": { tag: "#همراه_اول", emoji: "🔵" }
};
const NUMBER_EMOJI = ["0️⃣","1️⃣","2️⃣","3️⃣","4️⃣","5️⃣","6️⃣","7️⃣","8️⃣","9️⃣"];
const MAX_MESSAGE = 3900;
const MAX_CONFIGS = 8;
const CHANNEL_TITLE = "V2Ray Configs";
const MESSAGE_DOT = "🟡";

function escapeHtml(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
function toEnglishDigits(value) {
  return String(value).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632));
}
function persianDate() {
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    day: "numeric", month: "long"
  }).format(new Date());
}
function localDayKey() {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0")].join("-");
}
function historyKey(dayKey) { return "v2ray-sent-configs-" + dayKey; }
function normalizeConfig(config) { return String(config).trim().replace(/\s+/g, ""); }
function readSentConfigs(dayKey) {
  try {
    const value = JSON.parse(localStorage.getItem(historyKey(dayKey)) || "[]");
    return Array.isArray(value) ? value.filter(x => typeof x === "string") : [];
  } catch { return []; }
}
function rememberSentConfigs(configs, dayKey) {
  const existing = new Set(readSentConfigs(dayKey));
  configs.forEach(config => existing.add(normalizeConfig(config)));
  localStorage.setItem(historyKey(dayKey), JSON.stringify([...existing]));
}
function extractConfigs(raw) {
  // Accept escaped Telegram/Markdown text: remove escape slashes before :// and
  // line-ending backslashes, but never touch valid characters inside a URI.
  const normalized = String(raw).replace(/\\+(?=:\/\/)/g, "");
  const starts = [...normalized.matchAll(/(?:vmess|vless|trojan|ss):\/\//gi)];
  const found = [];
  for (let i = 0; i < starts.length; i++) {
    const begin = starts[i].index;
    const end = i + 1 < starts.length ? starts[i + 1].index : normalized.length;
    let item = normalized.slice(begin, end).trim();
    item = item.replace(/\\+\s*$/g, "").trim();
    item = item.replace(/[),،؛;]+$/g, "").trim();
    item = item.replace(/^["'<]+|[>"']+$/g, "").trim();
    if (item && !found.includes(item)) found.push(item);
  }
  return found;
}
function pickTags() {
  const pool = [...TAGS], picked = [];
  while (picked.length < 5 && pool.length) picked.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  return picked;
}
function selectedOperators() {
  return [...document.querySelectorAll("[data-operator]:checked")].map(input => input.dataset.operator);
}
function numberEmoji(number) {
  return String(number).split("").map(digit => NUMBER_EMOJI[Number(digit)] || digit).join("");
}
function base64UrlDecode(value) {
  let base = value.replace(/-/g, "+").replace(/_/g, "/");
  while (base.length % 4) base += "=";
  const binary = atob(base);
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
function base64UrlEncode(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  bytes.forEach(byte => binary += String.fromCharCode(byte));
  return btoa(binary);
}
function renameConfig(config, date, number) {
  const clean = String(config).trim().replace(/\\+\s*$/g, "");
  const displayName = date + " @v2rayng_configsss (" + number + ")";
  if (/^vmess:\/\//i.test(clean)) {
    const encoded = clean.slice(clean.indexOf("://") + 3).split("#", 1)[0];
    try {
      const data = JSON.parse(base64UrlDecode(encoded));
      data.ps = displayName;
      return "vmess://" + base64UrlEncode(JSON.stringify(data));
    } catch {
      // If a VMess payload is malformed, keep it intact rather than corrupting it.
      return clean;
    }
  }
  return clean.replace(/#.*$/, "") + "#" + displayName;
}
function createMessage(configs, startNumber, messageNumber, date, operators, codeMode) {
  const configLines = configs.map((config, index) => renameConfig(config, date, startNumber + index));

  const selected = operators.map(name => OP_TAG[name]).filter(Boolean);
  const operatorLine = selected.map(item => item.tag).join(" ");
  const operatorEmoji = selected.map(item => item.emoji).join("");
  const topicTags = pickTags();

  const configQuotePlain = configLines.join("\n");
  // One code entity contains the complete list, so tapping copies all configs together.
  const configCodeHtml = codeMode
    ? "<pre>" + escapeHtml(configLines.join("\n")) + "</pre>"
    : "<code>" + escapeHtml(configLines.join("\n")) + "</code>";
  // Telegram HTML does not reliably support PRE nested inside BLOCKQUOTE.
  // Mono uses one standalone PRE block; normal mode keeps the expandable quote.
  const configQuoteHtml = codeMode
    ? configCodeHtml
    : "<blockquote expandable>" + configCodeHtml + "</blockquote>";
  const operatorQuotePlain = operatorLine;
  const operatorQuoteHtml = operatorLine ? "<blockquote>" + escapeHtml(operatorLine) + "</blockquote>" : "";
  const header = numberEmoji(messageNumber) + " " + operatorEmoji;

  // The operator hashtags get their own quote immediately after the config quote.
  // Two spaces separate operator hashtags from the general topic hashtags.
  const plain = [
    header,
    configQuotePlain,
    operatorQuotePlain
  ].filter(Boolean).join("\n") + "\n\n" + topicTags.join(" ") + "\n" + "🛜 @v2rayng_configsss";

  const html = [
    escapeHtml(header),
    configQuoteHtml,
    operatorQuoteHtml
  ].filter(Boolean).join("\n") + "\n\n" + topicTags.map(escapeHtml).join(" ") + "\n" + "🛜 @v2rayng_configsss";

  return { plain, html, count: configs.length, configs: [...configs] };
}
function splitIntoGroups(configs, operators, date, firstNumber, firstMessageNumber, codeMode) {
  const groups = [];
  let current = [];
  for (const config of configs) {
    const candidate = [...current, config];
    const offset = groups.reduce((sum, group) => sum + group.count, 0);
    const candidateMessage = createMessage(candidate, firstNumber + offset, firstMessageNumber + groups.length, date, operators, codeMode);
    if (candidate.length > MAX_CONFIGS || (current.length && candidateMessage.html.length > MAX_MESSAGE)) {
      const currentOffset = groups.reduce((sum, group) => sum + group.count, 0);
      groups.push(createMessage(current, firstNumber + currentOffset, firstMessageNumber + groups.length, date, operators, codeMode));
      current = [config];
    } else current = candidate;
    const currentOffset = groups.reduce((sum, group) => sum + group.count, 0);
    const single = createMessage(current, firstNumber + currentOffset, firstMessageNumber + groups.length, date, operators, codeMode);
    if (current.length === 1 && single.html.length > MAX_MESSAGE) {
      throw new Error("یک کانفیگ به‌تنهایی از محدودیت طول پیام تلگرام بیشتر است.");
    }
  }
  if (current.length) {
    const offset = groups.reduce((sum, group) => sum + group.count, 0);
    groups.push(createMessage(current, firstNumber + offset, firstMessageNumber + groups.length, date, operators, codeMode));
  }
  return groups;
}
function renderMessages() {
  const host = $("messages");
  host.replaceChildren();
  if (!state.plainMessages.length) {
    host.className = "messages empty";
    host.textContent = "هنوز پیامی ساخته نشده است.";
    return;
  }
  host.className = "messages";
  state.plainMessages.forEach((message, index) => {
    const card = document.createElement("article");
    const head = document.createElement("div");
    const pre = document.createElement("pre");
    const row = document.createElement("div");
    const configList = document.createElement("div");
    const copy = document.createElement("button");
    card.className = "message"; head.className = "message-head";
    head.textContent = "پیام " + (state.firstMessageNumber + index) + " · " + state.groups[index].count + " کانفیگ";
    pre.textContent = message; row.className = "row";
    configList.className = "config-copy-list";
    state.groups[index].configs.forEach((config, configIndex) => {
      const item = document.createElement("button");
      item.className = "secondary";
      item.textContent = "کپی کانفیگ " + (state.firstNumber + state.groups.slice(0,index).reduce((n,g)=>n+g.count,0) + configIndex);
      item.addEventListener("click", async () => {
        try {
          const renamed = renameConfig(config, persianDate(), state.firstNumber + state.groups.slice(0,index).reduce((n,g)=>n+g.count,0) + configIndex);
          await navigator.clipboard.writeText(renamed);
          item.textContent = "کپی شد ✓";
        } catch { item.textContent = "خطا در کپی"; }
      });
      configList.append(item);
    });
    copy.className = "secondary"; copy.textContent = "کپی پیام";
    copy.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(message); copy.textContent = "کپی شد ✓"; }
      catch { copy.textContent = "کپی انجام نشد"; }
    });
    const copyConfigs = document.createElement("button");
    copyConfigs.className = "secondary";
    copyConfigs.textContent = "کپی فقط کانفیگ‌ها";
    copyConfigs.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(state.groups[index].configs.map((c, i) => renameConfig(c, persianDate(), state.firstNumber + state.groups.slice(0,index).reduce((n,g)=>n+g.count,0) + i)).join("\n")); copyConfigs.textContent = "کپی شد ✓"; }
      catch { copyConfigs.textContent = "کپی انجام نشد"; }
    });
    const sendOne = document.createElement("button");
    sendOne.className = "send";
    sendOne.dataset.sendIndex = String(index);
    sendOne.textContent = "ارسال پیام " + (state.firstMessageNumber + index) + " به تلگرام";
    sendOne.addEventListener("click", () => sendSingleMessage(index));
    row.append(copy, copyConfigs, sendOne);
    card.append(head, pre, configList, row); host.append(card);
  });
}
function setDuplicateUI() {
  const button = $("allowDuplicatesBtn");
  const send = $("sendAllBtn");
  const blockedByDuplicates = state.duplicates.length > 0 && !state.allowDuplicates;
  const pending = state.htmlMessages.length - state.sentIndices.size;
  if (button) button.hidden = state.duplicates.length === 0 || state.allowDuplicates;
  if (send) send.disabled = pending <= 0 || state.sendingIndices.size > 0 || blockedByDuplicates;
  document.querySelectorAll("[data-send-index]").forEach(element => {
    const index = Number(element.dataset.sendIndex);
    const alreadySent = state.sentIndices.has(index);
    const sending = state.sendingIndices.has(index);
    element.disabled = alreadySent || sending || state.sendingIndices.size > 0 || blockedByDuplicates;
    element.textContent = alreadySent ? "ارسال شد ✓" : sending ? "در حال ارسال…" :
      "ارسال پیام " + (state.firstMessageNumber + index) + " به تلگرام";
  });
}
function build() {
  $("parseStatus").textContent = "";
  $("sendStatus").textContent = "";
  state.allowDuplicates = false;
  state.sentCount = 0;
  state.sentIndices = new Set();
  state.sendingIndices = new Set();
  state.sent = false;
  const configs = extractConfigs($("configsInput").value);
  state.groups = []; state.htmlMessages = []; state.plainMessages = [];
  state.configs = []; state.duplicates = [];
  $("copyAllBtn").disabled = true;
  $("sendAllBtn").disabled = true;
  renderMessages();
  if (!configs.length) {
    $("parseStatus").textContent = "کانفیگ معتبری پیدا نشد. لینک‌های vmess، vless، trojan یا ss را وارد کنید.";
    return;
  }
  const operators = selectedOperators();
  if (!operators.length) {
    $("parseStatus").textContent = "حداقل یک اپراتور انتخاب کنید یا «همه اینترنت‌ها» را فعال کنید.";
    return;
  }
  const dayKey = localDayKey();
  const savedNext = Number(localStorage.getItem("v2ray-seq-" + dayKey) || "0") + 1;
  const requestedStart = Number($("startNumber").value);
  const firstNumber = Number.isInteger(requestedStart) && requestedStart > 0 ? requestedStart : savedNext;
  const savedMessageNext = Number(localStorage.getItem("v2ray-message-seq-" + dayKey) || "0") + 1;
  const requestedMessageStart = Number($("startMessageNumber").value);
  const firstMessageNumber = Number.isInteger(requestedMessageStart) && requestedMessageStart > 0 ? requestedMessageStart : savedMessageNext;
  const codeMode = $("codeMode").checked;
  try {
    const groups = splitIntoGroups(configs, operators, persianDate(), firstNumber, firstMessageNumber, codeMode);
    const sentSet = new Set(readSentConfigs(dayKey));
    const duplicates = configs.filter(config => sentSet.has(normalizeConfig(config)));
    state.configs = configs; state.groups = groups;
    state.plainMessages = groups.map(group => group.plain);
    state.htmlMessages = groups.map(group => group.html);
    state.duplicates = duplicates;
    state.firstNumber = firstNumber; state.firstMessageNumber = firstMessageNumber; state.dayKey = dayKey;
    $("parseStatus").textContent = configs.length + " کانفیگ شناسایی شد؛ شماره‌گذاری از " +
      firstNumber + " شروع می‌شود؛ شماره پیام‌ها از " + firstMessageNumber + " آغاز می‌شود." + (duplicates.length ? " هشدار: " + duplicates.length + " کانفیگ قبلاً امروز ارسال شده است." : " تکراریِ ارسال‌شده‌ای پیدا نشد.");
    $("countBadge").textContent = groups.length + " پیام · " + configs.length + " کانفیگ";
    $("copyAllBtn").disabled = false;
    renderMessages();
    setDuplicateUI();
  } catch (error) { $("parseStatus").textContent = error.message; }
}
async function checkWorker() {
  const response = await fetch(WORKER_URL + "/health", { method: "GET", cache: "no-store" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.ok) throw new Error(data.error || "پاسخ Worker معتبر نیست.");
  return data;
}
async function sendMessage(index) {
  const adminKey = $("adminKey").value;
  if (!adminKey) throw new Error("کلید ADMIN_KEY را وارد کنید.");
  const response = await fetch(WORKER_URL + "/api/send", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Admin-Key": adminKey },
    body: JSON.stringify({ html: state.htmlMessages[index] })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.ok) throw new Error(data.error || "خطای ارسال (" + response.status + ")");
  return data;
}

$("allOperators").addEventListener("change", event => {
  document.querySelectorAll("[data-operator]").forEach(input => input.checked = event.target.checked);
});
document.querySelectorAll("[data-operator]").forEach(input => {
  input.addEventListener("change", () => {
    $("allOperators").checked = [...document.querySelectorAll("[data-operator]")].every(box => box.checked);
  });
});
$("buildBtn").addEventListener("click", build);
$("clearBtn").addEventListener("click", () => {
  $("configsInput").value = "";
  $("parseStatus").textContent = "";
  $("sendStatus").textContent = "";
});
$("clearDataBtn").addEventListener("click", () => {
  if (!confirm("همه داده‌های این برنامه در همین مرورگر پاک شوند؟ شامل سوابق ارسال، شماره‌گذاری، ورودی‌ها و کلید ذخیره‌شده.")) return;
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith("v2ray-")) localStorage.removeItem(key);
  }
  $("configsInput").value = "";
  $("adminKey").value = "";
  $("startNumber").value = "1";
  $("startMessageNumber").value = "1";
  $("parseStatus").textContent = "همه داده‌های محلی پاک شدند.";
  $("sendStatus").textContent = "";
  state.groups=[]; state.htmlMessages=[]; state.plainMessages=[]; state.configs=[];
  state.duplicates=[]; state.sent=false; state.sentCount=0;
  state.sentIndices=new Set(); state.sendingIndices=new Set(); state.allowDuplicates=false;
  $("copyAllBtn").disabled=true; $("sendAllBtn").disabled=true;
  $("countBadge").textContent="۰ پیام"; renderMessages(); setDuplicateUI();
});
$("testWorkerBtn").addEventListener("click", async () => {
  $("workerStatus").textContent = "در حال بررسی…";
  $("testWorkerBtn").disabled = true;
  try {
    const result = await checkWorker();
    $("workerStatus").textContent = result.configured
      ? "اتصال برقرار است و تنظیمات Worker کامل‌اند ✓"
      : "Worker پاسخ می‌دهد، اما Secretها کامل نیستند.";
  } catch (error) { $("workerStatus").textContent = "خطا: " + error.message; }
  finally { $("testWorkerBtn").disabled = false; }
});
$("copyAllBtn").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(state.plainMessages.join("\n\n────────────\n\n"));
    $("sendStatus").textContent = "همه پیام‌ها کپی شدند.";
  } catch { $("sendStatus").textContent = "کپی انجام نشد؛ مجوز Clipboard مرورگر را بررسی کنید."; }
});
$("allowDuplicatesBtn").addEventListener("click", () => {
  if (!state.duplicates.length) return;
  const approved = confirm("در این فهرست " + state.duplicates.length +
    " کانفیگ تکراری وجود دارد که امروز قبلاً ارسال شده‌اند. با این حال اجازه ارسال همین فهرست را می‌دهید؟");
  if (!approved) return;
  state.allowDuplicates = true;
  setDuplicateUI();
  $("sendStatus").textContent = "ارسال تکراری‌ها فقط برای همین پیش‌نمایش مجاز شد.";
});
async function recordSuccessfulSend(index, receipt) {
  state.sentIndices.add(index);
  state.sentCount = state.sentIndices.size;
  state.sent = state.sentCount === state.htmlMessages.length;
  const group = state.groups[index];
  rememberSentConfigs(group.configs, state.dayKey);

  const groupOffset = state.groups.slice(0, index).reduce((sum, item) => sum + item.count, 0);
  const lastConfigNumber = state.firstNumber + groupOffset + group.count - 1;
  const lastMessageNumber = state.firstMessageNumber + index;
  const savedConfigNumber = Number(localStorage.getItem("v2ray-seq-" + state.dayKey) || "0");
  const savedMessageNumber = Number(localStorage.getItem("v2ray-message-seq-" + state.dayKey) || "0");
  localStorage.setItem("v2ray-seq-" + state.dayKey, String(Math.max(savedConfigNumber, lastConfigNumber)));
  localStorage.setItem("v2ray-message-seq-" + state.dayKey, String(Math.max(savedMessageNumber, lastMessageNumber)));

  const destination = receipt?.chat?.title || receipt?.chat?.username || "کانال تنظیم‌شده در Worker";
  const idText = receipt?.message_id ? " · شناسه پیام تلگرام: " + receipt.message_id : "";
  $("sendStatus").textContent = "ارسال پیام " + lastMessageNumber + " تأیید شد ✓ مقصد: " + destination + idText;
  renderMessages();
  setDuplicateUI();
}

async function sendSingleMessage(index) {
  if (!state.htmlMessages[index] || state.sentIndices.has(index) || state.sendingIndices.size > 0) return;
  if (state.duplicates.length && !state.allowDuplicates) return;
  if (!confirm("پیام " + (state.firstMessageNumber + index) + " به کانال @v2rayng_configsss ارسال شود؟")) return;

  state.sendingIndices.add(index);
  setDuplicateUI();
  $("sendStatus").textContent = "در حال ارسال پیام " + (state.firstMessageNumber + index) + "…";
  try {
    const receipt = await sendMessage(index);
    await recordSuccessfulSend(index, receipt);
  } catch (error) {
    $("sendStatus").textContent = "ارسال پیام " + (state.firstMessageNumber + index) + " انجام نشد: " + error.message;
  } finally {
    state.sendingIndices.delete(index);
    setDuplicateUI();
  }
}

$("sendAllBtn").addEventListener("click", async () => {
  const pending = state.htmlMessages.map((_, index) => index).filter(index => !state.sentIndices.has(index));
  if (!pending.length || state.sendingIndices.size) return;
  if (state.duplicates.length && !state.allowDuplicates) return;
  if (!confirm(pending.length + " پیام باقی‌مانده، به‌ترتیب به کانال @v2rayng_configsss ارسال شوند؟")) return;

  let completedThisRun = 0;
  try {
    for (const index of pending) {
      state.sendingIndices.add(index);
      setDuplicateUI();
      $("sendStatus").textContent = "در حال ارسال پیام " + (state.firstMessageNumber + index) +
        " (" + (completedThisRun + 1) + " از " + pending.length + ")…";
      try {
        const receipt = await sendMessage(index);
        await recordSuccessfulSend(index, receipt);
        completedThisRun++;
      } finally {
        state.sendingIndices.delete(index);
        setDuplicateUI();
      }
      if (index !== pending[pending.length - 1]) await new Promise(resolve => setTimeout(resolve, 1100));
    }
    $("sendStatus").textContent = "همه پیام‌های باقی‌مانده با موفقیت به تلگرام ارسال شدند ✓";
  } catch (error) {
    $("sendStatus").textContent = "ارسال پس از " + completedThisRun +
      " پیام موفق در این نوبت متوقف شد: " + error.message +
      "؛ پیام‌های موفق ثبت شده‌اند و با زدن دوبارهٔ ارسال همه، فقط پیام‌های باقی‌مانده فرستاده می‌شوند.";
  } finally {
    setDuplicateUI();
  }
});
function updateOnlineStatus() { $("offlineBadge").textContent = navigator.onLine ? "آنلاین" : "آفلاین"; }
updateOnlineStatus();
window.addEventListener("online", updateOnlineStatus);
window.addEventListener("offline", updateOnlineStatus);
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker
    .register("./sw.js", { updateViaCache: "none" })
    .then(registration => registration.update())
    .catch(() => {}));
}
})();