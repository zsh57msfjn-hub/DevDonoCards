# Donate a Dev: live donation cards for Discord

```
Roblox server ──(batch every 15 s)──► GitHub repository_dispatch ──► GitHub Action
                                                                     draws card PNGs (headless Chrome)
                                                                     posts them to the Discord webhook
```

Roblox servers can't post to Discord directly, so GitHub sits in between. Cards usually show up
in Discord 20–60 seconds after the donation, because a GitHub Action needs that long to start.

## Files

- `card.mjs`: the card design (HTML/CSS in the game's style: Fredoka font, outlined text, the game's donation tier colours, pastel island background)
- `render.mjs`: gets the Roblox avatars, screenshots each card with headless Chrome, posts to Discord (up to 10 cards per message)
- `.github/workflows/donation-card.yml`: runs `render.mjs` when the game sends donations
- `sample.json`: test donations (used by the "Run workflow" button and local previews)

## Setup

### 1. GitHub repo
Make a new repo (public is best: public repos get free Actions minutes. A private repo uses
about 1 minute per batch from your monthly allowance) and push these files to it.

### 2. Discord webhook
In Discord: Server Settings > Integrations > Webhooks > New Webhook, choose the channel, copy the URL.
In GitHub: repo > Settings > Secrets and variables > Actions > New repository secret
- Name: `DISCORD_WEBHOOK_URL`
- Value: the webhook URL

Cards go to a different channel by amount. Add one webhook per channel as its own secret:

| Secret | Donations |
|---|---|
| `DISCORD_WEBHOOK_URL` | 1–100 R$ (also used for any range whose secret is missing) |
| `DISCORD_WEBHOOK_URL_101` | 101–1,000 R$ |
| `DISCORD_WEBHOOK_URL_1001` | 1,001+ R$ |

Test it: repo > Actions > Donation card > Run workflow. The 4 sample cards (R$25, 250, 15,000, 1,000,000)
should land in their channels.

### 3. GitHub token for the game
GitHub > Settings > Developer settings > Fine-grained tokens > Generate new token
- Repository access: Only select repositories > this repo
- Permissions > Repository > Contents: Read and write (needed for repository_dispatch)

### 4. Roblox
- Creator Hub > your experience > Secrets > Create Secret
  - Name: `GithubDispatchToken`
  - Secret: the GitHub token
  - Domain: `api.github.com`
- In Studio, select `ServerScriptService.DiscordDonationFeed` and set its attribute
  `GithubRepo` to `yourname/yourrepo`.
- Publish the game.

### Script attributes (DiscordDonationFeed)
| Attribute | Default | What it does |
|---|---|---|
| `GithubRepo` | `OWNER/REPO` | where to send donations |
| `MinAmount` | `5` | smaller donations don't get a card |
| `IncludeGifts` | `true` | gifting island gifts get a pink "GIFTED TO" card |
| `SendInStudio` | `false` | in Studio the batch is only printed to Output unless this is on (Studio also needs the secret set under Game Settings > Security) |

Fake/test donations (owner fake spam, `DonationTestCommand`) never get a card.
Repeat donations from the same person to the same person within 15 seconds are combined
into one card ("×6 donations").

## Preview locally
```
node render.mjs sample.json --out out
```
Needs Node 18+ and Chrome or Edge (or set `CHROME_PATH`).
