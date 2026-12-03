# Chrome extension

The same meter as the desktop widget, in the browser toolbar. Click the toolbar icon and the
panel drops down under it; click anywhere else and it closes, the way every Chrome popup does.

<p>
  <img src="chrome-popup-dark.png" width="300" alt="Popup in dark mode" />
  <img src="chrome-popup-light.png" width="300" alt="Popup in light mode" />
</p>

It lives in [`extension/`](../extension) and works in Chrome, Edge, Brave and other
Chromium browsers (Manifest V3, Chrome 116 or newer).

## Install it

It isn't in the Chrome Web Store yet, so load it from this repository:

1. Clone or download this repository.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `extension` folder.
4. Pin **Usage Meter for Claude** to the toolbar, and click it.

## Signing in

There is no separate sign-in. The extension reads your usage with the claude.ai session that
is already in your browser, so if you're signed in to claude.ai in a tab, the popup works. If
you're not, it offers to open claude.ai; sign in there and click refresh.

This is the one real difference from the desktop app, which keeps a browser profile of its own.

## What it shows

Exactly what the widget shows, in the same layout:

- **Current session** (the 5-hour window), large, with the time until it resets.
- **Weekly limits**, one bar each, with their reset day and countdown.
- **Peak hours** and a countdown to the next change, in your local time.
- A footer with when the numbers were last updated and when the next refresh is due.

The toolbar icon also carries your session percentage as a badge, so you can see it without
opening the popup. Turn it off in Settings → General.

## Free plans

claude.ai answers the usage endpoint for a Free account, but puts nothing in it: every
bucket null and an empty list. That is not a permissions problem and no amount of polling
will produce a number — on Free there is simply nothing behind that endpoint.

The figures do exist, in the chat itself. Each reply carries a `message_limit` event with a
`windows` map holding the 5-hour and weekly utilization and their reset times, and claude.ai
keeps sending it on Free. Reading it means watching a reply arrive, so **Settings → General →
Read Free plan usage from claude.ai** registers a small reader in your claude.ai tabs. It is
off by default, and Pro, Max, Team and Enterprise accounts never need it.

What that reader does, and doesn't:

- It wraps `fetch` on the page and reads a *clone* of the reply, so claude.ai consumes its
  own stream exactly as it would have. It changes no request, no response and nothing on the
  page, and sends only the usage numbers to the extension.
- It is registered at runtime, so turning the setting off removes it from the page rather
  than leaving it there idle.
- Usage appears after your next message, not before. A fresh install shows nothing until you
  chat, and the numbers are as fresh as your last reply — the popup says so under the bars.
- The last reading is kept per organization and survives restarts, so the popup has
  something to show when you open it.

Two known gaps. Accounts served by claude.ai's newer binary chat transport never make the
request this reads, so they will see nothing. And the desktop widget cannot do any of this:
there is no claude.ai page for it to watch, so Free support is the one thing the extension
has and the widget does not.

## The pace mark

Each bar carries a hairline where an evenly spent window would have reached by now —
elapsed over total. Fill short of it is slower than even, past it is faster.

It is deliberately silent: no colour, no warning, nothing that pops up. Spending a window
unevenly is a choice, not a mistake — unused allowance is lost at the reset, so finishing a
session in two hours is a perfectly good way to use it. Hovering the mark is where the words
are: how far ahead or behind, and the room left as a rate, which is what is worth knowing
before starting something long. Twelve percent used after the first hour of five leaves 22%
an hour for the rest, where the window started at 20.

The desktop widget draws the same mark from the same two functions in the shared core.

## Pace, and the size of a chat

Hovering a reading on the strip says how fast it is going, and when that runs out:
*"Averaging 20% an hour this session — limit around 4:16 PM at that pace."*

The moment, rather than the distance to it: a clock time can be held against the rest of
your day, where "in about 2h" has to be worked out first. It is always in the device's own
time zone and clock format, and it names the day once the projection lands on another one.

The headline figure is the average over the window so far — what has been used, divided by
how long the window has been running. claude.ai reports when a window resets but not how
long it is; the lengths are fixed (five hours for the session, seven days for the weekly
limits), so the elapsed time is known and the average is there from the very first reading.
It also falls on its own while you are idle, which is the point: wait a few minutes and
watch the pace drop and the projection stretch.

Underneath, when there are enough readings to mean something and it differs from the
average, comes *"Last hour: 22% an hour"* — what is happening right now, as opposed to over
the whole window. Those readings are kept per limit and per window, so a reset starts the
measurement again rather than averaging across it. The same headline is the popup's tooltip
on each bar.

The strip can also show the size of the conversation you have open — `Chat ~12k tokens`,
with the split between what you sent and what came back on hover. claude.ai publishes no
token count for a chat, so this is measured from the text itself at roughly four characters
a token: an estimate, always shown with a `~`, and it counts text only, not images or files.
Turn it off with **Chat size** in the gear menu.

## How long the chat stays cached

Claude keeps a conversation's history cached so a reply doesn't have to re-read all of it.
Leave a chat alone long enough and that lapses: the next message pays for the whole history
again, which is slower and takes a bigger bite out of the session limit.

The countdown for it sits where the answer to "how long since I touched this?" already is —
beside claude.ai's own timestamp under the last message:

> ⧉ 🔊 ↻ Last month · *cache 39m*

and once the window has passed, *cache expired*. Hovering either explains what it means and
what it is based on. Turn it off with **Cache countdown** in the strip's gear menu.

**It is an estimate, and the extension says so everywhere it appears.** Nothing reports the
cache: there is no endpoint for it and nothing in the page says whether a conversation is
still warm. What can be known is when the chat's last message was, which the extension
already reads for the chat size, measured against an assumed one-hour lifetime.

claude.ai's markup is its own, so the timestamp is found by what it reads like — a short
piece of text shaped like a relative time, lowest on the page — rather than by a class name.
When no timestamp can be found, the same line appears on the strip instead, so the
information is never silently lost.

## Settings

The strip carries its own: the **gear** on it opens a short menu for what it shows — session,
weekly, peak hours, each reset time, and the bars — which is what people reach for while
looking at it. Changes apply at once and follow you to every claude.ai tab.

**Advanced settings…** at the bottom of that menu opens the full page, which is also where
right-click the toolbar icon → **Options** and the popup's `⋯` menu go.

- **General:** refresh interval (1 to 30 minutes), peak hours, the toolbar badge, and
  reading Free plan usage from claude.ai (see above).
- **Appearance:** style (Cozy, the default graphite dashboard, or Classic, warm paper with
  serif numbers — the toolbar icon follows your choice), theme (System, Dark or Light), accent colour, size,
  and custom CSS. The strip follows all of it, except that on System it takes claude.ai's own
  theme rather than the computer's, so it can't end up light on a dark page.
- **Account:** which organization to show, if your account has more than one.
- **About:** version and a link to this repository.

Settings are stored with `chrome.storage.sync`, so they follow your Chrome profile to your
other computers. The usage it last read is kept locally and is never synced.

## How it works

| Piece | What it does |
| --- | --- |
| `manifest.json` | Manifest V3. Asks only for `storage`, `alarms`, `scripting` and `https://claude.ai/*`. |
| `background.js` | Service worker: owns the settings, fetches usage from claude.ai, keeps the countdown with `chrome.alarms`, paints the badge, and keeps what the page reader hears. |
| `welcome.html` / `.css` / `.js` | The guide shown once on install, and again from Settings → About. |
| `claude-cache.js` | The cache countdown beside claude.ai's timestamp, from the chat's last message and an assumed lifetime. |
| `claude-page.js` / `claude-bridge.js` | The Free plan reader, registered only while that setting is on: one half in the page's world to read the reply stream, one in ours to carry the numbers back. |
| `popup.html` / `popup.js` / `popup.css` | The panel itself, the same markup and styles as the desktop widget. |
| `options.html` / `options.js` / `options.css` | The Settings page, the same controls as the desktop Settings window. |
| `shared/core.js` | A copy of [`src/shared/core.js`](../src/shared/core.js): usage parsing, peak hours, formatting, thresholds. |

The popup is only a view. It asks the service worker for whatever state it already has the
moment it opens, so it draws instantly even when the worker was asleep, and a refresh runs
behind it if the numbers are older than one interval.

### Keeping the shared logic in sync

`extension/shared/core.js` is a byte-for-byte copy of `src/shared/core.js`, because an
extension can only load files inside its own folder. After changing the shared logic:

```bash
npm run sync:extension
npm test
```

`test/extension.test.js` fails if the copy has drifted, if the manifest version doesn't match
`package.json`, or if a file the manifest or the pages point at is missing.

## Privacy

The extension talks to claude.ai and nothing else, and reads only your organizations and your
usage. Nothing is sent anywhere, there is no analytics, and the usage it reads stays on your
computer. See [PRIVACY.md](../PRIVACY.md).
