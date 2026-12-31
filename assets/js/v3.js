/* ============================================================================
   v3.js — حركة وأدوات واجهة (بدون أي اعتماد شبكي)
   - Motion (نسخة vanilla، محفوظة محليًا في /vendor/motion.js) للحركة الرئيسية
   - بديل CSS/IntersectionObserver لو المكتبة مش محمّلة
   - عدّاد أرقام بنمط NumberFlow
   - حالات الهيدر والشريط السفلي
   ========================================================================== */
(function () {
  'use strict';

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var M = window.Motion || null;

  /* ---------- 1) حالة الشريط السفلي والهيدر ---------- */
  var NAV_SKIP = /(login|register|checkout|offline|admin)/i;

  function buildNav() {
    if (document.querySelector('.afa-bottomnav')) return;
    if (document.documentElement.hasAttribute('data-no-bottomnav')) return;
    if (NAV_SKIP.test(location.pathname)) return;
    var items = [
      ['/', 'الرئيسية', 'home'],
      ['/courses.html', 'الكورسات', 'layers'],
      ['/paths/', 'المسارات', 'briefcase'],
      ['/dashboard.html', 'لوحتي', 'user'],
      ['/search.html', 'بحث', 'search']
    ];
    var path = location.pathname.replace(/\/index\.html$/, '/');
    var html = items.map(function (it) {
      var active = it[0] === '/' ? path === '/' : path.indexOf(it[0]) === 0;
      return '<a href="' + it[0] + '"' + (active ? ' class="is-active" aria-current="page"' : '') + '>' +
        '<svg class="v-ico" aria-hidden="true"><use href="/assets/icons/sprite-v2.svg#i-' + it[2] + '"></use></svg>' +
        '<span>' + it[1] + '</span></a>';
    }).join('');
    var nav = document.createElement('nav');
    nav.className = 'afa-bottomnav';
    nav.setAttribute('aria-label', 'تنقل سريع');
    nav.innerHTML = html;
    document.body.appendChild(nav);
  }

  function markNav() {
    buildNav();
    var nav = document.querySelector('.afa-bottomnav');
    if (nav) document.body.classList.add('v3-has-nav');
    else setTimeout(function () {
      if (document.querySelector('.afa-bottomnav')) document.body.classList.add('v3-has-nav');
    }, 300);
  }

  function headerScroll() {
    var header = document.querySelector('.v-header, .auth-header');
    if (!header) return;
    var last = -1;
    function upd() {
      var y = window.scrollY || 0;
      var on = y > 6;
      if (on !== last) {
        last = on;
        header.classList.toggle('v3-scrolled', on);
      }
    }
    window.addEventListener('scroll', upd, { passive: true });
    upd();
  }

  /* ---------- 2) ظهور الأقسام عند التمرير ---------- */
  var REVEAL_SEL = [
    'main > section', 'main > div > section',
    '.v-pagehead', '.Ld-res', '.Ld-sec-h', '.v-sec-h',
    '.v-course', '.Lf-row', '.path-card', '.v-card',
    '.auth-shell', '.v-grid > *'
  ].join(',');

  function reveal() {
    if (reduce) return;
    var els = Array.prototype.slice.call(document.querySelectorAll(REVEAL_SEL));
    els = els.filter(function (el) {
      if (el.dataset.v3Seen) return false;
      el.dataset.v3Seen = '1';
      // تجاهل العناصر المخفية أو اللي فوق الشاشة أصلًا عند التحميل
      return true;
    });
    if (!els.length) return;

    els.forEach(function (el, i) {
      el.classList.add('v3-reveal');
      // تأخير بسيط متدرّج داخل نفس الصف
      var d = Math.min(i % 6, 5) * 55;
      el.style.transitionDelay = d + 'ms';
    });

    function show(el) {
      el.classList.add('v3-in');
      el.addEventListener('transitionend', function h() {
        el.style.transitionDelay = '';
        el.removeEventListener('transitionend', h);
      });
    }

    // شبكة أمان: مفيش محتوى يفضل مخفي لو المراقب ما اشتغلش (قفزة، تمرير سريع، تصوير كامل)
    setTimeout(function () {
      els.forEach(function (el) {
        if (!el.classList.contains('v3-in')) {
          el.style.transitionDelay = '0ms';
          el.classList.add('v3-in');
        }
      });
    }, 2400);

    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting) { show(e.target); io.unobserve(e.target); }
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
      els.forEach(function (el) { io.observe(el); });
    } else {
      els.forEach(show);
    }
  }

  /* ---------- 3) دخول الهيرو + تتابع الكروت (Motion) ---------- */
  /* دخول الهيرو: حركة Transform فقط (بدون opacity) — أأمن وما بتسيبش نص مخفي */
  function motionParallax() {
    if (reduce || !M) return;
    var layers = document.querySelectorAll('.La-hero::before');
    var hero = document.querySelector('.La-hero, .Lb-hero, .auth-visual');
    if (!hero) return;
    try {
      if (M.scroll && M.animate) {
        // حركة خفيفة مرتبطة بالتمرير على خلفية الهيرو (Transform فقط)
        M.scroll(M.animate(hero, { y: [0, -18] }, { ease: 'linear' }), {
          target: hero, offset: ['start start', 'end start']
        });
      }
    } catch (e) { /* الحركة اختيارية */ }
  }

  function heroMotion() { motionParallax(); }

  /* ---------- 4) عدّاد أرقام بنمط NumberFlow ---------- */
  function digits(n) { return String(n).split(''); }

  function buildCounter(el, value, pad) {
    el.textContent = '';
    var wrap = document.createElement('span');
    wrap.className = 'v3-num';
    wrap.setAttribute('aria-hidden', 'true');
    digits(value).forEach(function (d, i) {
      var col = document.createElement('span');
      col.className = 'v3-num__d';
      var strip = document.createElement('span');
      // شريط 0..9 مرتين عشان التدحرج يمشي في اتجاه واحد
      var s = document.createElement('span');
      s.textContent = '0123456789';
      s.style.display = 'block';
      s.style.lineHeight = '1em';
      s.style.transform = 'translateY(-' + d + 'em)';
      s.style.transition = 'transform 700ms cubic-bezier(.16,1,.3,1)';
      s.style.transitionDelay = (i * 45) + 'ms';
      strip.appendChild(s);
      col.appendChild(strip);
      wrap.appendChild(col);
    });
    el.appendChild(wrap);
    el.setAttribute('aria-label', String(value));
    // ابدأ من 0 ثم اطلع للرقم
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        Array.prototype.forEach.call(wrap.querySelectorAll('span > span'), function (s, i) {
          var d = digits(value)[i];
          s.style.transform = 'translateY(-' + d + 'em)';
        });
      });
    });
  }

  function counters() {
    if (reduce) return;
    var targets = document.querySelectorAll('[data-v3-count]');
    if (!targets.length) return;
    var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        var n = parseInt((e.target.textContent || '').replace(/[^\d]/g, ''), 10);
        if (!isNaN(n) && n >= 0 && n < 1000) buildCounter(e.target, n);
      });
    }, { threshold: 0.4 }) : null;
    Array.prototype.forEach.call(targets, function (t) { io ? io.observe(t) : null; });
  }

  /* ---------- 5) تفاعل خفيف: ضغط الكروت + منع القفزة ---------- */
  function polish() {
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a) return;
      var id = a.getAttribute('href');
      if (id.length < 2) return;
      var t = document.querySelector(id);
      if (t) { e.preventDefault(); t.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); }
    });
  }

  function init() {
    markNav();
    headerScroll();
    heroMotion();
    reveal();
    counters();
    polish();
    // صفحات فيها محتوى بيتحمّل بعدين (كروت مضافة بالجافاسكريبت)
    setTimeout(reveal, 900);
    setTimeout(reveal, 2200);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
