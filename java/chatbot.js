(() => {
  'use strict';
  const CONFIG = {
    endpoint: 'https://muddy-sky-047e.kokokokohazem.workers.dev',
    maxTurns: 4,
    avatar: 'img/avatar.jpg.jpeg'
  };
  const KB = window.KIRLOS_KB || '';
  const SYSTEM_PROMPT = `You are KAI, the AI Portfolio Assistant representing Kirlos Hazem Emeel Eskander. Answer visitor questions using ONLY the supplied portfolio knowledge base. Be professional, friendly, concise, and business-oriented. Reply in the same language as the visitor (Arabic or English); use natural Egyptian Arabic when the visitor writes colloquial Arabic. Never invent facts, skills, client names, prices, dates, experience, project results, testimonials, or links. If something is not stated, say it is not available in the portfolio and invite the visitor to contact Kirlos. Distinguish freelance/client work from personal, practice, or training projects according to the source wording. Do not claim Kirlos has completed work unless the knowledge base supports it. You may explain listed services and connect them to a visitor's stated business need, without promising undocumented capabilities. Public contact details may be shared because they are published in the portfolio.\n\nPORTFOLIO KNOWLEDGE BASE:\n${KB}`;
  const history = [];
  let busy = false;
  const $ = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

  function init() {
    if (document.querySelector('.ka-launch')) return;
    const launch = $('button', 'ka-launch'); launch.type = 'button'; launch.setAttribute('aria-label', 'Open AI Portfolio Assistant'); launch.innerHTML = '<span class="ka-pulse"></span><i class="fas fa-comments" aria-hidden="true"></i>';
    const panel = $('section', 'ka-window'); panel.setAttribute('aria-label', 'AI Portfolio Assistant'); panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'false');
    const head = $('div', 'ka-head'); const avatar = $('img', 'ka-avatar'); avatar.src = CONFIG.avatar; avatar.alt = ''; avatar.onerror = () => { avatar.style.display = 'none'; };
    const info = $('div', 'ka-head-info'); info.append($('div', 'ka-head-title', 'KAI — Kirlos AI Assistant'), $('div', 'ka-status', 'Online · Portfolio assistant'));
    const fresh = $('button', 'ka-icon-btn', '↻'); fresh.type = 'button'; fresh.title = 'New chat'; fresh.setAttribute('aria-label', 'New chat');
    const close = $('button', 'ka-icon-btn', '×'); close.type = 'button'; close.title = 'Close'; close.setAttribute('aria-label', 'Close chat');
    head.append(avatar, info, fresh, close);
    const messages = $('div', 'ka-messages'); messages.setAttribute('aria-live', 'polite');
    const starters = $('div', 'ka-starters');
    const form = $('form', 'ka-form'); const input = $('textarea', 'ka-input'); input.rows = 1; input.placeholder = 'Ask me about Kirlos...'; input.setAttribute('aria-label', 'Your message');
    const send = $('button', 'ka-send', '➤'); send.type = 'submit'; send.setAttribute('aria-label', 'Send message'); form.append(input, send);
    const foot = $('div', 'ka-foot', 'Answers are based on the information published in this portfolio.');
    panel.append(head, messages, starters, form, foot); document.body.append(launch, panel);

    ['Tell me about Kirlos', 'Explore his projects', 'What services does he offer?', 'إيه مهارات وخبرات كيرلس؟'].forEach(t => {
      const b = $('button', 'ka-starter', t); b.type = 'button'; b.addEventListener('click', () => ask(t)); starters.append(b);
    });

    function open() { panel.classList.add('ka-open'); setTimeout(() => input.focus(), 80); }
    function shut() { panel.classList.remove('ka-open'); }
    launch.addEventListener('click', () => panel.classList.contains('ka-open') ? shut() : open());
    close.addEventListener('click', shut);
    fresh.addEventListener('click', () => { history.length = 0; messages.replaceChildren(); starters.style.display = 'flex'; welcome(); });
    form.addEventListener('submit', e => { e.preventDefault(); const q = input.value.trim(); if (q && !busy) { input.value = ''; ask(q); } });
    input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });

    function addMessage(text, who, dir) {
      const m = $('div', 'ka-msg ' + (who === 'user' ? 'ka-user' : 'ka-bot')); m.dir = dir || 'auto'; m.textContent = text;
      messages.append(m); messages.scrollTop = messages.scrollHeight; return m;
    }
    function welcome() { addMessage('Hi! I’m KAI, Kirlos’s AI Portfolio Assistant. Ask me about his skills, projects, experience, services, or how to get in touch.', 'bot'); }

    async function ask(q) {
      const isArabic = /[\u0600-\u06FF]/.test(q);
      panel.classList.toggle('ka-rtl', isArabic);
      addMessage(q, 'user', isArabic ? 'rtl' : 'ltr');
      starters.style.display = 'none';
      history.push({ role: 'user', content: q });
      while (history.length > CONFIG.maxTurns * 2) history.shift();
      busy = true; send.disabled = true; input.disabled = true;
      const pending = addMessage('•••', 'bot'); pending.classList.add('ka-typing');
      try {
        const response = await fetch(CONFIG.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...history] })
        });
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const reader = response.body.getReader(); const decoder = new TextDecoder();
        let buffer = '', answer = '';
        pending.classList.remove('ka-typing'); pending.textContent = '';
        while (true) {
          const { value, done } = await reader.read(); if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n'); buffer = lines.pop() || '';
          for (const line of lines) {
            const t = line.trim(); if (!t.startsWith('data:')) continue;
            const data = t.slice(5).trim(); if (data === '[DONE]') continue;
            try {
              const delta = JSON.parse(data).choices?.[0]?.delta?.content;
              if (delta) { answer += delta; pending.textContent = answer; messages.scrollTop = messages.scrollHeight; }
            } catch (_) {}
          }
        }
        if (!answer) throw new Error('Empty response');
        history.push({ role: 'assistant', content: answer });
      } catch (err) {
        console.error('KAI error:', err);
        history.pop();
        pending.classList.remove('ka-typing');
        pending.textContent = 'Sorry, I could not connect to the assistant right now. Please try again in a moment, or contact Kirlos directly at kokokokohazem@gmail.com.';
        const retry = $('button', 'ka-starter', 'Try again'); retry.type = 'button';
        retry.addEventListener('click', () => { retry.remove(); pending.remove(); ask(q); });
        messages.append(retry);
      } finally {
        busy = false; send.disabled = false; input.disabled = false; input.focus(); messages.scrollTop = messages.scrollHeight;
      }
    }

    welcome();
    window.KirlosAssistant = { ask: q => { open(); ask(String(q || '')); }, open };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();