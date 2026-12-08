// Builds the HTML for one donation card (1200 x 500). Styled like Donate a Dev's UI:
// Fredoka text with thick outlines, white panels, green/pink gradient pills, the game's
// donation tier colours, and a pastel low-poly island scene behind it.
import { readFileSync } from "node:fs";

// Same tiers as GameConfig.DonationTiers in the game
const TIERS = [
  { min: 1000000, color: "#ff4d8d" }, // hot pink
  { min: 100000, color: "#fbbf24" }, // gold
  { min: 10000, color: "#c084fc" }, // purple
  { min: 1000, color: "#38bdf8" }, // sky blue
  { min: 100, color: "#fb923c" }, // orange
  { min: 0, color: "#4ade80" }, // green
];

export const WIDTH = 1200;
export const HEIGHT = 500;

export function tierColor(amount) {
  return (TIERS.find((t) => amount >= t.min) || TIERS[TIERS.length - 1]).color;
}

function shade(hex, amount) {
  // amount < 0 darkens, > 0 lightens
  const n = parseInt(hex.slice(1), 16);
  const mix = (c) => Math.round(amount < 0 ? c * (1 + amount) : c + (255 - c) * amount);
  const r = mix((n >> 16) & 255), g = mix((n >> 8) & 255), b = mix(n & 255);
  return "#" + [r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("");
}

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const formatAmount = (n) => Math.floor(Number(n) || 0).toLocaleString("en-US");

// the official Robux icon (white PNG from Roblox Studio's content folder), tinted to the tier colour
const ROBUX_PNG = `data:image/png;base64,${readFileSync(new URL("./assets/robux.png", import.meta.url)).toString("base64")}`;
const robuxIcon = (size, fill, stroke) => `
<div class="rbx-wrap" style="--o:${stroke}"><div class="rbx" style="width:${size}px;height:${size}px;background:${fill}"></div></div>`;

const verifiedBadge = `
<svg class="verified" viewBox="0 0 24 24"><path fill="#1d9bf0" d="M12 1.5l2.6 1.9 3.2-.2 1 3 2.6 1.9-1 3 1 3-2.6 1.9-1 3-3.2-.2L12 22.5l-2.6-1.9-3.2.2-1-3-2.6-1.9 1-3-1-3 2.6-1.9 1-3 3.2.2z"/><path fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="M7.5 12.3l3 3 6-6.3"/></svg>`;

const silhouette = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#d7d7de"/><circle cx="50" cy="40" r="18" fill="#9a9aa6"/><path d="M18 92c4-20 18-30 32-30s28 10 32 30z" fill="#9a9aa6"/></svg>`
)}`;

// pastel low-poly islands along the bottom (the game's map palette)
const scene = `
<svg class="scene" viewBox="0 0 1200 500" preserveAspectRatio="none">
  <defs>
    <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#9ff0ff"/><stop offset="1" stop-color="#3fc6ec"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="500" fill="url(#sea)"/>
  <g opacity="0.35" stroke="#ffffff" stroke-width="4" stroke-linecap="round" fill="none">
    <path d="M80 120 q20 -10 40 0 t40 0"/><path d="M980 90 q20 -10 40 0 t40 0"/>
    <path d="M520 70 q15 -8 30 0 t30 0"/><path d="M1080 200 q15 -8 30 0 t30 0"/>
  </g>
  <!-- left island -->
  <polygon points="-20,500 -20,380 60,330 150,360 210,420 230,500" fill="#d98783"/>
  <polygon points="60,330 150,360 120,410 40,400" fill="#e9a29d"/>
  <polygon points="-20,380 60,330 40,400" fill="#c97470"/>
  <polygon points="90,340 160,300 240,330 200,370 130,365" fill="#c8e27d"/>
  <polygon points="160,300 240,330 200,370" fill="#a9cd5d"/>
  <!-- middle sand bar -->
  <polygon points="330,500 400,455 560,440 700,450 850,470 900,500" fill="#f3d9b5"/>
  <polygon points="400,455 560,440 520,470" fill="#f9e6c9"/>
  <!-- right island -->
  <polygon points="980,500 1010,400 1090,350 1180,360 1230,420 1230,500" fill="#d98783"/>
  <polygon points="1090,350 1180,360 1150,420 1060,410" fill="#e9a29d"/>
  <polygon points="1040,360 1110,320 1190,335 1160,380 1080,385" fill="#c8e27d"/>
  <polygon points="1110,320 1190,335 1160,380" fill="#a9cd5d"/>
  <polygon points="1010,400 1060,410 1030,460" fill="#c97470"/>
</svg>`;

function nameSize(text, base, min, perChar) {
  const len = [...String(text)].length;
  return Math.max(min, Math.min(base, base - (len - 10) * perChar));
}

function personBlock(p, avatar, side, color) {
  const display = p.display || p.name || "someone";
  return `
  <div class="person ${side}">
    <div class="ring" style="background:${color}">
      <div class="avatar"><img src="${avatar || silhouette}"/></div>
    </div>
    <div class="nameplate">
      <div class="display" style="font-size:${nameSize(display, 36, 24, 1.4)}px"><span class="dn">${esc(display)}</span>${p.verified ? verifiedBadge : ""}</div>
      <div class="user">@${esc(p.name)}</div>
    </div>
  </div>`;
}

export function cardHtml(d, avatars) {
  const amount = Math.floor(Number(d.amount) || 0);
  const color = tierColor(amount);
  const dark = shade(color, -0.55);
  const isGift = d.kind === "gift";
  const amountText = formatAmount(amount);
  const amountSize = amountText.length > 9 ? 84 : amountText.length > 6 ? 100 : 118;
  const action = isGift ? "GIFTED TO" : "DONATED TO";
  const pillClass = isGift ? "pill pink" : "pill green";
  let extra = "";
  if (d.kind === "plus") extra = "via Roblox Plus";
  else if (d.kind === "item") extra = d.item ? `bought ${esc(d.item)}` : "bought a booth item";
  const count = Number(d.count) || 1;

  return `<!doctype html>
<html><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&display=block" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: ${WIDTH}px; height: ${HEIGHT}px; background: transparent; overflow: hidden; }
  body { font-family: "Fredoka", "Segoe UI", sans-serif; font-weight: 600; padding: 10px; }
  .card {
    position: relative; width: 100%; height: 100%; border-radius: 44px; overflow: hidden;
    border: 8px solid #ffffff; box-shadow: 0 0 0 6px ${dark};
  }
  .scene { position: absolute; inset: 0; width: 100%; height: 100%; }
  .outline { -webkit-text-stroke: var(--sw, 10px) var(--sc, ${dark}); paint-order: stroke fill; color: #fff; }

  .top { position: absolute; top: 26px; left: 30px; right: 30px; display: flex; justify-content: space-between; align-items: center; }
  .live {
    display: flex; align-items: center; gap: 12px; padding: 8px 22px 8px 16px; border-radius: 999px;
    background: linear-gradient(180deg, #ff69cb, #ff3c3c); border: 4px solid #992424;
    font-size: 26px; letter-spacing: 1px; --sc: #992424; --sw: 7px;
  }
  .dot { width: 18px; height: 18px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 4px rgba(255,255,255,.45); }
  .brand { font-size: 32px; --sc: #2a6f8a; --sw: 8px; font-weight: 700; }

  .person { position: absolute; top: 92px; width: 300px; display: flex; flex-direction: column; align-items: center; }
  .person.left { left: 38px; } .person.right { right: 38px; }
  .ring { width: 236px; height: 236px; border-radius: 50%; padding: 10px; box-shadow: 0 10px 0 rgba(0,0,0,.18); }
  .avatar { width: 100%; height: 100%; border-radius: 50%; background: #ffffff; border: 8px solid #ffffff; overflow: hidden; }
  .avatar img { width: 100%; height: 100%; object-fit: cover; display: block; background: linear-gradient(180deg, #ffffff, #e6e6ec); }
  .nameplate {
    margin-top: -18px; position: relative; max-width: 300px; padding: 8px 22px 10px; border-radius: 22px;
    background: #ffffff; border: 4px solid #2e2e36; text-align: center; box-shadow: 0 6px 0 rgba(0,0,0,.2);
  }
  .display { color: #18181d; font-weight: 700; line-height: 1.1; display: flex; align-items: center; justify-content: center; gap: 6px; max-width: 252px; }
  .dn { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .verified { width: 0.8em; height: 0.8em; flex: none; }
  .user { font-weight: 500; max-width: 252px; font-size: 20px; color: #6b6b78; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

  .middle { position: absolute; left: 330px; right: 330px; top: 108px; display: flex; flex-direction: column; align-items: center; }
  .amount { display: flex; align-items: center; gap: 14px; }
  .amount .num { font-size: ${amountSize}px; line-height: 1; font-weight: 700; --sw: 16px; color: ${color}; -webkit-text-stroke: 16px ${dark}; paint-order: stroke fill; text-shadow: 0 8px 0 ${dark}; }
  .rbx-wrap { filter: drop-shadow(2.5px 0 0 var(--o)) drop-shadow(-2.5px 0 0 var(--o)) drop-shadow(0 2.5px 0 var(--o)) drop-shadow(0 -2.5px 0 var(--o)) drop-shadow(0 7px 0 var(--o)); }
  .rbx { -webkit-mask: url(${ROBUX_PNG}) center / contain no-repeat; mask: url(${ROBUX_PNG}) center / contain no-repeat; }
  .pill {
    margin-top: 22px; padding: 10px 34px 12px; border-radius: 999px; font-size: 36px; font-weight: 700; letter-spacing: 1px;
    box-shadow: 0 6px 0 rgba(0,0,0,.2);
  }
  .pill.green { background: linear-gradient(180deg, #a4ffb2, #6bffa9); border: 5px solid #409965; --sc: #409965; --sw: 9px; }
  .pill.pink { background: linear-gradient(180deg, #ff69cb, #ff3c3c); border: 5px solid #992424; --sc: #992424; --sw: 9px; }
  .meta { margin-top: 18px; display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }
  .chip { padding: 6px 16px; border-radius: 999px; background: rgba(255,255,255,.92); border: 3px solid #2e2e36; color: #2e2e36; font-size: 22px; font-weight: 600; max-width: 520px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style></head>
<body><div class="card">
  ${scene}
  <div class="top">
    <div class="live outline"><span class="dot"></span>LIVE DONATION</div>
    <div class="brand outline">Donate a Dev</div>
  </div>
  ${personBlock(d.donor || {}, avatars[d.donor?.id], "left", color)}
  ${personBlock(d.receiver || {}, avatars[d.receiver?.id], "right", color)}
  <div class="middle">
    <div class="amount">${robuxIcon(Math.round(amountSize * 0.95), color, dark)}<span class="num">${amountText}</span></div>
    <div class="${pillClass} outline">${action}</div>
    ${count > 1 || extra ? `<div class="meta">${count > 1 ? `<span class="chip">×${count} donations</span>` : ""}${extra ? `<span class="chip">${extra}</span>` : ""}</div>` : ""}
  </div>
</div></body></html>`;
}
