// Draws a donation card PNG for each donation and posts them to Discord.
//
// In GitHub Actions: reads the donations the game sent (repository_dispatch client_payload),
// or sample.json when you press "Run workflow" by hand.
// Locally:  node render.mjs sample.json --out out     (just writes PNGs, posts nothing)
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { cardHtml, tierColor, WIDTH, HEIGHT } from "./card.mjs";

const MAX_CARDS = 10; // Discord: 10 embeds / files per message

const args = process.argv.slice(2);
const outIndex = args.indexOf("--out");
const outDir = outIndex >= 0 ? resolve(args[outIndex + 1]) : join(tmpdir(), "donation-cards");
const inputFile = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--out");

function loadDonations() {
  if (inputFile) return JSON.parse(readFileSync(inputFile, "utf8")).donations;
  const eventPath = process.env.GITHUB_EVENT_PATH;
  const event = eventPath && existsSync(eventPath) ? JSON.parse(readFileSync(eventPath, "utf8")) : {};
  if (event.client_payload?.donations) return event.client_payload.donations;
  console.log("No donations in the event, using sample.json (test run)");
  return JSON.parse(readFileSync(new URL("./sample.json", import.meta.url), "utf8")).donations;
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium-browser",
    "/usr/bin/chromium",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ];
  const found = candidates.find((p) => p && existsSync(p));
  if (!found) throw new Error("Chrome not found: set CHROME_PATH");
  return found;
}

async function fetchRetry(url, options = {}, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, options);
      if (res.ok || i >= tries || (res.status < 500 && res.status !== 429)) return res;
    } catch (err) {
      if (i >= tries) throw err;
    }
    await new Promise((r) => setTimeout(r, 1000 * i));
  }
}

// userId -> data: URI of their avatar headshot (missing = silhouette)
async function loadAvatars(ids) {
  const avatars = {};
  const wanted = [...new Set(ids.filter((id) => Number(id) > 0))];
  if (wanted.length === 0) return avatars;
  try {
    const url = `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${wanted.join(",")}&size=420x420&format=Png&isCircular=false`;
    const res = await fetchRetry(url);
    const list = (await res.json()).data || [];
    await Promise.all(
      list.map(async (entry) => {
        if (entry.state !== "Completed" || !entry.imageUrl) return;
        try {
          const img = await fetchRetry(entry.imageUrl);
          if (!img.ok) return;
          const buf = Buffer.from(await img.arrayBuffer());
          avatars[entry.targetId] = `data:image/png;base64,${buf.toString("base64")}`;
        } catch {}
      })
    );
  } catch (err) {
    console.warn("Avatars failed, using silhouettes:", err.message);
  }
  return avatars;
}

function screenshot(chrome, html, file) {
  const htmlFile = file.replace(/\.png$/, ".html");
  writeFileSync(htmlFile, html);
  execFileSync(
    chrome,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--hide-scrollbars",
      "--force-device-scale-factor=1",
      "--default-background-color=00000000",
      "--virtual-time-budget=8000", // lets the Fredoka web font load first
      `--window-size=${WIDTH},${HEIGHT}`,
      `--screenshot=${file}`,
      pathToFileURL(htmlFile).href,
    ],
    { stdio: "ignore", timeout: 60000 }
  );
}

async function postToDiscord(webhook, cards) {
  const form = new FormData();
  const embeds = cards.map((c, i) => ({
    color: parseInt(tierColor(c.amount).slice(1), 16),
    image: { url: `attachment://card-${i}.png` },
    timestamp: new Date((Number(c.t) || Date.now() / 1000) * 1000).toISOString(),
  }));
  form.append("payload_json", JSON.stringify({ embeds, allowed_mentions: { parse: [] } }));
  cards.forEach((c, i) => form.append(`files[${i}]`, new Blob([readFileSync(c.file)], { type: "image/png" }), `card-${i}.png`));

  for (let attempt = 1; attempt <= 5; attempt++) {
    const res = await fetch(webhook, { method: "POST", body: form });
    if (res.ok) return;
    if (res.status === 429) {
      const body = await res.json().catch(() => ({}));
      await new Promise((r) => setTimeout(r, Math.ceil((body.retry_after || 2) * 1000)));
      continue;
    }
    throw new Error(`Discord said ${res.status}: ${await res.text()}`);
  }
  throw new Error("Discord kept rate limiting");
}

const donations = (loadDonations() || []).filter((d) => d && Number(d.amount) > 0);
if (donations.length === 0) {
  console.log("Nothing to post");
  process.exit(0);
}
mkdirSync(outDir, { recursive: true });
const chrome = findChrome();
const avatars = await loadAvatars(donations.flatMap((d) => [d.donor?.id, d.receiver?.id]));

const cards = [];
for (const [i, d] of donations.entries()) {
  const file = join(outDir, `card-${i}.png`);
  screenshot(chrome, cardHtml(d, avatars), file);
  cards.push({ ...d, file });
  console.log(`card ${i}: ${d.donor?.name} -> ${d.receiver?.name} R$${d.amount} (${file})`);
}

// which channel each card goes to, by amount (a missing secret falls back to DISCORD_WEBHOOK_URL)
const ROUTES = [
  { min: 1001, label: "1001+", env: "DISCORD_WEBHOOK_URL_1001" },
  { min: 101, label: "101-1000", env: "DISCORD_WEBHOOK_URL_101" },
  { min: 0, label: "1-100", env: "DISCORD_WEBHOOK_URL" },
];
function webhookFor(amount) {
  const route = ROUTES.find((r) => amount >= r.min);
  return { label: route.label, url: process.env[route.env] || process.env.DISCORD_WEBHOOK_URL };
}

if (outIndex >= 0) {
  console.log("--out given, not posting");
} else {
  const groups = new Map(); // url -> { label, cards }
  for (const card of cards) {
    const { label, url } = webhookFor(Number(card.amount) || 0);
    if (!url) {
      console.log(`No webhook for R$${card.amount} (${label}), skipped`);
      continue;
    }
    if (!groups.has(url)) groups.set(url, { label, cards: [] });
    groups.get(url).cards.push(card);
  }
  for (const [url, group] of groups) {
    for (let i = 0; i < group.cards.length; i += MAX_CARDS) {
      await postToDiscord(url, group.cards.slice(i, i + MAX_CARDS));
    }
    console.log(`Posted ${group.cards.length} card(s) to the ${group.label} channel`);
  }
}
