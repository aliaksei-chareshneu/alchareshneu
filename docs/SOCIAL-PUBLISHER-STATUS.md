# IMPERION Social Publisher — staging guide

## Scope release hard gate — 13 November 2026

**Code integration is not a live publisher.** The 13 Nov revision adds `spReleaseGate_` before any approved job can be CLAIMED or passed to `spSend_`. An `APPROVED` worksheet value alone never grants a send. No Apps Script deployment, API token, 15-minute trigger, or outside publication was performed by this code change. `spInstallTrigger` still requires the owner to open the authorized bound script and opt in after separate validation; do not create another CRM, queue, or scheduling system.

The authorized owner must first explicitly set `SOCIAL_PUBLISHER_ENABLED=true`, `SOCIAL_PUBLISHER_KILL_SWITCH=false` in the existing bound Apps Script Properties (disabled/missing otherwise). For each individual `Job_ID`, set `SOCIAL_GO_<Job_ID>` to an owner-verified PRIVATE JSON release, never to a sheet cell/public repo: ACTIVE, `approval_ref` prefixed GO-, exact `job_id/channel/entity/account_id`, `valid_from/valid_until` no more than 31 days, fresh quota readback ≤3h, finite posting cap, independent previous-post dedup/CTA/grant and opt-out flags. Owner must also set `SOCIAL_ACCOUNT_ID_<normalized entity>_<channel>` exactly matching the actual verified account ID; do not infer from another brand or Metricool. For media include exact `media_binding` and `media_rights_verified:true`; never infer rights from previous posts. For Družina event promotions provide independent safe capacity, deduplicated confirmed/promise counts and zero pending requests. When any proof is absent, release fails closed; no API call and no automatic retry. Do NOT approve a scope with fabricated evidence to 'make tests pass'.

This is a production-safety gate, not user-facing campaign functionality. All Facebook personal, WhatsApp group and TikTok posts remain manual; Instagram API only supported for rights-cleared IMAGE and brand-specific professional access; YouTube only the expected owner channel with OAuth. The 13 Nov B2B V/C videos in SocialPublishing rows 249-250 are `internal_video_review`, PRIVATE silent demos; they are not AUTO channels and MUST NOT be converted into public posts without media and account review. Third-party provider account-limit errors remain hard holds, not scheduling success. A future service installation requires actual Apps Script source readback, owner-scoped credentials, real provider permalink/first-comment readback, and opt-in CRM receive receipt to call LIVE.


**Status: source and regression tests staged in PR #23; code merge status is determined from GitHub readback. NOT deployed in bound Apps Script and no live external posts or credentials verified by this PR.**
**Owner review required before activating the timer or posting publicly.** Uses the existing Community Hub and its Events tab rather than a competing event CRM.

## Source & deliverables

- Canonical event source: Community Hub spreadsheet, tab `Events` (`SPREADSHEET_ID` in the existing `Code.gs`).
- Existing integrations reused: `getHeaderMap`, `getChannelId`, `sendTelegramMessage`, `postToFacebookPage`, `TELEGRAM_BOT_TOKEN`, `FACEBOOK_ENABLED`. Do not delete or modify the original `Code.gs`.
- New files: `SocialPublisher.gs`, `SocialPublisherAdapters.gs`, `SocialPublisherManual.gs`, and test `tests/social-publisher.test.cjs`.
- Delivery queue/receipts: additional `SocialPublishing` tab in that SAME spreadsheet. No new lead/customer CRM. Individual publication record per (Event_ID, Channel), with caption, scheduled date, attempt, post ID/link, error and legal checks.
- Channel routing: Telegram @pochody_brno_news (Brnowalkers) / @druzinamoravy_news (Družina); official Facebook **Pages**; professional Instagram single **IMAGE** posting; small YouTube video uploads where explicitly enabled; WhatsApp, personal Facebook and TikTok through owner-operated manual link/copy flow.

## Permissions and limits by channel

| Channel | Capability in this implementation | Prerequisite |
| --- | --- | --- |
| Telegram owned channels | **Automatic**, through existing Telegram Bot API | Valid bot token in Apps Script Properties, bot admin `Post Messages`, approved job and source event; get actual `message_id` |
| Facebook Pages | **Automatic**, official Graph Page feed | Valid Page token and `FACEBOOK_ENABLED=true`, correct per-brand Page routing; NOT personal profile |
| Facebook *personal* profile (~6.5k followers) | **Manual share panel**, copy, open, post, paste actual permalink | Official Facebook API does **not** provide posting to user profile; do not use self-bots, passwords or browser session bypass |
| Instagram photo feed | **Automatic** for an approved public HTTPS image | Professional IG account, Meta publishing permissions, stored `SOCIAL_IG_USER_ID` and `SOCIAL_IG_ACCESS_TOKEN`, `SOCIAL_INSTAGRAM_ENABLED=true` and rights, app permissions |
| WhatsApp groups/channels/status | **Manual share panel** with prefilled text; no auto-post to ordinary groups/channels | Personal/group WhatsApp ≠ opt-in WhatsApp Business messaging API; do not mass-message |
| YouTube (small video) | **Automatic**, via official `videos.insert`, staged adapter | Owner-authorised `youtube.upload` OAuth scope, `SOCIAL_YOUTUBE_ENABLED=true`; public upload separately `SOCIAL_YOUTUBE_PUBLIC_ENABLED=true`; approved rights and `Made_For_Kids`; video in Drive <=20 MiB |
| YouTube large videos | No auto in this Apps Script adapter | Use existing ShortFactory/VPS authenticated resumable upload worker after actual test. Don't load 100MB clips into GAS. |
| TikTok | **Manual owner share** pending developer Content Posting API authorization/audit | Video + usage rights and owner approved post; only change to direct automatic when audited app and auth are live |

**Meta brand mapping:** Metricool currently has one connected personal brand `chareshneu` for Facebook / Instagram / YouTube / Google Business, but its 13/16 Oct IG scheduled posts returned `ERROR: You have reached your Metricool account limit`. This code does NOT bypass any Metricool quota or automatically imply corresponding Meta developer authorisation. Do not duplicate earlier successfully published content; check live per-platform links first.


### Native Meta cross-share exception (important for the user's large personal Facebook audience)

**Instagram app → personal Facebook profile is sometimes supported natively** via Accounts Center → Connected experiences → Sharing across profiles → choose *personal Facebook profile*, then on a post in the **Instagram app** enable **Also share on Facebook**, or schedule that post inside Instagram. Native Meta can subsequently publish the prepared scheduled Instagram post onto the personal Facebook profile, even though a third-party API cannot post to that Facebook profile. Availability and chosen destination depend on actual linked accounts and UI. **Crucial limitation:** an independent platform test dated 2 Oct 2026 found Instagram posts published by its **API** do *not* trigger Accounts Center auto-sharing, so this feature is NOT a route from our `spInstagram_` adapter to the user profile. For the highest-priority Facebook personal reach, prepare content here and optionally batch-schedule inside the Instagram native app with the cross-share destination set to the correct personal FB profile. Verify one real scheduled post on both networks before relying on it; do not switch existing Page/IG connections blindly.

## Owner setup: minimum necessary sequence

1. In Google Drive/Apps Script attached to the existing Community Hub workbook, review and add the THREE `.gs` files from this feature branch, without altering original `Code.gs`. Verify local scope, OAuth and source-version alignment before any push/deployment. No secrets in GitHub/public repo or ChatGPT.
2. Execute `spInstallMenu()` ONCE in the bound Apps Script (asks for spreadsheet authorization and adds **Social Publisher** menu). Reload Community Hub. This is a menu installer, **not** a publishing action.
3. In existing `Events`, select one valid **Active**, non-Corporate real event and choose **Social Publisher → Prepare drafts**. This fills a `SocialPublishing` tab; it does NOT publish.
4. In each generated `SocialPublishing` row, confirm the correct legal `Entity` (OSVČ vs Družina z.s.), `Grant_Funded` = YES/NO and exact required `Grant_Text`, accurate `Caption`, `Scheduled_At`, `Media_URL` and rights; **inspect existing live platform for duplicates and set `Duplicate_Checked=YES` only after checking**. Video draft requires `Video_Drive_ID`, `Rights_OK=YES`, `Visibility` and `Made_For_Kids=YES/NO`; no fabricated media rights. Image post requires rights.
5. Select one draft row and choose **Approve selected job**. Only this operation changes state to `APPROVED` for official API routes, or `READY_MANUAL` for personal FB/WA/TikTok. Telegram and Facebook Pages check pre-existing `Telegram_Post_ID` / `Facebook_Post_ID` from canonical Events and reuse receipts.
6. For Facebook PERSONAL and WhatsApp choose **Open manual share panel**, click **Copy text**, then **Open destination**, and complete posting on your own account. If Facebook/TikTok, replace `Post_URL` with actual published post permalink; choose **Confirm manual publication**. WhatsApp status is marked **MANUAL_OWNER_CONFIRMED** (not verified by API).
7. For official API integrations, test ONE owner-approved nonpromotional post (e.g., private YouTube upload); inspect actual provider post IDs/permalinks before wider activation. **Do not install 15-minute timer until real adapter tests and permissions are verified.** `spRunDue()` is manually callable for a single due approved job and processes at most six per invocation.
8. Only after verification, **Install 15-minute publisher timer**. Unapproved `DRAFT` jobs are ignored. Status changes: `DRAFT → APPROVED → CLAIMED → PUBLISHED/ALREADY_POSTED`, or `REVIEW_REQUIRED` on API error; manual `READY_MANUAL → MANUAL_LINK_RECORDED / MANUAL_OWNER_CONFIRMED`. `CLAIMED` and errors are never automatically retried; inspect the remote platform before retrying because an API timeout may follow a successful publication.

## Work left before production acceptance

- Official Meta app permissions, correct professional IG profile IDs/Page tokens for each entity, verified public media hosting and relevant grant sponsor visuals.
- Apps Script `youtube.upload` consent/scopes and short sample clip test; video `Made_For_Kids` accurately assigned.
- Confirm whether existing Telegram tokens/admin rights and Apps Script installable triggers are actually live; run one bounded smoke post and check message IDs.
- Confirm originals of current event, price, location, non-profit vs commercial legal entity, insurance/safety before mass amplification; **18 Oct free hike** and **21 Oct 17:00–20:00** free HEMA/archery have distinct programme/venue and must not be mixed.
- A more advanced internal media/video pipeline should adapt vertical media to Instagram Reel, TikTok and YouTube Shorts from the existing ShortFactory, not republish photos as a fake “video”.
- Real provider receipts and owner action logs in existing Community Hub/IMPERION_Execution_Receipts. Zero verified Facebook personal posts, WA posts, Telegram bot posts, IG auto posts, TikTok posts, YouTube uploads from THIS new code so far.

## Safety & quality

- Default fail-closed: no approval, no post. Existing public post must be checked before approval (`Duplicate_Checked=YES`). Missing actual legal entity, grant terms or media rights blocks relevant destinations.
- Never auto-send direct marketing messages to member lists or WhatsApp contacts; only publish into authorised owned groups/channels.
- No production deployment, trigger installation, personal-account automation, API secrets or unconsented footage as part of this PR.
- Smoke check on authorized device `zmrzlina` using Node's `vm.Script`: two Apps Script files syntax OK; seven manual safety/approval checks passed. Full provider-connected integration E2E **not yet run**. This proves code parsing and guards only, not delivery.

## External distribution with permission

Already proven publisher: Brno Expat Centre (21 Oct HEMA/archery and 1 Nov hike on website; 21 Oct in newsletter by email 7 Oct). Warm students: ESN VUT (contacted, 14 Nov HEMA sharing agreement), ESN MUNI, FI/FSS MUNI channels where editors have earlier shown interest, SU FIT and SPS FEKT. Next low-friction discoverability: own website event listing/SEO, Czech event directories/city calendars, Google Business Profile, co-organisers' official university/event calendar listings. Participate in regional Facebook groups only within each group's advertising rules, never bulk scraped/member-spam. Measure `source → RSVP → actually attended → qualified inquiry/paid service`, separating nonprofit grant activity from OSVČ cash.

The master operations truth and current deployment status live in Google Drive project 03 and 80; this public engineering guide contains no private contact data or credentials.


## 23 October 2026 — evergreen community awareness extension (staged, no deployment)

The owner requested free, wide community promotion (not an event invitation). Reuse the SAME existing `SocialPublishing` tab and single approval/dispatch sequence; never create another distribution CRM. New source code: `SocialPublisherCommunity.gs`. Its two explicit, synthetic **source keys** are `COMMUNITY:BRNOWALKERS` and `COMMUNITY:DRUZINA`; these are **not** entries or real bookings in `Events`, do not imply a date, price, trainer or confirmed venue, and do not write event receipt fields to a fake event.

After authorised Apps Script source installation, **Social Publisher** menu has:
- **1a. Prepare BrnoWalkers evergreen community**
- **1b. Prepare Družina evergreen community**

Each action prepares at most SEVEN destination-specific **DRAFT** rows (Telegram news, official Facebook Page, professional Instagram, personal Facebook manual, WhatsApp manual, YouTube, TikTok manual), skipping an existing row for the same community/destination. Repeated preparation is idempotent. The text templates are available as CS, EN, RU and UK through `spCommunityCopy_(brand, lang, channel)`; initial Telegram content is RU, owned Page CZ, other destinations EN. External language-specific FB groups **are not auto-targets**; use approved admins and a separate reviewed manual copy only where permitted. Every draft has **one CTA**.

Draft rows initially have `Duplicate_Checked` unset. Before approval inspect the **current** canonical distribution register and provider feed, including the already confirmed BrnoWalkers 23 October Facebook post (ID `1116999441485637_122135355638744450`), Družina 21 October posts and WhatsApp 22 October announcement. `Grant_Funded=NO` because this is a general informational message, not an alleged funded event. Družina copy explicitly excludes paid-sports booking. A community-only caption containing known retired Dukelská address, Thursday session, an event date or numerical ticket price is blocked in `spCommunityPreflight_`. These guards complement—not replace—human fact verification.

The two existing Social Publisher approve/dispatch operations now use `spSource_(job)` to resolve real Events normally and these two allowed community source keys exceptionally. **Only individually approved** jobs can reach the existing `spRunDue` dispatcher. Failed/claimed jobs are NOT blindly retried. No 15-minute trigger has been installed from this branch, no user credentials are stored in Git, and no social API call is performed by draft preparation. Actual publication remains **NOT VERIFIED** until per-destination API/URL readback.

**Instagram brand isolation repaired**: legacy shared `SOCIAL_IG_USER_ID` and `SOCIAL_IG_ACCESS_TOKEN` are now intentionally insufficient. Configure and verify separate **Script Properties** for each correct professional destination:
- `SOCIAL_IG_USER_ID_BRNOWALKERS` + `SOCIAL_IG_ACCESS_TOKEN_BRNOWALKERS`
- `SOCIAL_IG_USER_ID_DRUZINA` + `SOCIAL_IG_ACCESS_TOKEN_DRUZINA`
- `SOCIAL_INSTAGRAM_ENABLED=true` only after verifying credentials/permissions and rights to each public HTTPS image.

This fails closed instead of posting a club's media to a connected personal account by mistake. YouTube still needs actual authenticated OAuth and channel ownership check before activation; do not infer which channel a generic ScriptApp token targets.

### Free-stack decision

**Default:** existing Google Apps Script + Sheets `SocialPublishing` + official Telegram Bot API + official Facebook Page/Instagram Professional APIs, with optional GitHub Actions for free public-repo tests. No new SaaS or permanent computer needed if Apps Script installation and correct delegated scopes actually work. **Secondary:** Make Free (up to 1,000 credits/month; 15-minute minimum scheduled interval) for a small approved bridge if necessary. Self-hosted n8n Community is license-free for permitted internal use but requires a running machine/server; self-hosted Postiz also needs infrastructure and approved developer accounts. Neither grants API posting permissions. TikTok public automated Direct Post requires platform audit; WhatsApp group/channel and Facebook personal publishing remain **manual/native**, not password/cookie bots. No mass DM or external-group blast.

Checked documentation 23 October: https://www.make.com/en/pricing ; https://support.n8n.io/article/can-i-use-your-license-for-my-use-case ; https://github.com/gitroomhq/postiz-app ; https://developers.tiktok.com/docs/en/content-posting-api-get-started ; https://docs.github.com/en/actions/reference/runners/github-hosted-runners . Current working connected Facebook Page write route is Windsor facebook_organic, though its current *reads* returned a Free-plan/account-limit placeholder, so no live analytics were inferred.

### Acceptance / rollout gates

1. Merge only after review/tests; sync the new Apps Script files into the existing bound Community Hub project without changing site Pages deployment. The GitHub repo update alone is NOT an Apps Script installation.
2. Set or verify Telegram admin Bot, Facebook Page route, separate Meta IG professional auth and exact image rights. No secrets in public repo, Google Sheets or chat.
3. In the live workbook prepare **one** desired community, inspect all drafts and past publication evidence, select ONE unposted owned channel to approve, run `spRunDue()` manually, then independently verify provider ID and public permalink.
4. Write back to the existing SocialPublishing row and distribution register `ЖУРНАЛ`, separately tracking qualified opt-ins/second visits. Only after one correct E2E and owner approval consider enabling the timer. External partner channels require individual editor permission; do not auto-post.


## 2026-11-05 — ShortFactory interoperability and YouTube identity (source staging)

The existing local ShortFactory export now uses `MEDIA:SHORTFACTORY:<job-id>` as an explicitly non-event source in the **same** SocialPublishing queue. Its source `Job_ID` remains `SF-<job-id>:<original-platform>`; `youtube_shorts` maps to `youtube`, `tiktok` maps to manual `tiktok`, and `instagram_reels` / `facebook_reels` remain DRAFT-only **unsupported video routes**. They must never be mapped to Instagram photo posting or Facebook Page feed silently.

The staging CSV is **not** an authorization or uploaded video. No `Video_Drive_ID`, `Rights_OK`, `Duplicate_Checked`, `Made_For_Kids`, `Scheduled_At` or `Approved_At` is filled by the exporter. ShortFactory-specific source validation requires the exact job/platform identity, a video Drive ID, reviewed owned/licensed media rights, correct entity, approved site CTA, explicitly approved grant status, no invented priced/date-specific event and human owner approval before any adapter. A ShortFactory media reference cannot become an Events booking or move OSVČ payments to Družina Moravy.

**YouTube upload safety upgrade:** before any Drive video is read, the Apps Script OAuth identity must pass an official `channels.list?part=id&mine=true` readback and match the brand-specific private configuration `SOCIAL_YOUTUBE_CHANNEL_ID_OSVC`, `SOCIAL_YOUTUBE_CHANNEL_ID_DRUZINA`, or `SOCIAL_YOUTUBE_CHANNEL_ID_BRNOWALKERS`. Missing/ambiguous/wrong account or OAuth failure blocks uploads. This is not configured in production. Official API reference: https://developers.google.com/youtube/v3/docs/channels/list ; OAuth guide: https://developers.google.com/youtube/data/guides/authentication . Review/approve minimum sufficient read-only and upload OAuth scopes separately; do not auto-expand permissions.

Exact draft head `38354d69cf03111c5abddbe89973f201bd7a53d5` checked on authorized zmrzlina: **19/19 Node tests passed**, including synthetic end-to-end source/owner-gates/provider-ACK simulation and wrong YouTube channel rejection. No social provider received a post. The local canonical ShortFactory exporter is independently covered in PR #67. After real owner approval a controlled private test is still necessary; no LIVE claim.


## 13 Nov 2026 — Social & Sales Boss recovery / model routing source contract

This source is the existing Growth #3 -> Sales #4 system, **NOT another bot**.
The new pure `ops/imperion-social-sales-routing.cjs` has no imports that access
Google Sheets/Meta/Ollama/Telegram/WhatsApp. It never calls providers or writes CRM.
The existing `ops/imperion-agent-team.cjs` READ_ONLY_PREVIEW now emits
`sales_private_model_gate`. Unless an authenticated owner-controlled operator
injects a verified local runtime snapshot, this reports
`LOCAL_PRIVATE_MODEL_NOT_VERIFIED`, never an invented running model.

**Hardware/hosting**: OCI Always Free micro VM handles the existing sole
`imperion-agent4-telegram.service` Telegram long-poll in `POLLING_DRAFT_ONLY`,
per 13 Nov 19:05 Prague independent cutover receipt. Old Windows consumer was disabled,
Windows `TelegramCloudMirror` syncs OCI to existing local SQLite each 5m *when
the home PC is online*. OCI is **not** an Ollama LLM host. Existing Windows
`zmrzlina` (Python panel, WhatsApp one-chat draft watcher, Ollama) handles
private local inference. Historic active Agent4 Ollama selection was
`imperion-qwen3-cpu:0.6b`, shown to make context errors; this model is
**blocked for customer drafting** by the new policy. Existing installed
`imperion-qwen35:4b` and `qwen3:4b` are *candidates*, NOT automatically
switched or proven qualified customer responders.

**Swapping models**: pass `selected_model`, exact Ollama installed model inventory,
localhost `http://127.0.0.1:11434` health, authorized private-processing proof,
and separate fixture/hallucination quality evidence from a trusted owner-local
runtime adapter to `modelRoute`. The model choice changes without replacing
Telegram bot/CRM/publisher. Public-only drafts must reuse
`ops/imperion-free-model-router.cjs`, not send customer PII to Groq/OpenRouter.
Existing subscription to interactive ChatGPT/Gemini/Claude does NOT imply free
authorized API access for background private messages. No new paid model route.

**Action protection**: one account-bound controller-specific source key and existing
CRM table; owner self-tests are excluded; opt-outs and duplicates suppress output.
A model proposal or spreadsheet status cannot authorize action. A PRIVATE owner
adapter must attest exact account/effect/payload SHA/time-bounded GO; even with GO,
`actionGate` remains a pure eligibility preview. Actual send still requires
existing provider adapter and separate user approval. Provider ambiguous receipt
cannot be auto-retried; Telegram API ACK is not recipient delivery; post ID is
not public LIVE without permalink/first-comment readback.

**Deployment status**: Source is in a *review branch* and CI synthetic tests only.
No installed changes on owner PC / OCI / private bound Apps Script, no scheduled
publishing timer, no new credentials, no CRM row, no external Telegram, Meta or
WhatsApp sends made by this change. The existing Agent4 -> Google Sheets
`Leads`/`Druzina_Enrollment_Pipeline` unattended bridge is not yet connected.
Supabase `imperion-intake-bridge` v7 covers other source types, not Telegram
Agent4; extending it requires narrow authenticated source/ACK and owner-approved
private deployment. Do not treat existing registrations or source metadata as new buyers.

**Owner-only release blockers**: technical deployment GO for changing protected
Windows / OCI / bound Apps Script; separately approved test send/post; lawful Meta
app permissions and quota (Metricool and Windsor limit errors remain), plus
independent Google CRM writer readback and real buyer E2E. 0 Kč external spend.

## 14 Nov 2026 — verified Windows Agent4 model cutover (owner-authorized)

Owner GO authorized PC model migration and application development, NOT client sends or social publishing.

- Existing zmrzlina Windows Agent4 local SQLite selected model switched from imperion-qwen3-cpu:0.6b to imperion-qwen35:4b after online private SQLite/code backup and PRAGMA quick_check=ok.
- Ollama 0.40.16, 16 GB RAM, 6 GB RTX 3060 laptop. The source of three GPU failures was CUDA device kernel image is invalid. CPU-only num_gpu=0 synthetic inference succeeded 17.8s. Existing panel.py/net.py now require CPU-only for private drafts and remove 0.6B from the selector.
- After local edits, 66/66 Python unit tests passed; independent existing worker synthetic demo job #5 progressed queued -> draft, 182-character context-safe response, no payments/price claims, no provider sends.
- Scheduled Windows DraftPanel was restarted; localhost API /api/state returned model imperion-qwen35:4b, inference_backend OLLAMA_CPU_ONLY, worker operational, Telegram CLOUD_OCI_POLLING_DRAFT_ONLY operational, WhatsApp watcher operational.
- No new CRM/bot, no paid model, no remote customer data transfer. Local source and personal data backup remain private Windows AppData.
- GitHub pure modelRoute source now requires separate CPU runtime readback and quality acceptance. CI PR merge is NOT deployment to bound Apps Script and does not trigger sends.
- Remaining verified blockers: authenticated Agent4 -> Google CRM real source ACK and spreadsheet readback, bound Apps Script installation, API quotas/permissions (Meta/Metricool/Windsor), owner-approved external send/post test. No bank cash inferred.

## 14 Nov 2026 — additive GAS source installation verified

After owner GO on 14 Nov 2026, existing bound Community Hub Apps Script source was updated **additively only**, not a new script/project/CRM.

- A direct cloud source preflight found `ImperionAgentSnapshot.js` and `ImperionAgentRuntime.js` differed from GitHub; the strict legacy installer correctly aborted without modifying cloud code.
- A private bounded add-only installer cloned the existing authorized script twice before deployment, verified 20 original files plus script manifest unchanged, checked no global `spRunDue`/release gate collisions, and verified exactly four missing SocialPublisher modules.
- The four missing modules (`SocialPublisher`, `SocialPublisherAdapters`, `SocialPublisherCommunity`, `SocialPublisherManual`) were copied from reviewed existing repo sources; `clasp push` succeeded. An **independent fresh cloud clone** verified SHA-256 hashes for all 20 original files unchanged and all four new modules matched, exit code 0.
- No SocialPublisher timer, standing GO, user rights, API credentials, billing, public posts or customer messages were activated; `spReleaseGate_` denies by default unless exact owner-private properties and per-job proof are supplied.
- On the owner's Windows PC the existing Agent4 selected model is `imperion-qwen35:4b` under local Ollama CPU (`num_gpu:0`), after CUDA failure diagnosis and SQLite backup. Existing worker synthetic demo job #5 progressed queued -> draft, no sends. Windows local Python suite 112/112 PASS; dedicated offline WhatsApp browser test PASS.
- The Growth3/Sales4 safe routing source was merged in PR #314, squash `d1d6cb571511708d1dbd0fde7349653e5a4940fb`. The legacy Google Sheet CRM remains the only business ledger. Execution receipts in `IMPERION_Execution_Receipts` rows 616, 617, 619; source-divergence exception row 61 marked `RESOLVED_SOURCE_ONLY_PUBLISH_DISABLED`.
- **NOT COMPLETED/LIVE:** external API authorization, Meta/Metricool/Windsor quotas, truly verified SocialPublisher post/first-comment readback, always-on private inference without PC, actual Agent4 customer input -> authenticated Google Sheets buyer row -> ACK, bank-verified money. External sends/posts still require separate owner GO.


## Review-only: exact Telegram text release and queue attempt guard (30 Nov 2026)

This change is limited to the existing SocialPublisher dispatcher and Telegram channel adapter. Legacy Telegram approvals intentionally fail closed. For an independently approved job, the existing owner-private `SOCIAL_GO_<Job_ID>` record must use a stable numeric channel ID in `account_id`, the exact configured `telegram_route` (@handle), and `payload_sha256` computed with `spTelegramReleasePayload_(event, job, approvedNumericChannelId)` from the exact reviewed job and source. The existing per-entity account property must match that stable ID. A digest is not itself owner GO; the owner must verify the exact message/source/recipient and supply the existing scoped GO and all existing rights/quota/dedup evidence. Never publish approval records or secrets.

After all gates, `getChat` must independently match the approved numeric channel ID, channel type and configured handle. The adapter rechecks the release after readback, sends the exact approved escaped HTML text to the stable ID, and checks the receipt's chat ID. Any uncertain send requires reconciliation, not automatic retry. The existing dispatcher also blocks duplicate/missing Job_IDs and prior attempt/receipt fields across automatic channels. Do not clear attempt markers to retry without reconciliation. Provider acceptance still is NOT public permalink readback.

No bound Apps Script deployment, trigger, property update, credential change, external send, or verified live publication is authorized by this review. Other adapters and legacy Code.gs routes are outside this specific release-binding patch; do not infer universal enforcement. Review code and independent tests, then obtain separate deployment and single controlled test-send approval.

## Review-only: Facebook Page text effect (same existing SocialPublisher)

Exact approval is now required for the Facebook Page text adapter too. The existing per-job private owner GO must use the verified numeric Page ID in `account_id`, `facebook_effect: PAGE_FEED_TEXT_ONLY`, `facebook_first_comment_required: false`, and the exact `payload_sha256` computed by `spFacebookReleasePayload_(event, job, approvedPageId)`. If the body contains an HTTP(S) link, the existing owner GO also needs an explicit verified body-link exception; otherwise do not auto-publish. This does not waive the first-comment requirement. A job requiring a separate first comment or media publishing is held; neither additional effect is implemented here. Legacy Page approvals lacking these exact fields fail closed.

The adapter checks the configured entity-specific route against the approved numeric page, reads the actual Page token's identity via Graph `me?fields=id`, rechecks GO and sends the exact approved text to that page using the same verified token. An ambiguous send or a nonmatching composite post ID requires reconciliation, never blind retry. A provider ID is still not public permalink/first-comment readback. The existing `Code.gs` legacy send function is not modified; this applies only to the scoped SocialPublisher path. Other automatic channels (Instagram/YouTube), personal profiles, direct messaging, forms, and production deployment are outside this review. No real API call, token/property update, new trigger or external publish is authorized.

## Review-only: exact media effects for existing Instagram and YouTube adapters

The same existing owner-private per-job GO now needs `media_sha256`, exact `media_mime_type`, and the full `payload_sha256` computed by `spMediaReleasePayload_(event, job, approvedAccountId, approvedByteSHA256, approvedMIME)`. In addition, select precisely `instagram_effect: CREATE_AND_PUBLISH_IMAGE` or `youtube_effect: VIDEO_INSERT`. Source/account/rights/quota/consent/dedup/kill-switch rules still apply. Neither a hash nor an owner spreadsheet flag alone is GO. Legacy approvals without these fields fail closed.

Instagram is deliberately bounded to a JPEG (local limit 8 MiB) at a pinned 40-hex commit URL under the existing public repository's raw `images/` path, no redirects or arbitrary mutable links. Read the actual approved account ID and exact JPEG bytes before creation; compare the approved digest, recheck GO before creation and separately before publishing, and verify post ID/permalink. The local precheck does not guarantee Meta will accept or fetch that URL; real provider compatibility is NOT VERIFIED. Hold ambiguous container or publish outcomes for reconciliation. The limited pinned-image route is not generic video/Reels support.

YouTube checks the existing brand-specific OAuth channel, approved title/description/privacy/child setting and actual MIME, then reads the private Drive bytes once (existing 20 MiB limit). Hash and upload exactly the same bytes; recheck GO immediately before the effect, require a matching channel in provider receipt. Separate existing public-upload property still required. No file is sent to another provider for inference. No new credential, media publication, trigger or bound Apps Script deployment. The existing legacy `Code.gs` paths, manual channels, private messaging and third-party forms are not covered by this publisher patch. Provider acceptance is not independently verified public LIVE.