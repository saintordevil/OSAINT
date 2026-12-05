# OSAINT

OSAINT is a terminal link-attribution tool for public share, invite, clip, playlist, profile, booking, and event URLs across **86 routed modules**. It extracts public identifiers exposed by a supported link and classifies the relationship between that identity and the link.

Every result sets `identity_role` and `is_sharer_identity`, keeping genuine sharer/referral signals (`actual_sharer`, `sharer_account`, `referral_account`, `sharer_signal`) separate from contextual identities such as owners, hosts, clippers, invite creators, and profile targets. A URL only proves what it encodes; query parameters and path IDs can be edited manually, so preserve the original source and corroborate important conclusions independently.

## Install & launch

Requires **Node.js 20+** on Windows, macOS, or Linux (Windows Terminal recommended on Windows).

```bash
git clone https://github.com/saintordevil/OSAINT.git
cd OSAINT
npm install
```

Launch the interactive terminal UI with `node osaint.js` (or double-click `Start.cmd` on Windows), or pass a quoted URL directly for one-shot lookups and `--json` automation:

```bash
# Interactive TUI (Vein Split layout with F1-F8 navigation & 9 color palettes)
node osaint.js

# One-shot lookups (always wrap URLs in quotes)
node osaint.js "https://stackoverflow.com/q/11227809/22656"
node osaint.js "https://open.spotify.com/playlist/3cEYpjA9oz9GiPac4AsH4n" --json
node osaint.js "https://discord.new/2TffvPucqHkN" -q --json
```

<details>
<summary><strong>Interactive Previews</strong></summary>

Click either preview to view it at full size. Previews show real live lookups against public non-personal links (Stack Overflow, Spotify, Discord templates, and GitHub commits).

### Live Link Lookups

<a href="assets/preview-lookups.gif"><img src="assets/preview-lookups.gif" width="100%" alt="OSAINT running live lookups on public share links and displaying decoded results"></a>

Pasting any supported URL auto-switches to **F2 Result** while loading, flashes the result indicator on completion, and organizes extracted metadata under **Identity** and **Link Details**.

### Keyboard Navigation (F1-F8)

<a href="assets/preview-navigation.gif"><img src="assets/preview-navigation.gif" width="100%" alt="OSAINT F1 through F8 keyboard navigation, multi-page rotation, and live color palette switching"></a>

Jump directly between **F1 Home**, **F2 Result**, **F3 List**, **F4 History**, **F5 Colors**, **F6 Banner**, **F7 Anim**, and **F8 Help**. Pressing the same F-key again on any multi-page view rotates through its pages automatically.

</details>

## Highlights

<table align="center" width="100%">
<tr><th width="50%">Interactive TUI &amp; F1-F8 controls</th><th width="50%">Customizable palettes &amp; banners</th></tr>
<tr><td width="50%" valign="top"><strong>F1-F8</strong> jump directly to Home, Result, List, History, Colors, Banner, Anim, and Help. Repeating an F-key rotates through multi-page views; lookups auto-switch to <strong>F2 Result</strong> with a completion flash, and <strong>JSON</strong> toggles raw output.</td><td width="50%" valign="top">Switch live between <strong>9 color palettes</strong> (Blood, Scarlet, Ruby, Ember, Violet, Ice, Venom, Gold, Ghost), <strong>13 ASCII banners</strong>, and <strong>52 loading/idle animations</strong> from the TUI or CLI flags.</td></tr>
</table>

<table align="center" width="100%">
<tr><th width="50%">86 modules with honest roles</th><th width="50%">Hardened parsing &amp; network bounds</th></tr>
<tr><td width="50%" valign="top">Covers social, video, music, cloud, developer, gaming, Chinese platforms, events, payments, and booking links. Accepts bare hosts, protocol-relative URLs, and Markdown/quote/backtick wrappers consistently.</td><td width="50%" valign="top">Strict HTTPS and host/path allowlists, 15s request budgets, 5 MiB caps, 5-redirect limits, SSRF IP preflighting, terminal control-sequence sanitization, and zero authentication or telemetry.</td></tr>
</table>

## Supported modules (86)

| Category | Count | Platforms |
|---|---:|---|
| **Social, Video, Music & Chat** | 20 | TikTok, Instagram, YouTube, Spotify, Discord, Snapchat, Twitch Clips, Kick Clips, Reddit, Bluesky, Pinterest, SoundCloud, Deezer, BandLab, Mixcloud, Suno, Vimeo, Dailymotion, Flickr, Tenor |
| **Cloud, Docs, AI & Collab** | 10 | Google Photos, Apple iCloud, Microsoft SharePoint, OneDrive Personal, Microsoft Teams, Notion, Trello, Claude, Perplexity, Loom |
| **Developer & Creator** | 11 | GitHub Gist, GitHub Commit, Stack Exchange, CodeSandbox, CodePen, DEV Community, Substack, Sketchfab, Civitai, Scratch, Kahoot |
| **Gaming & Community** | 10 | Steam Invite, Steam Trade, Roblox, Medal.tv, GeoGuessr, Chess.com, Lichess, Speedrun.com, Modrinth, VRChat |
| **Chinese Platforms & Chat** | 7 | Xiaohongshu / RED, Bilibili, Baidu Pan, NetEase Cloud Music, Zhihu, QQ Contact, WhatsApp |
| **Events & Crowdfunding** | 10 | Partiful, Lu.ma, Eventbrite, Ticket Tailor, Humanitix, Meetup, TicketLeap, Eventzilla, Universe, Kickstarter |
| **Payments & Profile Hubs** | 12 | Cash App, Venmo, PayPal.Me, Monzo.me, Ko-fi, Buy Me a Coffee, Patreon, Linktree, Beacons, Solo.to, About.me, Gravatar |
| **Booking & Scheduling** | 6 | Calendly, Cal.com, TidyCal, YouCanBookMe, SavvyCal, Acuity Scheduling |

<details>
<summary><strong>Full 86-module reference</strong></summary>

"Role" is the default `identity_role` reported by that module (individual sub-routes such as Spotify playlists or Discord templates refine the role dynamically).

| Platform | Default Role | Public Signal |
|---|---|---|
| **TikTok** | `sharer_account` | Mobile share-page `shareUser` payload on `vm`/`vt`/`/t/` links when profile sharing is enabled |
| **Instagram** | `sharer_account` | Sharer metadata exposed on reels, posts, `instagr.am`, and `/share/` links (normalizes rotated share params) |
| **YouTube** | `clip_creator` | Legacy Clip creator (`clipAttributionRenderer`), user `PL...` playlist owner, and `/post/Ugkx...` community author |
| **Spotify** | `actual_sharer` | Wrapped share cards (`shareData.sender_name`), plus public playlist owners, user profiles, and short links |
| **Discord** | `invite_creator` | Public invite API inviter object and `discord.new` server template creator |
| **Snapchat** | `profile_target` | Public profile metadata behind `t.snapchat.com`, `/t/`, and `/add/` links |
| **Twitch Clips** | `clip_creator` | Clipper account returned by public Twitch clip data |
| **Kick Clips** | `clip_creator` | Clipper metadata returned by public Kick clip pages/API |
| **Reddit** | `sharer_signal` | Experimental: emits only when a `/r/`, `/u/`, or `/user/` `/s/{id}` share exposes a sharer field; fails closed otherwise |
| **Bluesky** | `share_creator` | Public DID, handle, and profile behind `go.bsky.app` starter packs and post share links |
| **Pinterest** | `sharer_account` | Public invite metadata associated with `pin.it` and `/sent/?invite_code=` shares |
| **SoundCloud** | `share_owner` | Account hydration behind `on.soundcloud.com`, `soundcloud.app.goo.gl`, track, set, and private `/s-` share links |
| **Deezer** | `playlist_owner` | Creator profile behind public playlists, `link.deezer.com/s/`, and `deezer.page.link` short links |
| **BandLab** | `share_creator` | Creator account behind public BandLab post share links |
| **Mixcloud** | `share_owner` | Uploader profile metadata behind public Mixcloud mix URLs |
| **Suno** | `sharer_account` | Public account associated with a `suno.com/s/` share code |
| **Vimeo** | `video_owner` | Creator profile metadata behind Vimeo video and player share links |
| **Dailymotion** | `video_owner` | Channel owner metadata behind `dai.ly` and `dailymotion.com/video/` links |
| **Flickr** | `photo_owner` | Base58-decoded photo ID and photographer metadata behind `flic.kr/p/` and Flickr photo links |
| **Tenor** | `upload_owner` | Uploader account metadata on public Tenor GIF view links |
| **Google Photos** | `album_owner` | Owner actor exposed by `photos.app.goo.gl` and public shared album links |
| **Apple iCloud** | `album_owner` | Owner display name exposed by public iCloud Shared Album webstreams |
| **Microsoft SharePoint** | `sharepoint_owner` | Personal-site slug and clearly labeled heuristic `email_candidate` |
| **OneDrive Personal** | `storage_owner` | Personal storage CID or resource owner container (`onedrive.live.com`, `1drv.ms`) |
| **Microsoft Teams** | `meeting_organizer` | Organizer and tenant IDs decoded from the meeting `context` payload |
| **Notion** | `page_owner` | Public shared page workspace/creator metadata (`notion.so`, `*.notion.site`) |
| **Trello** | `board_owner` | Public board (`/b/`) and card (`/c/`) creator/member metadata |
| **Claude** | `share_creator` | Creator metadata on a public shared conversation (`claude.ai/share/`) |
| **Perplexity** | `thread_author` | Author metadata on a public search thread |
| **Loom** | `recording_owner` | Recording owner metadata in public page state |
| **GitHub Gist** | `share_creator` | Public Gist owner profile metadata |
| **GitHub Commit** | `commit_author` | Author handle, name, and public commit email on commit and PR-commit URLs |
| **Stack Exchange** | `referral_account` | Unsigned user ID appended by built-in `/q/` and `/a/` share links (API-confirmed best effort) |
| **CodeSandbox** | `sandbox_creator` | Author metadata on public sandboxes and devboxes |
| **CodePen** | `pen_creator` | Author metadata on `codepen.io` and `cdpn.io` short links |
| **DEV Community** | `article_author` | Author profile metadata on public DEV articles |
| **Substack** | `referral_account` | Referral account exposed in note preload data or `?r=` share links |
| **Sketchfab** | `model_creator` | Model author metadata behind `skfb.ly` and 3D model share links |
| **Civitai** | `model_creator` | Creator account metadata on public model pages |
| **Scratch** | `project_creator` | Author account metadata on public Scratch projects |
| **Kahoot** | `share_creator` | Quiz creator metadata behind `create`/`play.kahoot.it` details, share, and lobby links |
| **Steam Invite** | `invite_creator` | Offline Friend Code -> SteamID64 decode + public profile XML on `s.team/p/` quick invites |
| **Steam Trade** | `trade_offer_owner` | Offline `partner` -> SteamID64 decode + token + public profile XML on trade-offer URLs |
| **Roblox** | `creator_account` | Creator/owner metadata on Roblox game, group, community, and profile URLs |
| **Medal.tv** | `clip_creator` | Recorder or poster metadata in public clip data |
| **GeoGuessr** | `map_creator` | Creator account metadata on public maps and challenge links |
| **Chess.com** | `profile_target` | Public player profile and ID metadata |
| **Lichess** | `game_player` | Player identities on public Lichess game and profile links |
| **Speedrun.com** | `run_player` | Runner profile metadata on public run share links |
| **Modrinth** | `project_owner` | Team/author metadata on public Modrinth projects |
| **VRChat** | `world_creator` | World author metadata on public VRChat world and launch links |
| **Xiaohongshu / RED** | `sharer_account` | Valid `appuid` on a content URL with a companion app-share marker |
| **Bilibili** | `sharer_account` | Numeric `mid` or `share_mid` on a content URL or `b23.tv` link with a companion app-share marker |
| **Baidu Pan** | `share_owner` | `uk` owner ID in supported legacy Netdisk share links |
| **NetEase Cloud Music** | `sharer_account` | `userid` on recognized content or hash routes with best-effort profile enrichment |
| **Zhihu** | `sharer_account` | Valid legacy `utm_member` identifier |
| **QQ Contact** | `recipient_account` | Target QQ UIN in a `wpa.qq.com` contact URL |
| **WhatsApp** | `recipient_account` | Target phone number in a `wa.me` or `api.whatsapp.com` click-to-chat URL |
| **Partiful** | `event_host` | Host account exposed by `partiful.com/e/` and `go.partiful.com` invites |
| **Lu.ma** | `event_host` | Host account exposed by public `lu.ma` / `luma.com` event pages |
| **Eventbrite** | `event_organizer` | Organizer metadata on public event pages |
| **Ticket Tailor** | `event_organizer` | Box-office owner slug and event metadata (`tickettailor.com`, `buytickets.at`) |
| **Humanitix** | `event_organizer` | Organizer metadata on public event pages |
| **Meetup** | `event_organizer` | Group, event, and host metadata on public event pages |
| **TicketLeap** | `event_organizer` | Organizer slug and event ID in public event URLs |
| **Eventzilla** | `event_organizer` | Organizer metadata on public event pages |
| **Universe** | `event_organizer` | Organizer metadata on public event pages |
| **Kickstarter** | `project_creator` | Creator profile metadata on `kickstarter.com` and `kck.st` short links |
| **Cash App** | `profile_target` | Cashtag and public metadata in a `cash.app/$tag` URL |
| **Venmo** | `profile_target` | Username or numeric `user_id` in a profile or QR code URL |
| **PayPal.Me** | `profile_target` | Payment profile handle and public metadata |
| **Monzo.me** | `profile_target` | Payment profile handle and public metadata |
| **Ko-fi** | `profile_target` | Creator profile handle and public metadata |
| **Buy Me a Coffee** | `profile_target` | Creator profile handle and public metadata |
| **Patreon** | `profile_target` | Creator profile handle and public metadata |
| **Linktree** | `profile_target` | Profile handle and public metadata |
| **Beacons** | `profile_target` | Profile handle and public metadata |
| **Solo.to** | `profile_target` | Profile handle and public metadata |
| **About.me** | `profile_target` | Profile handle and public metadata |
| **Gravatar** | `profile_target` | Profile handle or email hash metadata (`gravatar.com`) |
| **Calendly** | `booking_owner` | Scheduling owner slug and public metadata |
| **Cal.com** | `booking_owner` | Scheduling owner username and public metadata |
| **TidyCal** | `booking_owner` | Booking owner slug and public title metadata |
| **YouCanBookMe** | `booking_owner` | Booking owner subdomain and public metadata |
| **SavvyCal** | `booking_owner` | Booking owner slug and public metadata |
| **Acuity Scheduling** | `booking_owner` | Numeric `owner` ID in `acuityscheduling.com` / `*.as.me` scheduling URLs |

</details>

## Deliberately unsupported cases

- **Ordinary YouTube Watch & Shorts links (`si` / `is`):** YouTube's `si` and `is` share tokens are opaque 96-bit server-side values that do not publicly resolve to the person who shared the link. OSAINT supports YouTube Clips (clip creator), user `PL...` playlists (playlist owner), and `/post/Ugkx...` community posts (post author).
- **Ordinary Spotify track, album & artist links (`si` / `dlsi`):** Opaque `si` and `dlsi` tracking parameters do not resolve publicly to a sharer account. OSAINT supports Spotify Wrapped share cards (`actual_sharer`), public user playlists, user profiles, and `spotify.link` / `spoti.fi` short links.
- **Telegram invite hashes:** Current invite hashes are opaque lookup values and Telegram's public invite metadata does not expose the creator; OSAINT rejects them instead of guessing IDs from raw Base64 bytes.
- **Owner-only content URLs:** Ordinary post or media URLs are not mislabeled as sharer evidence merely because they contain the original author's username.

## CLI commands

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

<details>
<summary><strong>Safety, limits, and research notes</strong></summary>

- **Input validation:** Paste one complete link per command. OSAINT accepts bare hostnames, protocol-relative URLs, and whole links wrapped in quotes, backticks, angle brackets, or Markdown (`[label](https://...)`). HTML-escaped `&amp;` query separators are decoded once while percent-encoded tokens are preserved. Embedded URLs, credentials, non-HTTPS schemes, non-default ports, and lookalike hosts are rejected.
- **Network & SSRF limits:** Native HTTP requests enforce a 15-second total timeout, a streaming 5 MiB download cap, a 5-redirect limit, and IP preflight checks blocking local, private, link-local, multicast, and documentation ranges. Short-link modules restrict redirects to expected platform hosts. TLS-fingerprint requests share a 15-second budget, reject bodies over 5 MiB before parsing, and shut down shared TLS workers cleanly on exit.
- **Fail-closed & terminal safety:** Dynamic parsers fail closed when a response contains metadata without an attributable identity. Output is stripped of terminal control sequences, non-interactive/`--json` runs skip cosmetic delays, and no authentication or telemetry is used.
- **Research notes:** Public probing also evaluated Quora, Wattpad, Kwai/Kuaishou, Douyin, LINE, WeChat, Lemon8, and other platforms. Opaque analytics, device, install, campaign, and per-share tokens are intentionally excluded unless account semantics and a safe public resolution path can be demonstrated.

</details>

## License

MIT
