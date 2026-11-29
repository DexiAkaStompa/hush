# Hush

![Hush logo](public/favicon.svg)

A private space for small groups: servers, channels, DMs, calls, and screen
sharing, with encryption made visible and verifiable in the interface.

The Abissi theme, chat row error isolation, and message pagination adapt parts of Cipherline
Desktop by Cipherline LLC under Apache 2.0. See the [source and attribution](public/licenses/cipherline/ATTRIBUTION.md).

## Local development

```bash
npm install
npm run dev
```

The client starts at `http://127.0.0.1:5173`. Without Supabase credentials,
it shows an empty local workspace; when Supabase is configured, it shows the
username/password registration and login screens.

The workspace contains no demo servers, channels, users, or messages. After
login, it reads only the profiles, spaces, and conversations permitted by the
Supabase project's RLS policies. An empty database produces an empty workspace.

## Connect Supabase

1. Create a Supabase project in the region closest to your group.
2. From the **Connect** panel, copy the Project URL and Publishable key into
   `.env`:

   ```env
   VITE_SUPABASE_URL=https://project-ref.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   VITE_MUSIC_BRIDGE_URL=https://music.example.com
   ```

3. Follow the [complete Supabase setup guide](docs/SUPABASE_SETUP.md) and run
   the migrations in order: the initial migration, the username/password
   migration, and `20260821203000_functional_mvp.sql`.
4. In **Realtime Settings**, disable **Allow public access**. Hush uses only
   private channels authorized through RLS.
5. In **Authentication → Providers → Email**, keep the provider enabled,
   enable **Allow new users to sign up**, and disable **Confirm Email**. Hush
   uses technical, non-deliverable identifiers instead of user email
   addresses.
6. In **Authentication → Password Security**, set a minimum password length
   of 12 characters and, if your plan supports it, enable compromised-password
   protection.
7. Restart `npm run dev`, choose **Create account**, and register with a
   username and password.

Never put `service_role`, a database password, or the JWT secret in a
`VITE_*` variable: every value with that prefix is exposed in the browser
bundle.

## Commands

```bash
npm run test
npm run build
```

## Windows desktop app

To run Hush as an Electron app during development:

```bash
npm run desktop:dev
```

To create the Windows x64 installer:

```bash
npm run desktop:build
```

The installer is written to `release/Hush-Setup-<version>.exe`. The desktop
build uses the local `hush://` protocol, context isolation, and sandboxing;
external links, unauthorized navigations, and media permissions from origins
other than Hush are blocked. On Windows, screen sharing opens an internal
picker so the user can explicitly choose a window or display.

`VITE_*` variables are embedded into the client at build time. Configure `.env`
before creating the installer and use only the Supabase Project URL and
Publishable key. The local installer is not digitally signed, so Windows
SmartScreen may show a warning. Distributing it without that warning requires
a code-signing certificate.

## Automatic updates

Packaged desktop builds use `electron-updater` with GitHub Releases. A
packaged app checks for updates at startup and every four hours, downloads a
new release in the background, and asks whether to restart. Updates are
configured for the Windows NSIS installer and Linux `deb`/AppImage packages.

Releases are built by [`.github/workflows/release.yml`](.github/workflows/release.yml)
when a tag matching `v*` is pushed. The tag must match the version in
`package.json`; for example:

```bash
npm version patch --no-git-tag-version
git add package.json package-lock.json
git commit -m "Release v0.3.13"
git tag v0.3.13
git push origin main --follow-tags
```

Before the first release, add the `VITE_SUPABASE_URL`,
`VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_MUSIC_BRIDGE_URL` repository secrets
in GitHub if the distributed desktop build should connect to Supabase and the
Windows bridge by default. Never add a service role key or database
credentials. To disable update checks in a packaged diagnostic build, set
`HUSH_DISABLE_AUTO_UPDATE=1` before launching it.

Open **Settings → Updates** to see the installed version, download progress,
retry a failed check, or restart to install a downloaded version. The feed is
`https://github.com/DexiAkaStompa/hush/releases`. Keep the installer, blockmap,
and `latest*.yml` assets together when publishing a release. A source-only
release cannot update installed clients.

## Profile and voice settings

Apply `supabase/migrations/20260904230343_profile_media.sql` once before using
profile customization. It adds avatar/banner paths, a 190-character bio, and
the private `profile-media` Storage bucket. Authenticated Hush users can read
profile images; only the owner can upload or delete files in their folder.
Profile images are not end-to-end encrypted. Uploads preserve PNG, JPEG, GIF,
and WebP bytes, including animation, up to 8 MiB. The client also checks a
maximum size of 4096 × 4096 pixels. Replaced images are deleted after saving.
Existing installations can still load profiles before this migration is applied.

**Settings → Voice and video** selects the microphone, call output device,
camera, input/output volume, echo cancellation, and automatic gain control.
Microphone and call output settings apply to an active call; camera selection
applies on the next activation. A disconnected input must be replaced with an
available device or the system default. Music and interface sounds keep their
own volume/output behavior. Microphone testing is local and stops when leaving
the voice settings. Rerouting call output requires `HTMLMediaElement.setSinkId`.

Noise suppression defaults to **RNNoise**, a free local WebAssembly filter
running in an AudioWorklet at 48 kHz. Its worklet and both WASM variants are
bundled with the app, with no account, service, or model download at runtime.
Standard browser suppression and unfiltered audio are also available. RNNoise
does not stack with browser noise suppression. If the device or filter fails,
the client displays an error; select another input or the standard filter.
Third-party licenses are included in [docs/licenses](docs/licenses) and the
desktop package. Krisp is not used.

Invites use the native clipboard in Electron, with a selectable link and a
retry button if copying fails in the browser. Recipients paste the link into
**Server → Use invite**; automatic OS handling of invite links is not configured.

The interface uses patterns adapted from the collections listed in the brief:
messaging/sidebar and accessible controls from Untitled UI, dot patterns and
animated lists from Magic UI, and encrypted text and focused glow from
Aceternity UI. All code is local; the app does not load third-party images,
fonts, or analytics.

Supabase Auth manages sessions and passwords. Each username is locally mapped
to a technical identifier such as `username@users.hush.invalid`, which is
never shown to users. Supabase stores only the corresponding bcrypt hash with
a random salt. Postgres stores ciphertext and minimal metadata; Realtime
Broadcast distributes new records on conversation-scoped topics.

Without an email address or phone number, there is no automatic password
recovery. An administrator can assign a new password through Supabase Auth
Admin (`auth.admin.updateUserById`), executed only from a server-side
environment with the Secret key. Do not store passwords or alternate hashes
in `public` tables and do not edit `auth.users` directly.

Read the [E2EE architecture](docs/ARCHITECTURE.md) before connecting real
users. The [client-only music player](docs/MUSIC_BRIDGE.md) synchronizes
commands and playback position through Supabase without requiring an audio
server. It supports direct HTTPS sources; a public Lavalink node cannot be
used directly as a browser audio stream.

## License

Hush is distributed under the **Hush Source-Available Reciprocity License
(HSRL) 1.0**, available in [LICENSE](LICENSE). Non-commercial use is allowed.
Commercial use or distribution, including offering a modified version as a
service, requires making the Corresponding Source for that same version freely
available under the same license. (so basically you can use this to make a paid version but 
you're gonna have to public the whole source of the app or i WILL sue your ass) 

HSRL is a custom source-available license and is not an OSI-approved Open
Source license. For commercial distribution, have the terms reviewed by a
qualified legal professional.

## Server roles and mentions

Apply `supabase/migrations/20261018140413_roles_mentions_reactions.sql` before
updating clients. Server management now includes custom role names, colors,
member assignments and channel-specific allow/inherit/deny permissions.
The supported capabilities are sending messages, adding reactions, joining
voice, mass mentions, shared pins and message moderation. The default
`@everyone` role applies to every member; assigned role grants are combined.
Channel overrides apply to everyone first, then assigned roles, with explicit
allows winning among assigned roles. The legacy administrator-only writing
setting remains a final restriction. Owners and administrators bypass these
restrictions. Custom roles do not grant administrator or role-management access.

Channels stay visible to server members. These permissions do not implement
private channels, rotate existing encryption keys or revoke downloaded content.
Voice access is checked before joining and when authorizing private call topics;
existing peer sessions rely on the normal client refreshing permissions and
leaving. This does not introduce server-enforced muting or change the media engine.
Permissions and role labels refresh on focus and every 20 seconds while visible;
database checks on writes take effect immediately.

User, role, `@everyone` and `@here` mentions are carried inside the encrypted
message payload, including stable target IDs and validated text offsets.
The composer supports multiword roles and keyboard selection. Mention rendering
and mass-mention eligibility are receiver/client checks: the server cannot
inspect end-to-end encrypted message text. Legacy messages without metadata
use current names for mention recognition. Role metadata and assignments are
visible to server members and are not end-to-end encrypted.

Text and voice channels can be renamed, reordered by drag/drop or buttons,
and assigned to categories. New channels append after the existing order.
The migration also corrects reaction/pin broadcasts to pass `TG_OP` as the
Realtime operation while preserving the `EXTRAS` event consumed by clients.

Clicking a member, message avatar or author opens a compact profile card. Its avatar
opens the full profile with biography, membership dates and shared servers.
Owners and administrators can search, assign and remove custom roles directly
from either profile view; the existing server-side role permissions still apply.

### Renewing the shared Drive connection

Google OAuth apps left in Testing issue refresh tokens that expire after seven
days. Set the existing Google Auth Platform project to Production before
reauthorizing. Run `npm run gdrive:reconnect -- --project-ref YOUR_PROJECT_REF`
with the existing local `gdrive-config.json` and an authenticated Supabase CLI.
Open `http://127.0.0.1:8989/`, then authorize the same Google account. The helper
checks the original folder, preserves its ID, saves the renewed configuration
and updates the backend secrets. It uses state and PKCE, binds only to loopback,
and never prints tokens. Existing files remain in the same private folder.
The shared-media health check verifies Google authorization; expired grants
produce an actionable error and are not retried as transient upload failures.

Audio and video attachments have an on-demand inline player, including WAV/MP3
and MP4/WebM when their codecs are supported by the browser. Playback uses local
object URLs after authenticated download and end-to-end decryption; it never
publishes a plaintext URL. Opening another player closes the previous one.
Closing a player cancels its request, unloads its decoder and revokes the object
URL. Inline playback has a 128 MiB memory budget; larger files remain available
through the existing streamed download without an upload size restriction.

Friendships are available from Home → Amici and from user profiles. Users can
send requests by exact username, accept or decline incoming requests, cancel
outgoing requests and remove friends. RLS restricts each relationship to its two
participants; only the recipient can accept it. An unordered unique pair blocks
duplicate and crossed requests, and outgoing pending requests are capped at 100.
The client refreshes via Realtime, on focus and with a visible-page fallback poll.
Removing a friendship preserves existing conversations and messages.

Message links now include lazy Open Graph previews with titles, descriptions and
proxied raster images. The authenticated `link-preview` Edge Function receives
only the URL, without message text or conversation IDs, and does not persist it.
Outbound connections use validated public IPs with HTTPS hostname verification,
including every redirect; response bytes, image dimensions and request rates are
bounded. The client limits concurrent downloads, caches metadata per account and
releases image object URLs outside the viewport. Wrap a URL in `<...>` to suppress
its preview, or dismiss an individual card locally.

Hush invite cards show server identity to valid invite holders and join on an
explicit click. Voice-channel links use `hush://channel/CHANNEL_UUID`; the voice
header has a copy-link action. Visible voice cards observe authorized presence
without tracking the viewer as a participant. Discord invite cards open Discord;
private Discord voice participants are not exposed by Hush.

## Android APK distribution

The Android app bundles the same encrypted Hush client with Capacitor. Android 7+
with WebView 119+ is required. Run `npm run android:sync`, then
`npm run android:open` to use Android Studio (Java 21, SDK 36). The application ID
is `app.hush.mobile`; its version and monotonic version code come from package.json.

Version tags build a signed release APK and SHA-256 checksum alongside desktop
installers. The reusable `android.yml` workflow can also build any branch manually;
it checks the release signature and boots the bundled login in an Android emulator,
including a check that secure WebCrypto is available. GitHub Secrets contain
ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS and
ANDROID_KEY_PASSWORD. The signing key must be preserved for future updates.
A local backup is kept in the ignored `.mobile-signing.local/` directory: back up
that directory privately, never commit or publish it. The workflow fails if no key
is available rather than silently replacing the signing identity.

Download the APK from GitHub Releases or the website, allow installation by the
browser/file manager when Android asks, and install it. Future APKs signed with the
same key install over the existing app and retain its account and local data.
Updating is currently manual; the mobile Settings screen links to downloads.

The initial Android client supports foreground use. Native push notifications,
background calling/foreground services and initiating screen sharing are not yet
implemented. Microphone/camera permissions are requested when used; the app can
receive calls/media while active. Attachment export decrypts into bounded native
cache writes and opens Android's share/save sheet. Temporary exports are cleaned
up on a subsequent launch after 24 hours. Device cloud backup is disabled.

The shared-media and link-preview functions explicitly allow the bundled Android
origin https://localhost, preserving configured web/desktop origins and all
existing authentication and conversation membership checks.

Android phone navigation now separates the conversation/server browser from the
full-width chat. Friends use compact row actions; secondary conversation controls
live in a sheet, while a long press opens message actions without permanent
transcript toolbars. The composer supports multiline Return and a separate send
button. A compact call bar preserves access to an ongoing collapsed call.
