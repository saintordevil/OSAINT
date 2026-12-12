# OSAINT

Reveal public identity signals behind share, invite, clip, playlist, profile, booking, and event links across 86 platforms. OSAINT is an interactive terminal tool and CLI by **[Saint](https://github.com/saintordevil)** that separates genuine sharer/referral signals from contextual identities like owners, hosts, and clippers.

**[Start here](#start-here)** · **[Previews](#previews)** · **[Supported platforms](#supported-platforms)** · **[CLI & notes](#cli-and-technical-notes)**

## Start here

### Manual install

1. Install **Node.js 20+** on Windows, macOS, or Linux ([Node.js downloads](https://nodejs.org/)). On Windows, Windows Terminal is recommended.
2. Clone the repository and install its packages:

```bash
git clone https://github.com/saintordevil/OSAINT.git
cd OSAINT
npm install
```

3. Launch the interactive terminal UI with `node osaint.js` (or double-click `Start.cmd` on Windows), or pass a quoted link directly for a one-shot lookup:

```bash
node osaint.js
node osaint.js "https://stackoverflow.com/q/11227809/22656"
node osaint.js "https://open.spotify.com/playlist/3cEYpjA9oz9GiPac4AsH4n" --json
node osaint.js "https://discord.new/2TffvPucqHkN" -q --json
```

### Install with an AI agent

Paste this prompt into your AI coding agent:

> Clone https://github.com/saintordevil/OSAINT.git into a local folder, check that Node.js 20+ is installed, run `npm install`, verify the installation with `node osaint.js --test`, and show me how to launch the interactive TUI or run a one-shot `--json` link lookup.

## Previews

Click any preview to view it at full size. All captures show live lookups against public, non-personal links (Stack Overflow, Spotify, Discord templates, and GitHub commits).

<table align="center" width="100%">
<tr><th width="50%">Live Link Lookups</th><th width="50%">F1-F8 Navigation &amp; Themes</th></tr>
<tr><td width="50%" align="center" valign="top"><a href="assets/preview-lookups.gif"><img src="assets/preview-lookups.gif" width="100%" alt="OSAINT running live lookups on public share links and displaying decoded results"></a></td><td width="50%" align="center" valign="top"><a href="assets/preview-navigation.gif"><img src="assets/preview-navigation.gif" width="100%" alt="OSAINT F1 through F8 keyboard navigation, multi-page rotation, and live color palette switching"></a></td></tr>
<tr><td width="50%" valign="top">Pasting any supported URL auto-switches to <strong>F2 Result</strong> while loading, flashes on completion, and groups public fields under <strong>Identity</strong> and <strong>Link Details</strong>.</td><td width="50%" valign="top">Jump directly across <strong>F1 Home</strong> through <strong>F8 Help</strong>. Pressing the same F-key again rotates multi-page views, and <strong>JSON</strong> toggles raw output.</td></tr>
</table>

<table align="center" width="100%">
<tr><th width="50%">Decoded Identity Result</th><th width="50%">Live Color Palettes</th></tr>
<tr><td width="50%" align="center" valign="top"><a href="assets/preview-result.png"><img src="assets/preview-result.png" width="100%" alt="OSAINT F2 Result screen showing decoded Stack Exchange referral_account identity and link details"></a></td><td width="50%" align="center" valign="top"><a href="assets/preview-palettes.png"><img src="assets/preview-palettes.png" width="100%" alt="OSAINT F5 Colors screen showing all 9 live color palettes with Violet active"></a></td></tr>
<tr><td width="50%" valign="top">Every lookup tags <code>identity_role</code> and <code>is_sharer_identity</code> so referral or sharer signals stay distinct from owners, hosts, and targets.</td><td width="50%" valign="top">Switch live between <strong>9 color palettes</strong>, <strong>13 ASCII banners</strong>, and <strong>52 loading/idle animations</strong> inside the TUI or via CLI flags.</td></tr>
</table>

## Supported platforms

OSAINT routes **86 modules** across eight categories. Run `node osaint.js --list` or press **F3** in the TUI to browse or filter every module live.

| Category | Count | Platforms |
|---|---:|---|
| **Social, Video, Music & Chat** | 20 | TikTok, Instagram, YouTube, Spotify, Discord, Snapchat, Twitch Clips, Kick Clips, Reddit, Bluesky, Pinterest, SoundCloud, Deezer, BandLab, Mixcloud, Suno, Vimeo, Dailymotion, Flickr, Tenor |
| **Cloud, Docs, AI & Collab** | 10 | Google Photos, Apple iCloud, Microsoft SharePoint, OneDrive Personal, Microsoft Teams, Notion, Trello, Claude, Perplexity, Loom |
| **Developer & Creator** | 11 | GitHub Gist, GitHub Commit, Stack Exchange, CodeSandbox, CodePen, DEV Community, Substack, Sketchfab, Civitai, Scratch, Kahoot |
| **Gaming & Community** | 10 | Steam Invite, Steam Trade, Roblox, Medal.tv, GeoGuessr, Chess.com, Lichess, Speedrun.com, Modrinth, VRChat |
| **Chinese Platforms & Chat** | 7 | Xiaohongshu/RED, Bilibili, Baidu Pan, NetEase Cloud Music, Zhihu, QQ Contact, WhatsApp |
| **Events & Crowdfunding** | 10 | Partiful, Lu.ma, Eventbrite, Ticket Tailor, Humanitix, Meetup, TicketLeap, Eventzilla, Universe, Kickstarter |
| **Payments & Profile Hubs** | 12 | Cash App, Venmo, PayPal.Me, Monzo.me, Ko-fi, Buy Me a Coffee, Patreon, Linktree, Beacons, Solo.to, About.me, Gravatar |
| **Booking & Scheduling** | 6 | Calendly, Cal.com, TidyCal, YouCanBookMe, SavvyCal, Acuity Scheduling |

## CLI and technical notes

<details>
<summary><strong>CLI commands &amp; customization</strong></summary>

```bash
node osaint.js --help               # CLI reference
node osaint.js --list               # List all 86 routed modules
node osaint.js --test               # Run built-in 86-module self-test
node osaint.js --colors             # Preview all 9 color palettes
node osaint.js --set-color=violet   # Save color preset (1-9 or name)
node osaint.js --banner             # Preview all 13 ASCII banners
node osaint.js --set-banner=1       # Save banner style (1-13)
node osaint.js --animations         # Browse all 52 loading/idle animations
node osaint.js --set-loading=N      # Save loading animation (1-52)
node osaint.js --set-idle=N         # Save idle animation (1-52)
```

</details>

<details>
<summary><strong>Attribution roles &amp; deliberately unsupported links</strong></summary>

Every result sets `identity_role` and `is_sharer_identity`, separating genuine sharer/referral signals (`actual_sharer`, `sharer_account`, `referral_account`, `sharer_signal`) from contextual identities such as owners, hosts, clippers, invite creators, and profile targets. A URL only proves what it encodes; query parameters and path IDs can be edited manually, so corroborate important findings independently.

- **Ordinary YouTube Watch & Shorts (`si`/`is`):** Opaque 96-bit tokens that do not publicly resolve to a sharer. OSAINT supports YouTube Clips, user `PL...` playlists, and `/post/Ugkx...` community posts.
- **Ordinary Spotify track, album & artist links (`si`/`dlsi`):** Opaque tracking parameters do not resolve publicly. OSAINT supports Wrapped share cards (`actual_sharer`), public user playlists, user profiles, and `spotify.link`/`spoti.fi` short links.
- **Telegram invite hashes:** Current invite hashes are opaque lookup values and public metadata does not expose the creator; OSAINT rejects them rather than guessing from raw Base64 bytes.
- **Owner-only content URLs:** Ordinary post or media URLs are not labeled as sharer evidence merely because they contain the author's handle.

</details>

<details>
<summary><strong>Safety, limits, and network bounds</strong></summary>

- **Input validation:** Accepts one complete link per command, including bare hostnames, protocol-relative URLs, and whole links wrapped in quotes, backticks, angle brackets, or Markdown (`[label](https://...)`). Rejects embedded URLs, credentials, non-HTTPS schemes, non-default ports, and lookalike hosts.
- **Network & SSRF limits:** Native HTTP requests enforce a 15-second budget, a streaming 5 MiB download cap, a 5-redirect limit, and IP preflight checks blocking local, private, link-local, multicast, and documentation ranges. Short-link modules restrict redirects to expected platform hosts.
- **Fail-closed & zero telemetry:** Dynamic parsers fail closed when a page exposes no attributable identity. Output strips terminal control sequences, non-interactive/`--json` runs skip cosmetic delays, and no authentication or telemetry is used.

</details>

## Author and license

Created by **[Saint](https://github.com/saintordevil)**. Released under the MIT License.
