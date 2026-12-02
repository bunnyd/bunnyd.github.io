(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const editing = document.body.classList.contains('editing');
  // Keep keyboard navigation in an open dialog and return to its opener when it closes.
  const dialogFocus = (dialog) => {
    const opener = document.activeElement;
    dialog.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const items = $$('a[href], button, input, iframe, [tabindex="0"]', dialog).filter(el => !el.disabled && el.getClientRects().length);
      const first = items[0], last = items.at(-1);
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    });
    return () => { if (opener?.isConnected) opener.focus({ preventScroll: true }); };
  };
  if (!editing) $$('[data-video-embed]').forEach(link => link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    const frame = document.createElement('iframe');
    frame.src = `${link.dataset.videoEmbed}?autoplay=1&rel=0`;
    frame.title = link.getAttribute('aria-label');
    frame.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    link.replaceWith(frame);
    frame.focus();
  }));
  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  };

  // ---- accessibility: font size + high contrast (the old site had a low-vision version) ----
  let fs = +store.get('fs') || 0;
  let hc = store.get('hc') === '1';
  let ff = store.get('ff') === '1'; // Times New Roman for the whole site
  const apply = () => {
    root.style.fontSize = `${100 + 12.5 * fs}%`;
    if (hc) root.dataset.contrast = 'high'; else delete root.dataset.contrast;
    $('[data-contrast-toggle]')?.setAttribute('aria-pressed', String(hc));
    if (ff) root.dataset.font = 'tnr'; else delete root.dataset.font;
    $('[data-font-toggle]')?.setAttribute('aria-pressed', String(ff));
  };
  apply();
  $$('[data-fs]').forEach((b) => b.addEventListener('click', () => {
    const v = b.dataset.fs;
    fs = v === '0' ? 0 : Math.max(-1, Math.min(3, fs + (v === '+' ? 1 : -1)));
    store.set('fs', fs); apply();
  }));
  $('[data-font-toggle]')?.addEventListener('click', () => { ff = !ff; store.set('ff', ff ? '1' : '0'); apply(); });
  $('[data-contrast-toggle]')?.addEventListener('click', () => { hc = !hc; store.set('hc', hc ? '1' : '0'); apply(); });

  // ---- home hero: a handle between the text and the photo (drag, click, arrow keys); by default the text and the photo take half each ----
  $$('.hero').forEach((hero) => {
    if (editing || hero.closest('.page-wrap')) return;
    const MIN = 8, MAX = 70, DEF = 50;
    let pct = DEF;
    const grip = document.createElement('div');
    grip.className = 'hero-grip'; grip.tabIndex = 0; grip.setAttribute('role', 'separator'); grip.setAttribute('aria-orientation', 'vertical');
    grip.setAttribute('aria-label', 'Ширина фото: перетягніть, натисніть або скористайтеся стрілками'); grip.setAttribute('aria-valuemin', MIN); grip.setAttribute('aria-valuemax', MAX);
    grip.innerHTML = '<span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l-6 6 6 6M15 6l6 6-6 6"/></svg></span>';
    hero.append(grip);
    const set = (v) => {
      pct = Math.min(MAX, Math.max(MIN, v));
      hero.style.setProperty('--hero-split', `${pct}%`);
      const image = $('.hero-media img[srcset]', hero);
      if (image) image.sizes = `(max-width: 980px) 100vw, ${100 - pct}vw`;
      hero.classList.toggle('collapsed', pct < 22); // too narrow for the text: it fades out instead of breaking
      grip.setAttribute('aria-valuenow', Math.round(pct));
    };
    set(DEF);
    let drag = null;
    grip.addEventListener('pointerdown', (e) => {
      e.preventDefault(); // no text selection / native drag: the browser would cancel the pointer as soon as the mouse moves over the text
      grip.focus({ preventScroll: true });
      grip.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, from: pct, moved: false };
      hero.classList.add('dragging');
    });
    grip.addEventListener('pointermove', (e) => {
      if (!drag) return;
      if (Math.abs(e.clientX - drag.x) > 4) drag.moved = true;
      if (drag.moved) set(drag.from + ((e.clientX - drag.x) / hero.getBoundingClientRect().width) * 100);
    });
    const end = () => {
      if (!drag) return;
      hero.classList.remove('dragging');
      if (!drag.moved) set(Math.abs(pct - DEF) > 1 ? DEF : MIN); // a click: back to the default, or from the default to the wide photo
      drag = null;
    };
    grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
    grip.addEventListener('keydown', (e) => {
      const k = { ArrowLeft: () => set(pct - 5), ArrowRight: () => set(pct + 5), Home: () => set(MIN), End: () => set(MAX), Enter: () => set(Math.abs(pct - DEF) > 1 ? DEF : MIN), ' ': () => set(Math.abs(pct - DEF) > 1 ? DEF : MIN) }[e.key];
      if (k) { e.preventDefault(); k(); }
    });
  });

  // ---- header menus ----
  const hdr = $('.hdr');
  const megaBtn = $('.mega-btn'), mega = $('#mega'), burger = $('.burger');
  // the desktop mega menu is a panel under the header: as tall as the room left in the window, scrolls inside itself, the page behind it is locked and dimmed
  const fitMega = () => {
    if (!mega || mega.hidden) return;
    const floating = getComputedStyle(mega).position === 'absolute'; // on phones it is part of the folding menu instead
    mega.style.maxHeight = floating ? `${Math.max(240, window.innerHeight - mega.getBoundingClientRect().top)}px` : '';
    root.classList.toggle('mega-open', floating);
  };
  const setMega = (open) => {
    if (!megaBtn) return;
    megaBtn.setAttribute('aria-expanded', String(open));
    mega.hidden = !open;
    if (open) { fitMega(); mega.scrollTop = 0; } else { root.classList.remove('mega-open'); mega.style.maxHeight = ''; }
  };
  window.addEventListener('resize', fitMega);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && megaBtn?.getAttribute('aria-expanded') === 'true') { setMega(false); megaBtn.focus(); } });
  megaBtn?.addEventListener('click', () => setMega(megaBtn.getAttribute('aria-expanded') !== 'true'));
  burger?.addEventListener('click', () => {
    const open = hdr.classList.toggle('open');
    burger.setAttribute('aria-expanded', String(open));
    root.classList.toggle('menu-open', open); // the page behind the open menu does not scroll
    if (!open) setMega(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && hdr?.classList.contains('open')) {
      hdr.classList.remove('open'); root.classList.remove('menu-open');
      burger?.setAttribute('aria-expanded', 'false'); burger?.focus();
    }
  });
  // phone menu: a chevron button next to every item that has a sub-menu folds / unfolds it (the link itself still opens its page)
  $$('.nav li.has-sub').forEach((li) => {
    const a = $(':scope > a', li);
    if (!a) return;
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'sub-toggle';
    btn.setAttribute('aria-label', `Підпункти: ${a.textContent.trim()}`); btn.setAttribute('aria-expanded', 'false');
    btn.addEventListener('click', () => { const open = li.classList.toggle('sub-open'); btn.setAttribute('aria-expanded', String(open)); });
    a.after(btn);
    if (li.querySelector('[aria-current]')) { li.classList.add('sub-open'); btn.setAttribute('aria-expanded', 'true'); } // the section you are in is unfolded
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('.hdr')) setMega(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMega(false); });

  // ---- contents list: highlight the section being read ----
  const tocLinks = $$('.toc a');
  if (tocLinks.length && 'IntersectionObserver' in window) {
    const map = new Map(tocLinks.map((a) => [a.getAttribute('href').slice(1), a]));
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) if (en.isIntersecting) {
        tocLinks.forEach((a) => a.classList.remove('on'));
        map.get(en.target.id)?.classList.add('on');
      }
    }, { rootMargin: '-100px 0px -70% 0px' });
    map.forEach((_, id) => { const h = document.getElementById(id); if (h) io.observe(h); });
  }

  // ---- search (index is a static JSON built at publish time) ----
  let index = null, ov = null, sel = 0, hits = [], searchReturnFocus = null;
  // the index is fetched once and normalised once (not on every keystroke)
  const loadIndex = () => (index ||= fetch('/assets/search.json').then((r) => { if (!r.ok) throw 0; return r.json(); })
    .then((docs) => { for (const d of docs) { d._t = norm(d.t); d._b = norm(d.b || d.x); } return docs; })
    .catch(() => { index = null; return []; }));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function norm(s) { return String(s || '').toLowerCase().replace(/[’ʼ`']/g, "'"); }
  const GROUPS = [['page', 'Сторінки', 8], ['news', 'Новини', 6], ['album', 'Фотоальбоми', 4]];
  const snippet = (d, words) => {
    const at = words.map((w) => d._b.indexOf(w)).filter((i) => i >= 0).sort((p, q) => p - q)[0];
    const b = d.b || d.x || '';
    return at === undefined || at < 60 ? b.slice(0, 120) : '…' + b.slice(at - 40, at + 90);
  };
  const wordsOf = (q) => norm(q).split(/\s+/).filter(Boolean);
  // every document that has all the words, grouped by kind; a word in the title ranks higher, then the newer one
  const match = (docs, words) => {
    const found = { page: [], news: [], album: [] };
    for (const d of docs) {
      let s = 0, ok = true;
      for (const w of words) {
        const inT = d._t.includes(w);
        if (!inT && !d._b.includes(w)) { ok = false; break; }
        if (inT) s += d._t.startsWith(w) ? 14 : 10;
      }
      if (ok) (found[d.k] || found.page).push({ d, s });
    }
    for (const k in found) found[k].sort((a, b) => b.s - a.s || (b.d.y || '').localeCompare(a.d.y || ''));
    return found;
  };
  const fullHref = (q, k = '') => `/poshuk/?q=${encodeURIComponent(q)}${k ? `&k=${k}` : ''}`;
  let timer = 0;
  async function run(q) {
    if (!ov) return;
    const words = wordsOf(q);
    const box = $('.search-res', ov);
    if (!words.length) { box.innerHTML = ''; hits = []; $('.search-all', ov).hidden = true; return; }
    const docs = await loadIndex();
    if (!ov || wordsOf($('input', ov).value.trim()).join(' ') !== words.join(' ')) return; // a newer query is already shown
    const found = match(docs, words);
    hits = [];
    let out = '', all = 0;
    for (const [k, label, max] of GROUPS) {
      const list = found[k];
      if (!list.length) continue;
      all += list.length;
      out += `<li class="s-group">${label}<span>${list.length}</span></li>`;
      for (const { d } of list.slice(0, max)) {
        out += `<li><a href="${esc(d.u)}" class="${hits.length ? '' : 'sel'}"><b>${esc(d.t)}</b><small>${esc(d.d || '')}${d.d ? ' · ' : ''}${esc(snippet(d, words))}</small></a></li>`;
        hits.push(d);
      }
      if (list.length > max) out += `<li class="s-more"><a href="${esc(fullHref(q, k))}">Показати всі ${list.length} →</a></li>`;
    }
    // the whole list with pages lives on /poshuk/: a line pinned under the list, always in sight
    const foot = $('.search-all', ov);
    foot.hidden = !all; foot.href = fullHref(q); foot.innerHTML = `Усі результати (${all}) на окремій сторінці →`;
    sel = 0;
    box.innerHTML = out || '<li class="search-hint">Нічого не знайдено</li>';
  }
  function closeSearch() { clearTimeout(timer); if (!ov) return; ov.remove(); ov = null; document.body.style.overflow = ''; searchReturnFocus?.(); searchReturnFocus = null; }
  function openSearch() {
    if (ov || $('.lightbox, .vmodal')) return;
    ov = document.createElement('div');
    ov.className = 'search-ov';
    ov.innerHTML = '<div class="search-box" role="dialog" aria-modal="true" aria-label="Пошук"><div class="search-head"><input type="search" placeholder="Пошук по сайту…" aria-label="Пошук"><button type="button" class="search-close" aria-label="Закрити пошук">×</button></div><ul class="search-res" aria-live="polite"></ul><a class="search-all" hidden></a></div>';
    document.body.append(ov); document.body.style.overflow = 'hidden';
    searchReturnFocus = dialogFocus(ov);
    $('.search-close', ov).addEventListener('click', closeSearch);
    const input = $('input', ov);
    input.focus(); loadIndex();
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => run(input.value.trim()), 90); });
    input.addEventListener('keydown', (e) => {
      const links = $$('.search-res a', ov);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % (links.length || 1);
        links.forEach((a, i) => a.classList.toggle('sel', i === sel));
        links[sel]?.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter' && links[sel]) location.href = links[sel].href;
      else if (e.key === 'Enter' && input.value.trim()) location.href = fullHref(input.value.trim()); // nothing to pick yet: the full results page
    });
    ov.addEventListener('click', (e) => { if (!e.target.closest('.search-box')) closeSearch(); });
  }
  $('.search-btn')?.addEventListener('click', openSearch);
  document.addEventListener('click', (e) => { if (e.target.closest('[data-open-search]')) openSearch(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeSearch();
    else if (!editing && e.key === '/' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName) && !document.activeElement.isContentEditable) { e.preventDefault(); openSearch(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); }
  });

  // ---- /poshuk/: every result, tabs by kind, pages of 20; the address keeps the state (?q=&k=&p=), so back / forward and shared links work ----
  const sp = $('[data-search-page]');
  if (sp) {
    const PER = 20, KINDS = { page: 'Сторінка', news: 'Новина', album: 'Фотоальбом' };
    const form = $('.srch-form', sp), input = $('input', form), tabs = $('.srch-tabs', sp), sum = $('.srch-sum', sp), list = $('.srch-list', sp), pager = $('.srch-pager', sp);
    const state = () => { const u = new URLSearchParams(location.search); return { q: (u.get('q') || '').trim(), k: KINDS[u.get('k')] ? u.get('k') : '', p: Math.max(1, parseInt(u.get('p'), 10) || 1) }; };
    const href = ({ q, k, p }) => fullHref(q, k) + (p > 1 ? `&p=${p}` : '');
    const go = (s) => { history.pushState(null, '', href(s)); show(true); };
    // the words found are marked in the title and the excerpt
    const mark = (text, words) => {
      const t = String(text || ''), low = norm(t), on = new Array(t.length).fill(false);
      for (const w of words) for (let i = low.indexOf(w); i >= 0; i = low.indexOf(w, i + w.length)) on.fill(true, i, i + w.length);
      let out = '', open = false;
      for (let i = 0; i < t.length; i++) { if (on[i] !== open) { out += open ? '</mark>' : '<mark>'; open = on[i]; } out += esc(t[i]); }
      return out + (open ? '</mark>' : '');
    };
    const plural = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; };
    async function show(scroll) {
      const { q, k, p } = state();
      input.value = q;
      document.title = q ? `«${q}» — пошук` : 'Пошук по сайту';
      const words = wordsOf(q);
      if (!words.length) { tabs.hidden = pager.hidden = true; list.innerHTML = ''; sum.textContent = 'Введіть слово або кілька слів: шукаємо в назвах і тексті всіх сторінок, новин і фотоальбомів.'; input.focus(); return; }
      sum.textContent = 'Шукаємо…';
      const found = match(await loadIndex(), words);
      if (wordsOf(state().q).join(' ') !== words.join(' ')) return; // the address changed while the index loaded
      // «Усе»: every kind together, the best matches first; equal ones keep the dialog's order (pages, news, albums), the sort is stable
      const all = [...found.page, ...found.news, ...found.album].sort((a, b) => b.s - a.s);
      const rows = k ? found[k] : all;
      tabs.innerHTML = [['', 'Усе', all.length], ...GROUPS.map(([g, label]) => [g, label, found[g].length])]
        .filter(([g, , n]) => !g || n || g === k)
        .map(([g, label, n]) => `<a role="tab" href="${esc(href({ q, k: g, p: 1 }))}" data-k="${g}" aria-selected="${g === k}">${label} <small>${n}</small></a>`).join('');
      tabs.hidden = !all.length;
      const pages = Math.max(1, Math.ceil(rows.length / PER)), cur = Math.min(p, pages);
      sum.textContent = rows.length
        ? `Знайдено ${rows.length} ${plural(rows.length, 'результат', 'результати', 'результатів')}${pages > 1 ? ` · сторінка ${cur} з ${pages}` : ''}`
        : all.length ? 'У цьому розділі нічого не знайдено, подивіться інші вкладки.' : `За запитом «${q}» нічого не знайдено. Спробуйте інше слово або коротшу форму слова (наприклад, «вступ» замість «вступникам»).`;
      list.start = (cur - 1) * PER + 1;
      list.innerHTML = rows.slice((cur - 1) * PER, cur * PER).map(({ d }) => `<li><a href="${esc(d.u)}"><span class="srch-kind srch-${d.k}">${KINDS[d.k] || KINDS.page}${d.d ? ` · ${esc(d.d)}` : ''}</span><b>${mark(d.t, words)}</b><span class="srch-snip">${mark(snippet(d, words), words)}</span></a></li>`).join('');
      // the same pager as the news archive: first, last, two around the current one
      let nums = '';
      if (pages > 1) {
        const set = new Set([1, pages]); for (let i = cur - 2; i <= cur + 2; i++) if (i >= 1 && i <= pages) set.add(i);
        let prev = 0;
        for (const n of [...set].sort((a, b) => a - b)) { if (n - prev > 1) nums += '<span class="gap">…</span>'; nums += n === cur ? `<b aria-current="page">${n}</b>` : `<a href="${esc(href({ q, k, p: n }))}" data-p="${n}">${n}</a>`; prev = n; }
        nums = (cur > 1 ? `<a href="${esc(href({ q, k, p: cur - 1 }))}" data-p="${cur - 1}">← Попередня</a>` : '') + nums + (cur < pages ? `<a href="${esc(href({ q, k, p: cur + 1 }))}" data-p="${cur + 1}">Наступна →</a>` : '');
      }
      pager.innerHTML = nums; pager.hidden = !nums;
      if (scroll) sp.scrollIntoView({ block: 'start' });
    }
    form.addEventListener('submit', (e) => { e.preventDefault(); const q = input.value.trim(); if (q) go({ q, k: state().k, p: 1 }); });
    tabs.addEventListener('click', (e) => { const a = e.target.closest('a[data-k]'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); go({ ...state(), k: a.dataset.k, p: 1 }); });
    pager.addEventListener('click', (e) => { const a = e.target.closest('a[data-p]'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); go({ ...state(), p: +a.dataset.p }); });
    window.addEventListener('popstate', () => show(false));
    show(false);
  }

  // ---- contact form: «я не робот» by Cloudflare Turnstile (its script only on pages with the form), sent to the Worker worker/contact ----
  const forms = $$('form.cf[data-contact]');
  if (forms.length) {
    let ts = null;
    const turnstile = () => (ts ||= new Promise((resolve, reject) => {
      window.__cfTurnstile = () => resolve(window.turnstile);
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__cfTurnstile';
      s.async = true; s.onerror = () => { ts = null; reject(new Error('turnstile')); };
      document.head.append(s);
    }));
    forms.forEach((form) => {
      const msg = $('.cf-msg', form), btn = $('.cf-send', form), box = $('.cf-captcha', form);
      let widget = null;
      const say = (text, kind = '') => { msg.textContent = text; msg.className = `cf-msg${kind ? ` ${kind}` : ''}`; };
      // the widget is drawn when the form comes near the screen: a visitor who never scrolls to it does not load it
      const mount = () => turnstile().then((t) => {
        if (widget !== null) return;
        widget = t.render(box, { sitekey: form.dataset.sitekey, language: 'uk', theme: hc ? 'dark' : 'light', size: 'flexible', action: 'contact',
          callback: () => { if (msg.classList.contains('err') && /робот/.test(msg.textContent)) say(''); },
          'expired-callback': () => t.reset(widget), 'error-callback': () => say('Не вдалося показати перевірку «я не робот». Оновіть сторінку або напишіть нам на пошту.', 'err') });
      }).catch(() => say('Не вдалося завантажити перевірку «я не робот». Перевірте з’єднання або напишіть нам на пошту.', 'err'));
      if ('IntersectionObserver' in window) { const io = new IntersectionObserver((en) => { if (en.some((e) => e.isIntersecting)) { io.disconnect(); mount(); } }, { rootMargin: '400px' }); io.observe(form); } else mount();
      form.addEventListener('focusin', mount, { once: true });
      // a field marked wrong is cleared as soon as it is corrected, the message with it
      // the phone is optional: empty, or 7-15 digits written with spaces, +, brackets and dashes (as the Worker checks it)
      const phoneOk = (v) => { v = v.trim(); return !v || (/^\+?[0-9 ()-]+$/.test(v) && v.replace(/\D/g, '').length >= 7 && v.replace(/\D/g, '').length <= 15); };
      form.addEventListener('input', (e) => {
        if (e.target.getAttribute('aria-invalid') !== 'true' || !e.target.checkValidity() || (e.target.name === 'phone' && !phoneOk(e.target.value))) return;
        e.target.removeAttribute('aria-invalid');
        if (msg.classList.contains('err') && !$('[aria-invalid]', form)) say('');
      });
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        $$('[aria-invalid]', form).forEach((el) => el.removeAttribute('aria-invalid'));
        const bad = $$('input:not([name="website"]), textarea', form).find((el) => !el.checkValidity() || (el.name === 'phone' && !phoneOk(el.value)));
        if (bad) { bad.setAttribute('aria-invalid', 'true'); bad.focus(); say({ email: 'Вкажіть правильну адресу e-mail.', phone: 'Перевірте номер телефону: цифри, пробіли, +, дужки й дефіси.', message: 'Напишіть текст повідомлення (щонайменше 10 символів).' }[bad.name] || 'Заповніть обов’язкові поля, позначені зірочкою.', 'err'); return; }
        const token = widget !== null && window.turnstile ? window.turnstile.getResponse(widget) : '';
        if (!token) { say('Підтвердіть, що ви не робот: позначте поле перевірки над кнопкою.', 'err'); mount(); return; }
        const data = Object.fromEntries(new FormData(form));
        btn.disabled = true; btn.classList.add('busy'); say('');
        try {
          const res = await fetch(`${form.dataset.contact}/api/contact`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...data, token, page: location.href }) });
          const out = await res.json().catch(() => ({}));
          if (!res.ok) throw Object.assign(new Error(out.error || 'Не вдалося надіслати повідомлення. Спробуйте пізніше.'), { field: out.field });
          await done(data);
        } catch (err) {
          say(err.message === 'Failed to fetch' ? 'Немає з’єднання з сервером. Спробуйте пізніше або напишіть нам на пошту.' : err.message, 'err');
          const field = err.field && err.field !== 'captcha' && $(`[name="${err.field}"]`, form);
          if (field) { field.setAttribute('aria-invalid', 'true'); field.focus(); }
          window.turnstile?.reset(widget); // a token is single-use: a new one for the next try
        } finally { btn.disabled = false; btn.classList.remove('busy'); }
      });
      // The box changes what it shows without a jump: the old content fades, the box eases from its height to the new one
      // (the page below follows it gradually instead of snapping), then the new content fades in.
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const morph = async (change) => {
        const from = form.offsetHeight;
        form.style.height = `${from}px`; form.classList.add('cf-out');
        if (!still) await new Promise((r) => setTimeout(r, 180));
        change();
        form.style.height = 'auto'; const to = form.offsetHeight; form.style.height = `${from}px`;
        void form.offsetHeight; // the start height is applied before the transition begins
        form.classList.add('cf-morph'); form.style.height = `${to}px`; form.classList.remove('cf-out');
        if (!still) await new Promise((r) => { const end = () => { form.removeEventListener('transitionend', end); r(); }; form.addEventListener('transitionend', end); setTimeout(end, 500); });
        form.classList.remove('cf-morph'); form.style.height = '';
      };
      const fields = [...form.children];
      async function done(data) {
        const card = document.createElement('div');
        card.className = 'cf-done'; card.setAttribute('role', 'status'); card.tabIndex = -1;
        card.innerHTML = '<span class="cf-done-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><div><h3>Повідомлення надіслано</h3><p></p><button type="button" class="btn btn-ghost cf-again">Написати ще</button></div>';
        // no name in the sentence: Ukrainian would need the vocative («Анатолію»), which cannot be made reliably
        $('p', card).append('Дякуємо! Відповідь прийде на ', Object.assign(document.createElement('b'), { textContent: data.email }), '.');
        $('.cf-again', card).addEventListener('click', () => morph(() => {
          card.remove(); fields.forEach((el) => { el.hidden = false; }); form.reset(); say('');
          window.turnstile?.reset(widget);
        }).then(() => $('[name="name"]', form)?.focus({ preventScroll: true })));
        await morph(() => { fields.forEach((el) => { el.hidden = true; }); form.append(card); });
        card.focus({ preventScroll: true });
        // only as far as needed to show the whole card (the sticky header covers the top ~90 px), never a re-centring jump
        const r = card.getBoundingClientRect(), top = r.top - 100, bottom = r.bottom - innerHeight + 24;
        const by = top < 0 ? top : bottom > 0 ? Math.min(bottom, top) : 0;
        if (by && still) scrollBy(0, by);
        else if (by) { // eased by hand: smooth scrolling of the browser may be switched off
          const y0 = scrollY, t0 = performance.now(), ease = (t) => 1 - (1 - t) ** 3;
          const step = (now) => { const t = Math.min(1, (now - t0) / 420); scrollTo(0, y0 + by * ease(t)); if (t < 1) requestAnimationFrame(step); };
          requestAnimationFrame(step);
        }
      }
    });
  }

  // ---- «Компактно» galleries: the rest of the photos on request (the lightbox goes through all of them anyway) ----
  document.addEventListener('click', (e) => {
    const more = e.target.closest('.gal-more');
    if (!more) return;
    const gal = more.closest('.b-gallery');
    gal.classList.add('open');
    $('figure.more img', gal)?.focus?.();
    more.remove();
  });

  // ---- lightbox for content images ----
  if (editing) return;
  let box, group = [], idx = 0, imageReturnFocus = null;
  const show = () => {
    group = group.filter(im => im.isConnected);
    if (!group.length) { close(); return; }
    idx = Math.min(idx, group.length - 1);
    const im = group[idx];
    $('img', box).src = im.closest('figure[data-src]')?.dataset.src || im.currentSrc || im.src;
    $('img', box).alt = im.alt;
    $('.lb-count', box).textContent = group.length > 1 ? `${idx + 1} / ${group.length}` : '';
    box.classList.toggle('single', group.length < 2);
  };
  const close = () => { if (!box) return; box.remove(); box = null; document.body.style.overflow = ''; imageReturnFocus?.(); imageReturnFocus = null; };
  const step = (d) => { idx = (idx + d + group.length) % group.length; show(); };
  function open(im) {
    group = $$('img', im.closest('.b-gallery, .prose'));
    idx = Math.max(0, group.indexOf(im));
    box = document.createElement('div');
    box.className = 'lightbox';
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Перегляд фото');
    box.innerHTML = '<button class="lb-close" aria-label="Закрити">×</button><button class="lb-nav lb-prev" aria-label="Попереднє">‹</button><img alt=""><button class="lb-nav lb-next" aria-label="Наступне">›</button><span class="lb-count"></span>';
    $('img', box).addEventListener('error', () => unavailable(group[idx]));
    box.addEventListener('click', (e) => {
      if (e.target.closest('.lb-prev')) step(-1);
      else if (e.target.closest('.lb-next')) step(1);
      else if (e.target.tagName !== 'IMG') close();
    });
    im.focus({ preventScroll: true });
    document.body.append(box); document.body.style.overflow = 'hidden';
    imageReturnFocus = dialogFocus(box);
    show(); $('.lb-close', box).focus();
  }
  function unavailable(im) {
    if (!im?.isConnected) return;
    const gallery = im.closest('.b-gallery');
    const note = document.createElement('span');
    note.className = 'image-unavailable'; note.textContent = 'Фото недоступне'; note.setAttribute('role', 'status');
    if (gallery) {
      (im.closest('figure') || im).remove();
      if (!$(':scope > .image-unavailable', gallery)) gallery.append(note);
    } else im.replaceWith(note);
    if (box && group[idx] === im) close();
  }
  $$('.b-gallery img, .prose img').forEach((im, i) => {
    im.addEventListener('error', () => unavailable(im));
    if (im.complete && !im.naturalWidth) { unavailable(im); return; }
    if (im.closest('a')) return;
    im.tabIndex = 0; im.setAttribute('role', 'button'); im.setAttribute('aria-haspopup', 'dialog');
    im.setAttribute('aria-label', `Відкрити фото: ${im.alt || i + 1}`);
    im.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(im); } });
  });
  document.addEventListener('click', (e) => {
    const im = e.target.closest('.b-gallery img, .prose img');
    if (im && !im.closest('a')) open(im);
  });
  // ---- video gallery: search + player dialog ----
  const vg = $('.sec-vg');
  if (vg) {
    const cards = $$('.vitem', vg), input = $('.vsearch input', vg), count = $('.vcount', vg), empty = $('.v-empty', vg);
    if (input) {
      $('.vsearch', vg).hidden = false;
      const norm = (s) => s.toLowerCase().replace(/[’'`ʼ]/g, '');
      input.addEventListener('input', () => {
        const q = norm(input.value.trim()).split(/\s+/).filter(Boolean);
        let n = 0;
        for (const c of cards) { const hit = q.every((w) => norm(c.dataset.t).includes(w)); c.hidden = !hit; if (hit) n++; }
        count.textContent = q.length ? `Знайдено ${n} з ${cards.length}` : `${cards.length} відео`;
        empty.hidden = n > 0;
      });
    }
    // thumbnails that fail to load fall back to the plain play tile
    $$('.v-thumb img', vg).forEach((im) => {
      const bad = () => im.remove();
      im.addEventListener('error', bad);
      if (im.complete && !im.naturalWidth) bad();
    });
    let dlg, videoReturnFocus;
    const closeVideo = () => { if (!dlg) return; dlg.remove(); dlg = null; document.body.style.overflow = ''; videoReturnFocus?.(); };
    vg.addEventListener('click', (e) => {
      const a = e.target.closest('a.vcard[data-embed]');
      if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
      e.preventDefault();
      const title = $('.v-title', a).textContent;
      dlg = document.createElement('div');
      dlg.className = 'vmodal';
      dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-label', title);
      dlg.innerHTML = '<div class="vm-box"><button type="button" class="vm-close" aria-label="Закрити">×</button><div class="vm-frame"><iframe allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div><div class="vm-foot"><b></b><a target="_blank" rel="noopener"></a></div></div>';
      $('iframe', dlg).src = a.dataset.embed;
      $('iframe', dlg).title = title;
      $('b', dlg).textContent = title;
      const ext = $('.vm-foot a', dlg); ext.href = a.href; ext.textContent = a.dataset.kind === 'youtube' ? 'Дивитися на YouTube ↗' : 'Відкрити на Google Диску ↗';
      dlg.addEventListener('click', (ev) => { if (ev.target === dlg || ev.target.closest('.vm-close')) closeVideo(); });
      document.body.append(dlg); document.body.style.overflow = 'hidden';
      videoReturnFocus = dialogFocus(dlg);
      $('.vm-close', dlg).focus();
    });
    document.addEventListener('keydown', (e) => { if (dlg && e.key === 'Escape') closeVideo(); });
  }
  // ---- long document lists: a search box above the first document card ----
  if (!editing) {
    const docs = $$('.blocks > a.card[class*="ft-"]:not(.ft-ext):not(.ft-page)');
    // a list with at least 8 documents; links to Drive/web in the same list are searched too
    const cards = docs.length >= 8 ? $$('.blocks > a.card[class*="ft-"]:not(.ft-page)') : [];
    if (cards.length) {
      const wrap = document.createElement('div');
      wrap.className = 'vsearch docsearch';
      wrap.innerHTML = '<input type="search" placeholder="Пошук документа за назвою…" aria-label="Пошук документа"><span class="vcount" aria-live="polite"></span>';
      const input = $('input', wrap), count = $('.vcount', wrap);
      // above the first section heading that leads into the list, so the box covers all sections
      const first = [...cards[0].parentElement.children].find((el) => /^H[23]$/.test(el.tagName) || el === cards[0]);
      first.before(wrap);
      const norm = (s) => s.toLowerCase().replace(/[’'ʼ]/g, '');
      const texts = cards.map((c) => norm(c.textContent));
      const run = () => {
        const q = norm(input.value.trim()).split(/\s+/).filter(Boolean);
        let n = 0;
        cards.forEach((c, i) => { const ok = q.every((w) => texts[i].includes(w)); c.hidden = !ok; if (ok) n++; });
        // a heading stays only while something under it matches (an H2 counts everything up to the next H2)
        const kids = [...cards[0].parentElement.children];
        kids.forEach((el, i) => {
          if (!/^H[23]$/.test(el.tagName)) return;
          let seen = false;
          for (let j = i + 1; j < kids.length && !seen; j++) {
            const k = kids[j];
            if (/^H[23]$/.test(k.tagName) && (k.tagName === el.tagName || el.tagName === 'H3')) break;
            if (k.matches('a.card') && !k.hidden) seen = true;
          }
          el.hidden = !!q.length && !seen;
        });
        count.textContent = q.length ? (n ? `Знайдено: ${n} із ${cards.length}` : 'Нічого не знайдено') : `Документів: ${cards.length}`;
      };
      input.addEventListener('input', run);
      run();
    }
  }
  // ---- tag search: the field filters the chips, Enter opens the first match ----
  $$('.tagbar').forEach((bar) => {
    const input = $('.tag-q', bar), chips = $$('.tagchips li', bar), none = $('.tag-none', bar);
    if (!input) return;
    const run = () => {
      const q = input.value.trim().toLowerCase();
      let n = 0;
      chips.forEach((li) => { const ok = !q || li.textContent.toLowerCase().includes(q); li.hidden = !ok; if (ok) n++; });
      none.hidden = n > 0;
    };
    input.addEventListener('input', run);
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const first = chips.find((li) => !li.hidden);
      if (first) location.href = $('a', first).href;
    });
  });
  document.addEventListener('keydown', (e) => {
    if (!box) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowRight') step(1);
  });
})();
