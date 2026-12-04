'use strict';

/*
 * How long this conversation stays cached.
 *
 * Claude keeps a chat's history cached so a reply doesn't re-read all of it. Leave the chat
 * alone long enough and that lapses: the next message pays for the whole history again,
 * which is slower and takes a bigger bite out of the session limit. Nothing reports this —
 * no endpoint, nothing in the page — so it is worked out from the time of the last message
 * and an assumed lifetime, and it says as much wherever it appears.
 *
 * It goes where the answer to "how long since I touched this?" already is: beside the
 * timestamp under the last message. claude.ai's markup is its own, so the timestamp is
 * found by what it reads like rather than by a class name, and when it cannot be found the
 * strip carries the same line instead.
 */

(() => {
  if (window.__usageMeterCache) return;
  window.__usageMeterCache = true;

  const TICK_MS = 30000;
  const CHIP_ID = 'usage-meter-cache';

  /* ---------- Finding claude.ai's timestamp ---------- */

  // "2m ago", "Last month", "Yesterday", "Nov 14", "3 hours ago" — what a relative time
  // looks like, as opposed to every other short string on the page.
  const TIME_TEXT = /^(just now|yesterday|last (week|month|year)|\d+\s*(s|m|h|d|sec|min|hour|day|week|month|year)s?(\s+ago)?|[A-Z][a-z]{2}\s+\d{1,2}(,\s*\d{4})?)$/i;

  function isVisible(el) {
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  /*
   * Whether the timestamp is actually being painted, as opposed to merely being there.
   * claude.ai keeps it in the row and fades it in on hover, so between hovers it holds its
   * width while showing nothing — which is the gap the countdown used to sit after.
   */
  function isShowing(el) {
    if (!el || !(el.textContent || '').trim()) return false;
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none') return false;
    return Number(style.opacity) > 0.05;
  }

  /** The timestamp at the end of the last message, or null. */
  function findTimestamp() {
    const tagged = [...document.querySelectorAll('time[datetime]')].filter(isVisible);
    if (tagged.length) return tagged[tagged.length - 1];

    // No <time> element: look for a leaf that reads like one. Leaves only, so a whole
    // paragraph that happens to end in a date is never mistaken for the timestamp.
    const candidates = [];
    for (const el of document.querySelectorAll('span, div, p, time')) {
      if (el.children.length || el.id === CHIP_ID) continue;
      const text = (el.textContent || '').trim();
      if (text.length > 24 || !TIME_TEXT.test(text)) continue;
      if (!isVisible(el)) continue;
      candidates.push(el);
    }
    if (!candidates.length) return null;
    // The lowest one on the page: the foot of the last message, not a date in the sidebar.
    return candidates.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).pop();
  }

  /* ---------- Wording ---------- */

  function chipText(state, core) {
    if (!state) return null;
    if (state.warm) return `cache ${core.formatDuration(state.msLeft)}`;
    return 'cache expired';
  }

  function chipTitle(state, core) {
    if (!state) return '';
    const lifetime = core.formatDuration(state.ttlMs);
    const idle = core.formatDuration(state.idleMs);
    return state.warm
      ? `Claude still has this conversation cached, for about ${core.formatDuration(state.msLeft)} more. ` +
        `After that the next message re-reads the whole chat, which is slower and uses more of your limit.\n\n` +
        `Estimated: last message ${idle} ago, against an assumed ${lifetime} cache. Nothing reports this directly.`
      : `This conversation has been idle for ${idle}, so the cache has most likely lapsed: the next message ` +
        `re-reads the whole chat.\n\nEstimated against an assumed ${lifetime} cache. Nothing reports this directly.`;
  }

  /* ---------- The chip itself ---------- */

  function chip() {
    let el = document.getElementById(CHIP_ID);
    if (el) return el;
    el = document.createElement('span');
    el.id = CHIP_ID;
    // Inherits claude.ai's own type and colour, so it reads as part of the footer rather
    // than as something bolted on. Only the spacing and the dimming are ours.
    el.style.cssText = 'margin-left:8px;opacity:0.65;white-space:nowrap;font:inherit;color:inherit;';
    return el;
  }

  function remove() {
    const el = document.getElementById(CHIP_ID);
    if (el) el.remove();
  }

  let lastState = null;

  async function update() {
    const core = window.UsageCore;
    const api = window.__usageMeterTokensApi;
    if (!core || !api) return;

    let settings;
    let state;
    try {
      const payload = await chrome.runtime.sendMessage({ type: 'get' });
      settings = payload && payload.settings;
      state = payload && payload.state;
    } catch {
      return; // the worker is restarting; try again on the next tick
    }
    if (!settings || !settings.showCacheHint) {
      remove();
      return;
    }

    const orgId = state && state.org && state.org.uuid;
    const estimate = await api.current(orgId);
    const cache = estimate && core.cacheWindow({ lastMessageAt: estimate.lastMessageAt });
    lastState = cache;
    window.__usageMeterCacheState = cache; // the strip shows the same line when it must

    const text = chipText(cache, core);
    if (!text) {
      remove();
      return;
    }

    const anchor = findTimestamp();
    if (!anchor || !anchor.parentElement) {
      remove(); // the strip carries it instead
      return;
    }

    const el = chip();
    el.title = chipTitle(cache, core);

    /* Follow the timestamp rather than a fixed spot: while it is showing, sit after it;
       while it is hidden, close up and sit against the buttons instead of marooned across
       the space it is holding. */
    if (isShowing(anchor)) {
      // After the time, so the separator joins the two: "Last month · cache 39m".
      el.textContent = `· ${text}`;
      if (el.previousElementSibling !== anchor) anchor.insertAdjacentElement('afterend', el);
    } else {
      // Nothing to join on to, so no separator — the row's own spacing is enough.
      el.textContent = text;
      if (el.nextElementSibling !== anchor) anchor.parentElement.insertBefore(el, anchor);
    }

    watchRow(anchor.parentElement);
  }

  /* The timestamp fades in and out on hover without the tree changing, which the mutation
     observer never sees. The row itself has to be listened to. */
  const watched = new WeakSet();

  function watchRow(row) {
    if (!row || watched.has(row)) return;
    watched.add(row);
    for (const event of ['mouseenter', 'mouseleave', 'focusin', 'focusout']) {
      row.addEventListener(event, () => setTimeout(update, 60), { passive: true });
    }
  }

  // claude.ai rebuilds its tree as you move between chats and as replies stream in, which
  // takes the chip with it. Put it back when the page settles, and keep the countdown moving.
  let pending = null;
  new MutationObserver(() => {
    clearTimeout(pending);
    pending = setTimeout(update, 400);
  }).observe(document.documentElement, { childList: true, subtree: true });

  window.addEventListener('message', (event) => {
    if (event.source !== window || event.origin !== window.location.origin) return;
    if (!event.data || event.data.source !== 'usage-meter-reader') return;
    setTimeout(update, 1500); // a reply just landed, so the cache window restarted
  });

  const timer = setInterval(update, TICK_MS);
  window.addEventListener('pagehide', () => clearInterval(timer));
  update();

  window.__usageMeterCacheApi = { update, state: () => lastState };
})();
