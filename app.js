(() => {
"use strict";

const $ = id => document.getElementById(id);
const state = {
  groups: [],
  htmlMessages: [],
  plainMessages: [],
  configs: [],
  sent: false,
  firstNumber: 1,
  dayKey: ""
};

const TAGS = [
  "#فیلترشکن", "#کانفیگ_رایگان", "#v2ray", "#v2rayng", "#vpn",
  "#اینترنت_آزاد", "#کانفیگ_تست", "#کانفیگ_جدید", "#فیلترشکن_قوی",
  "#vless", "#vmess", "#trojan", "#سرور_رایگان", "#آپدیت_کانفیگ",
  "#کانفیگ_روز", "#اینترنت_بدون_فیلتر", "#کانفیگ_موبایل",
  "#اندروید", "#ios", "#proxy"
];

const OP_TAG = {
  "ایرانسل": "#ایرانسل",
  "مخابرات": "#مخابرات",
  "رایتل": "#رایتل",
  "همراه_اول": "#همراه_اول"
};

const MAX_MESSAGE = 3900;
const MAX_CONFIGS = 8;
const CHANNEL_TITLE = "V2Ray Configs";
const MESSAGE_DOT = "🟡";

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function toEnglishDigits(value) {
  return String(value)
    .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 1632));
}

function persianDate() {
  const formatted = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    day: "numeric",
    month: "long"
  }).format(new Date());

  return toEnglishDigits(formatted);
}

function localDayKey() {
  const date = new Date();
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

function extractConfigs(raw) {
  const normalized = raw.replace(/\\+(?=:\/\/)/g, "");
  const starts = [...normalized.matchAll(/(?:vmess|vless|trojan|ss):\/\//gi)];
  const found = [];

  for (let i = 0; i < starts.length; i++) {
    const begin = starts[i].index;
    const end = i + 1 < starts.length ? starts[i + 1].index : normalized.length;
    let item = normalized.slice(begin, end).trim().replace(/[),،؛;]+$/g, "");
    item = item.replace(/^["'<]+|[>"']+$/g, "").trim();

    if (item && !found.includes(item)) found.push(item);
  }

  return found;
}

function pickTags() {
  const pool = [...TAGS];
  const picked = [];

  while (picked.length < 5 && pool.length) {
    picked.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  }

  return picked;
}

function selectedOperators() {
  return [...document.querySelectorAll("[data-operator]:checked")]
    .map(input => input.dataset.operator);
}

function createMessage(configs, startNumber, messageNumber, date, operators) {
  const configLines = [];

  configs.forEach((config, index) => {
    const metadata = CHANNEL_TITLE + " | " + date + " | " + (startNumber + index);
    configLines.push("❯ " + config + "\n" + metadata);
  });

  const operatorLine = operators
    .map(name => OP_TAG[name])
    .filter(Boolean)
    .join(" ");

  const topicTags = pickTags();
  const quotePlain = [
    configLines.join("\n"),
    operatorLine
  ].filter(Boolean).join("\n");

  const quoteHtml = [
    configLines.map((line, index) => {
      const splitAt = line.lastIndexOf("\n");
      const configLine = line.slice(0, splitAt);
      const metadataLine = line.slice(splitAt + 1);
      return escapeHtml(configLine) + "\n" + escapeHtml(metadataLine);
    }).join("\n"),
    escapeHtml(operatorLine)
  ].filter(Boolean).join("\n");

  const header = MESSAGE_DOT + " پیام شماره " + toEnglishDigits(messageNumber);
  const plain = [
    header,
    quotePlain,
    topicTags.join(" "),
    "@v2rayng_configsss"
  ].filter(Boolean).join("\n");

  const html = [
    escapeHtml(header),
    "<blockquote expandable>" + quoteHtml + "</blockquote>",
    topicTags.map(escapeHtml).join(" "),
    "@v2rayng_configsss"
  ].filter(Boolean).join("\n");

  return { plain, html, count: configs.length };
}

function splitIntoGroups(configs, operators, date, firstNumber) {
  const groups = [];
  let current = [];

  for (const config of configs) {
    const candidate = [...current, config];
    const offset = groups.reduce((sum, group) => sum + group.count, 0);
    const candidateMessage = createMessage(
      candidate,
      firstNumber + offset,
      groups.length + 1,
      date,
      operators
    );

    if (
      candidate.length > MAX_CONFIGS ||
      (current.length && candidateMessage.html.length > MAX_MESSAGE)
    ) {
      const currentOffset = groups.reduce((sum, group) => sum + group.count, 0);
      groups.push(createMessage(
        current,
        firstNumber + currentOffset,
        groups.length + 1,
        date,
        operators
      ));
      current = [config];
    } else {
      current = candidate;
    }

    const currentOffset = groups.reduce((sum, group) => sum + group.count, 0);
    const singleMessage = createMessage(
      current,
      firstNumber + currentOffset,
      groups.length + 1,
      date,
      operators
    );

    if (current.length === 1 && singleMessage.html.length > MAX_MESSAGE) {
      throw new Error("یک کانفیگ به‌تنهایی از محدودیت طول پیام تلگرام بیشتر است.");
    }
  }

  if (current.length) {
    const offset = groups.reduce((sum, group) => sum + group.count, 0);
    groups.push(createMessage(
      current,
      firstNumber + offset,
      groups.length + 1,
      date,
      operators
    ));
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
    const copy = document.createElement("button");

    card.className = "message";
    head.className = "message-head";
    head.textContent = "پیام " + (index + 1) + " · " + state.groups[index].count + " کانفیگ";
    pre.textContent = message;
    row.className = "row";
    copy.className = "secondary";
    copy.textContent = "کپی پیام";

    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(message);
        copy.textContent = "کپی شد ✓";
      } catch {
        copy.textContent = "کپی انجام نشد";
      }
    });

    row.append(copy);
    card.append(head, pre, row);
    host.append(card);
  });
}

function build() {
  $("parseStatus").textContent = "";
  $("sendStatus").textContent = "";

  const configs = extractConfigs($("configsInput").value);

  if (!configs.length) {
    $("parseStatus").textContent =
      "کانفیگ معتبری پیدا نشد. لینک‌های vmess، vless، trojan یا ss را وارد کنید.";
    return;
  }

  const operators = selectedOperators();

  if (!operators.length) {
    $("parseStatus").textContent =
      "حداقل یک اپراتور انتخاب کنید یا «همه اینترنت‌ها» را فعال کنید.";
    return;
  }

  const dayKey = localDayKey();
  const firstNumber = Number(localStorage.getItem("v2ray-seq-" + dayKey) || "0") + 1;

  try {
    const groups = splitIntoGroups(configs, operators, persianDate(), firstNumber);

    state.configs = configs;
    state.groups = groups;
    state.plainMessages = groups.map(group => group.plain);
    state.htmlMessages = groups.map(group => group.html);
    state.sent = false;
    state.firstNumber = firstNumber;
    state.dayKey = dayKey;

    $("parseStatus").textContent =
      configs.length + " کانفیگ شناسایی شد؛ شماره‌گذاری از " +
      firstNumber + " شروع می‌شود.";

    $("countBadge").textContent =
      groups.length + " پیام · " + configs.length + " کانفیگ";

    $("copyAllBtn").disabled = false;
    $("sendAllBtn").disabled = false;
    renderMessages();
  } catch (error) {
    $("parseStatus").textContent = error.message;
  }
}

async function checkWorker() {
  const url = $("workerUrl").value.trim().replace(/\/+$/, "");

  if (!url) throw new Error("ابتدا آدرس Worker را وارد کنید.");

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("آدرس Worker معتبر نیست.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("آدرس Worker باید با https شروع شود.");
  }

  const response = await fetch(url + "/health", {
    method: "GET",
    cache: "no-store"
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok || !data.ok) {
    throw new Error(data.error || "پاسخ Worker معتبر نیست.");
  }

  return data;
}

async function sendMessage(index) {
  const url = $("workerUrl").value.trim().replace(/\/+$/, "");
  const adminKey = $("adminKey").value;

  if (!url || !adminKey) {
    throw new Error("آدرس Worker و کلید ADMIN_KEY را کامل کنید.");
  }

  const parsed = new URL(url);

  if (parsed.protocol !== "https:") {
    throw new Error("آدرس Worker باید با https شروع شود.");
  }

  const response = await fetch(url + "/api/send", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Admin-Key": adminKey
    },
    body: JSON.stringify({ html: state.htmlMessages[index] })
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok || !data.ok) {
    throw new Error(data.error || "خطای ارسال (" + response.status + ")");
  }

  return data;
}

$("allOperators").addEventListener("change", event => {
  document.querySelectorAll("[data-operator]")
    .forEach(input => input.checked = event.target.checked);
});

document.querySelectorAll("[data-operator]").forEach(input => {
  input.addEventListener("change", () => {
    $("allOperators").checked =
      [...document.querySelectorAll("[data-operator]")]
        .every(box => box.checked);
  });
});

$("buildBtn").addEventListener("click", build);

$("clearBtn").addEventListener("click", () => {
  $("configsInput").value = "";
  $("parseStatus").textContent = "";
  $("sendStatus").textContent = "";
});

$("testWorkerBtn").addEventListener("click", async () => {
  $("workerStatus").textContent = "در حال بررسی…";
  $("testWorkerBtn").disabled = true;

  try {
    const result = await checkWorker();
    $("workerStatus").textContent = result.configured
      ? "اتصال برقرار است و تنظیمات Worker کامل‌اند ✓"
      : "Worker پاسخ می‌دهد، اما Secretها کامل نیستند.";
  } catch (error) {
    $("workerStatus").textContent = "خطا: " + error.message;
  } finally {
    $("testWorkerBtn").disabled = false;
  }
});

$("copyAllBtn").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(
      state.plainMessages.join("\n\n────────────\n\n")
    );
    $("sendStatus").textContent = "همه پیام‌ها کپی شدند.";
  } catch {
    $("sendStatus").textContent =
      "کپی انجام نشد؛ مجوز Clipboard مرورگر را بررسی کنید.";
  }
});

$("sendAllBtn").addEventListener("click", async () => {
  if (!state.htmlMessages.length || state.sent) return;

  if (!confirm(
    "تمام " + state.htmlMessages.length +
    " پیام به کانال @v2rayng_configsss ارسال شوند؟"
  )) return;

  $("sendAllBtn").disabled = true;
  $("sendStatus").textContent = "ارسال شروع شد…";

  let completed = 0;

  try {
    for (let i = 0; i < state.htmlMessages.length; i++) {
      $("sendStatus").textContent =
        "در حال ارسال پیام " + (i + 1) +
        " از " + state.htmlMessages.length + "…";

      await sendMessage(i);
      completed++;

      const sentConfigs = state.groups
        .slice(0, completed)
        .reduce((sum, group) => sum + group.count, 0);

      localStorage.setItem(
        "v2ray-seq-" + state.dayKey,
        String(state.firstNumber + sentConfigs - 1)
      );

      if (i < state.htmlMessages.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 1100));
      }
    }

    state.sent = true;
    $("sendStatus").textContent =
      "همه پیام‌ها با موفقیت ارسال شدند ✓ برای شماره‌های بعدی، پیش‌نمایش جدید بسازید.";
  } catch (error) {
    $("sendStatus").textContent =
      "ارسال پس از " + completed + " پیام متوقف شد: " + error.message;
  } finally {
    $("sendAllBtn").disabled = state.sent;
  }
});

function updateOnlineStatus() {
  $("offlineBadge").textContent = navigator.onLine ? "آنلاین" : "آفلاین";
}

updateOnlineStatus();
window.addEventListener("online", updateOnlineStatus);
window.addEventListener("offline", updateOnlineStatus);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
})();
