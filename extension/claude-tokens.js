'use strict';

/*
 * An estimate of how much text the conversation you are looking at holds, split into what
 * you sent and what Claude sent back.
 *
 * claude.ai does not publish a token count for a chat, and nothing in the usage endpoint
 * carries one, so this reads the conversation through the same API the page uses and sizes
 * the text itself. That makes it an estimate and it is labelled as one everywhere it is
 * shown: roughly four characters to a token, which is the usual rule of thumb for English
 * prose and drifts on code, other languages, and anything with heavy punctuation. It counts
 * text, so images and files in the chat are not in it.
 */

(() => {
  if (window.__usageMeterTokens) return;
  window.__usageMeterTokens = true;

  const CHARS_PER_TOKEN = 4;

  /** The conversation on screen, from the address bar. */
  function conversationId() {
    const match = /\/chat\/([0-9a-f-]{36})/i.exec(window.location.pathname);
    return match ? match[1] : null;
  }

  function textOf(message) {
    if (!message || typeof message !== 'object') return '';
    if (Array.isArray(message.content)) {
      return message.content
        .map((block) => {
          if (!block || typeof block !== 'object') return '';
          if (typeof block.text === 'string') return block.text;
          // Tool calls and their results are part of what the model read and wrote.
          if (typeof block.input === 'string') return block.input;
          if (block.input && typeof block.input === 'object') return JSON.stringify(block.input);
          if (typeof block.content === 'string') return block.content;
          return '';
        })
        .join('\n');
    }
    return typeof message.text === 'string' ? message.text : '';
  }

  /** { input, output } in estimated tokens for one conversation, or null if it can't be read. */
  async function measure(orgId, conversationUuid) {
    const url =
      `/api/organizations/${encodeURIComponent(orgId)}/chat_conversations/${encodeURIComponent(conversationUuid)}` +
      '?tree=True&rendering_mode=messages&render_all_tools=false';
    let data;
    try {
      const res = await fetch(url, { credentials: 'include', headers: { accept: 'application/json' } });
      if (!res.ok) return null;
      data = await res.json();
    } catch {
      return null;
    }
    const messages = Array.isArray(data && data.chat_messages) ? data.chat_messages : null;
    /* No messages means the read failed, not that the chat is empty: a conversation always
       has at least the message that started it. Saying so lets the caller try again, where
       returning zeroes would have been cached and shown as "~0 tokens" for the rest of the
       conversation, which is exactly what it did. */
    if (!messages || !messages.length) return null;

    let input = 0;
    let output = 0;
    for (const message of messages) {
      const size = textOf(message).length;
      if (message && message.sender === 'assistant') output += size;
      else input += size;
    }
    // Messages but no readable text in any of them: the shape has changed under us. Show
    // nothing rather than a confident zero.
    if (input + output === 0) return null;

    return {
      input: Math.round(input / CHARS_PER_TOKEN),
      output: Math.round(output / CHARS_PER_TOKEN),
      messages: messages.length,
      at: Date.now(),
      conversation: conversationUuid,
    };
  }

  let inFlight = null;
  let cached = null;

  /* How long an estimate is good for. A conversation grows with every exchange, so a figure
     read once when the tab opened is wrong within minutes. Re-reading costs a fetch of the
     whole conversation, which is not free on a long chat, so this is minutes rather than
     seconds, and a reply landing refreshes it at once anyway. */
  const MAX_AGE_MS = 3 * 60 * 1000;

  /**
   * The estimate for the conversation on screen, re-read when it has gone stale or when the
   * chat has changed. Everything else is served from the last reading.
   */
  async function current(orgId, { force = false } = {}) {
    const uuid = conversationId();
    if (!uuid || !orgId) return null;
    const fresh = cached && cached.conversation === uuid && Date.now() - cached.at < MAX_AGE_MS;
    if (!force && fresh) return cached;
    if (inFlight) return inFlight;
    inFlight = measure(orgId, uuid)
      .then((result) => {
        if (result) cached = result;
        return result;
      })
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  }

  function invalidate() {
    cached = null;
  }

  window.__usageMeterTokensApi = { current, invalidate, conversationId };
})();
