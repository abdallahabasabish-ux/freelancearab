/* ============================================================
   v2.js — تفاعل الموقع العام (بدون Firebase)
   الوضع الليلي • قائمة الموبايل • فلترة الكورسات • البحث • نموذج التواصل
   ============================================================ */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const THEME_KEY = 'afa-theme';

  /* ---------- الوضع الليلي ---------- */
  const root = document.documentElement;
  const setTheme = (t) => {
    root.setAttribute('data-theme', t);
    try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
    const m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', t === 'dark' ? '#070e1d' : '#ffffff');
    $$('[data-theme-toggle]').forEach((b) => {
      b.setAttribute('aria-pressed', String(t === 'dark'));
      b.setAttribute('aria-label', t === 'dark' ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي');
    });
  };
  $$('[data-theme-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
    });
  });

  /* ---------- قائمة الموبايل ---------- */
  const drawer = $('#vDrawer');
  const openDrawer = (open) => {
    if (!drawer) return;
    drawer.setAttribute('data-open', String(open));
    document.body.style.overflow = open ? 'hidden' : '';
    const b = $('#vBurger');
    if (b) b.setAttribute('aria-expanded', String(open));
  };
  $$('[data-drawer-open]').forEach((b) => b.addEventListener('click', () => openDrawer(true)));
  $$('[data-drawer-close]').forEach((b) => b.addEventListener('click', () => openDrawer(false)));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') openDrawer(false); });

  /* ---------- فلترة الكورسات ---------- */
  const list = $('#courseList');
  if (list) {
    const chips = $$('[data-filter]');
    const search = $('#courseSearch');
    const empty = $('#courseEmpty');
    const cards = $$('.v-course', list);
    const norm = (s) => (s || '').toLowerCase()
      .replace(/[\u064B-\u0652]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
    let activeCat = 'all';

    const apply = () => {
      const q = norm(search ? search.value.trim() : '');
      let shown = 0;
      cards.forEach((card) => {
        const cat = card.dataset.category || '';
        const hay = norm(card.dataset.search || card.textContent);
        const okCat = activeCat === 'all' || cat === activeCat;
        const okQ = !q || hay.includes(q);
        const show = okCat && okQ;
        card.classList.toggle('v-hide', !show);
        if (show) shown++;
      });
      if (empty) empty.hidden = shown !== 0;
      chips.forEach((c) => {
        const on = c.dataset.filter === activeCat;
        c.setAttribute('aria-pressed', String(on));
        c.classList.toggle('v-chip--active', on);
      });
    };
    chips.forEach((c) => c.addEventListener('click', () => { activeCat = c.dataset.filter; apply(); }));
    if (search) search.addEventListener('input', apply);
    apply();
  }

  /* ---------- البحث ---------- */
  const searchForm = $('#siteSearch');
  if (searchForm) {
    searchForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = searchForm.querySelector('input').value.trim();
      location.href = `/search.html${q ? `?q=${encodeURIComponent(q)}` : ''}`;
    });
  }

  /* ---------- صفحة البحث ---------- */
  const results = $('#searchResults');
  if (results) {
    const q = (new URLSearchParams(location.search).get('q') || '').trim();
    const input = $('#searchInput');
    if (input) input.value = q;
    const norm = (s) => (s || '').toLowerCase()
      .replace(/[\u064B-\u0652]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
    const title = $('#searchTitle');
    if (title) title.textContent = q ? `نتائج البحث عن «${q}»` : 'ابحث في الأكاديمية';
    fetch('/assets/data/catalog.json').then((r) => r.json()).then((data) => {
      const nq = norm(q);
      const items = (data.items || []).filter((it) => !nq || norm(it.title + ' ' + it.desc + ' ' + (it.tags || '')).includes(nq));
      if (!items.length) {
        results.innerHTML = '<p class="v-muted">لا توجد نتائج مطابقة. جرّب كلمة أقصر مثل «مستقل» أو «فوتوشوب».</p>';
        return;
      }
      results.innerHTML = items.slice(0, 30).map((it) => `
        <a class="v-course" href="${it.url}" style="display:block">
          <div class="v-course__body">
            <span class="v-course__cat">${it.kind}</span>
            <h3 class="v-course__title">${it.title}</h3>
            <p class="v-course__desc">${it.desc}</p>
          </div>
        </a>`).join('');
    }).catch(() => {
      results.innerHTML = '<p class="v-muted">تعذر تحميل نتائج البحث الآن.</p>';
    });
  }

  /* ---------- نموذج التواصل ---------- */
  const cForm = $('#contactForm');
  if (cForm) {
    cForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const msg = $('#contactMsg');
      const name = cForm.elements.name.value.trim();
      const email = cForm.elements.email.value.trim();
      const subject = cForm.elements.subject.value.trim() || 'رسالة من أكاديمية عرب فريلانسر';
      const body = cForm.elements.message.value.trim();
      if (!name || !email || !body) {
        msg.dataset.state = 'err';
        msg.textContent = 'من فضلك اكتب اسمك وبريدك ورسالتك.';
        return;
      }
      const mail = `mailto:freelancearab@hotmail.com?subject=${encodeURIComponent('[الأكاديمية] ' + subject)}&body=${encodeURIComponent(`الاسم: ${name}\nالبريد: ${email}\n\n${body}`)}`;
      window.location.href = mail;
      msg.dataset.state = 'ok';
      msg.textContent = 'فتحنا تطبيق البريد عندك برسالة جاهزة — أرسلها وسنرد على بريدك.';
    });
  }
})();

/* ============ كارت الشراء على الموبايل ============
   العنوان الأول، وبعده الكارت مباشرة (مش آخر الصفحة). */
(function () {
  var card = document.querySelector('.Le-course > .v-buycard, .v-wrap.Le-course > .v-buycard');
  if (!card || !card.parentElement) return;
  var wrap = card.parentElement;
  var body = wrap.firstElementChild;
  if (!body || body === card) return;

  var marker = document.createComment('buycard');
  wrap.insertBefore(marker, card);
  var mq = window.matchMedia('(max-width: 900px)');

  function apply() {
    if (mq.matches) {
      var h1 = body.querySelector('h1');
      var anchor = h1;
      while (anchor && anchor.parentElement !== body) anchor = anchor.parentElement;
      if (anchor && card.previousElementSibling !== anchor) {
        anchor.insertAdjacentElement('afterend', card);
      }
    } else if (marker.parentElement && card.parentElement !== wrap) {
      marker.parentElement.insertBefore(card, marker.nextSibling);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', apply, { once: true });
  } else {
    apply();
  }
  var t;
  window.addEventListener('resize', function () {
    clearTimeout(t);
    t = setTimeout(apply, 150);
  });
})();
