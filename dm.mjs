// Cash out DMs: the game sends { status: "queued" | "paid", userId, name, display, amount, discord?, ... }.
// Finds the player's Discord account, then the bot DMs them:
//   1. Bloxlink (if BLOXLINK_API_KEY is set and they're verified), else
//   2. the Discord username they typed at cash out, looked up among DISCORD_GUILD_ID's members.
//
// Secrets: DISCORD_BOT_TOKEN, DISCORD_GUILD_ID (your server), BLOXLINK_API_KEY (optional)
// Locally: node dm.mjs event.json --dry   (prints the message, sends nothing)
import { existsSync, readFileSync } from "node:fs";

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const inputFile = args.find((a) => !a.startsWith("--"));
const { DISCORD_BOT_TOKEN, BLOXLINK_API_KEY, DISCORD_GUILD_ID } = process.env;
const BLOXLINK_BASE = process.env.BLOXLINK_BASE || "https://api.blox.link/v4/public";
const DISCORD_API = process.env.DISCORD_API || "https://discord.com/api/v10";

// GitHub Actions shows these as yellow warnings on the run (the run itself still passes)
const warn = (msg) => console.log(process.env.GITHUB_ACTIONS ? `::warning::${msg}` : `WARNING: ${msg}`);

function loadPayload() {
  if (inputFile) return JSON.parse(readFileSync(inputFile, "utf8")).client_payload;
  const path = process.env.GITHUB_EVENT_PATH;
  const event = path && existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {};
  if (event.client_payload) return event.client_payload;
  // "Run workflow" button: test DM to the user id typed in
  const inputs = event.inputs || {};
  return { status: inputs.status || "queued", userId: Number(inputs.roblox_user_id) || 1, name: "test", amount: 1000, discord: inputs.discord_username || undefined };
}

const fmt = (n) => Math.floor(Number(n) || 0).toLocaleString("en-US");

function message(p) {
  const amount = fmt(p.amount);
  const who = p.display || p.name || "there";
  if (p.status === "paid") {
    return {
      embeds: [
        {
          title: "✅ Your Robux has been paid out!",
          description: `Hey ${who}, your cash out of **R$ ${amount}** has been sent to your Roblox account by group payout. Thanks for playing!`,
          color: 0x4ade80,
          fields: p.passId ? [{ name: "Gamepass", value: `${p.passName || "Gamepass"} (${p.passId})`, inline: true }] : [],
          footer: { text: "Donate a Dev" },
          timestamp: new Date().toISOString(),
        },
      ],
    };
  }
  return {
    embeds: [
      {
        title: "⏳ Your payout has been added to the queue",
        description: `Hey ${who}, your cash out of **R$ ${amount}** is in the queue.\nIt's paid by group payout, you'll get another DM here when it's sent.`,
        color: 0x38bdf8,
        fields: p.passId ? [{ name: "Gamepass", value: `${p.passName || "Gamepass"} (${p.passId})`, inline: true }] : [],
        footer: { text: "Donate a Dev" },
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

// Roblox user id -> Discord user id, through Bloxlink (the player must be verified in DISCORD_GUILD_ID)
async function discordIdFor(robloxId) {
  const url = `${BLOXLINK_BASE}/guilds/${DISCORD_GUILD_ID}/roblox-to-discord/${robloxId}`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(url, { headers: { Authorization: BLOXLINK_API_KEY } });
    const text = await res.text();
    if (res.status === 429 && attempt < 3) {
      await new Promise((r) => setTimeout(r, 2000 * attempt));
      continue;
    }
    if (res.status === 401 || res.status === 403) throw new Error(`Bloxlink refused the API key (${res.status}): ${text}`);
    let body = {};
    try {
      body = JSON.parse(text);
    } catch {}
    const ids = body.discordIDs || body.discordIds || (body.discordID ? [body.discordID] : []);
    if (res.ok && ids.length > 0) return String(ids[0]);
    warn(`Roblox user ${robloxId} isn't linked through Bloxlink in this server (Bloxlink said ${res.status}: ${text.slice(0, 200)})`);
    return null;
  }
  return null;
}

async function discord(path, body, method = "POST") {
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(`${DISCORD_API}${path}`, {
      method,
      headers: { Authorization: `Bot ${DISCORD_BOT_TOKEN}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 429) {
      const wait = (await res.json().catch(() => ({}))).retry_after || 1;
      await new Promise((r) => setTimeout(r, Math.ceil(wait * 1000)));
      continue;
    }
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }
  return { ok: false, status: 429, data: {} };
}

// typed Discord username (or numeric id) -> Discord user id, if they're a member of DISCORD_GUILD_ID
async function discordIdFromName(typed) {
  const name = String(typed).trim().replace(/^@/, "").toLowerCase();
  if (/^\d{17,20}$/.test(name)) return name;
  const res = await discord(`/guilds/${DISCORD_GUILD_ID}/members/search?query=${encodeURIComponent(name)}&limit=25`, undefined, "GET");
  if (!res.ok) {
    if (res.status === 401) throw new Error("Discord refused the bot token (401)");
    warn(`Couldn't search the server's members for "${name}": ${res.status} ${JSON.stringify(res.data)} (is the bot in the server, with Server Members Intent on?)`);
    return null;
  }
  const members = Array.isArray(res.data) ? res.data : [];
  const exact = members.find((m) => (m.user?.username || "").toLowerCase() === name);
  if (exact) return exact.user.id;
  // their display name / nickname, only if exactly one member has it
  const byDisplay = members.filter((m) => [m.nick, m.user?.global_name].some((n) => (n || "").toLowerCase() === name));
  if (byDisplay.length === 1) return byDisplay[0].user.id;
  warn(`No member named "${name}" in the server (typed at cash out)`);
  return null;
}

const p = loadPayload() || {};
const robloxId = Number(p.userId);
if (!robloxId || !["queued", "paid"].includes(p.status)) {
  console.log("Nothing to send:", JSON.stringify(p));
  process.exit(0);
}
const msg = message(p);
if (dry) {
  console.log(JSON.stringify(msg, null, 2));
  process.exit(0);
}
const missing = ["DISCORD_BOT_TOKEN", "DISCORD_GUILD_ID"].filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Missing repo secrets: ${missing.join(", ")}`);
  process.exit(1);
}

let discordId = null;
if (BLOXLINK_API_KEY) discordId = await discordIdFor(robloxId);
if (!discordId && p.discord) discordId = await discordIdFromName(p.discord);
if (!discordId) {
  if (!BLOXLINK_API_KEY && !p.discord) warn(`${p.name} (${robloxId}) didn't type a Discord username, and there's no Bloxlink key`);
  process.exit(0);
}

const dm = await discord("/users/@me/channels", { recipient_id: discordId });
if (!dm.ok) {
  if (dm.status === 401) throw new Error("Discord refused the bot token (401)");
  warn(`Couldn't open a DM with ${discordId}: ${dm.status} ${JSON.stringify(dm.data)}`);
  process.exit(0);
}
const sent = await discord(`/channels/${dm.data.id}/messages`, { ...msg, allowed_mentions: { parse: [] } });
if (!sent.ok) {
  // 50007 = they don't share a server with the bot, or they turned off DMs from server members
  warn(`Couldn't DM ${p.name} (${robloxId}): ${sent.status} ${JSON.stringify(sent.data)}`);
  process.exit(0);
}
console.log(`DM sent to ${p.name} (${robloxId}): ${p.status}`);
