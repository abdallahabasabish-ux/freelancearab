/* ============================================================================
   v4.js — تطبيق الويب المسطّح: تمرير زي فيسبوك + مشغّل دروس واختبارات
   - هيدر يختفي مع النزول ويرجع مع الطلوع
   - تحميل تلقائي عند الوصول لآخر القائمة (بدون reload)
   - الحفاظ على موضع التمرير عند الرجوع
   - شرائح فلاتر للموبايل
   - مشغّل يوتيوب + اختبار 4 أسئلة (نجاح 50%) لكورس «ابدأ على مستقل»
   ========================================================================== */
(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var HIDE_AFTER = 140;

  /* ======================================================================
     1) الهيدر: يختفي مع النزول ويرجع مع الطلوع
     ====================================================================== */
  function headerAutoHide() {
    var last = window.scrollY || 0;
    var ticking = false;
    function apply() {
      var y = window.scrollY || 0;
      var dy = y - last;
      if (y <= 40) {
        document.body.classList.remove('v4-hdr-down');
        document.body.classList.add('v4-hdr-up');
      } else if (dy > 6 && y > HIDE_AFTER) {
        document.body.classList.add('v4-hdr-down');
        document.body.classList.remove('v4-hdr-up');
      } else if (dy < -6) {
        document.body.classList.remove('v4-hdr-down');
        document.body.classList.add('v4-hdr-up');
      }
      last = y;
      ticking = false;
    }
    window.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(apply);
    }, { passive: true });
    apply();
  }

  /* ======================================================================
     2) الحفاظ على موضع التمرير عند الرجوع
     ====================================================================== */
  var SCROLL_KEY = 'v4-scroll:' + location.pathname + location.search;
  function scrollMemory() {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    window.addEventListener('pagehide', function () {
      try { sessionStorage.setItem(SCROLL_KEY, String(Math.round(window.scrollY || 0))); } catch (e) {}
    });
    var nav = (performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || null;
    var isBack = nav && nav.type === 'back_forward';
    var saved = 0;
    try { saved = parseInt(sessionStorage.getItem(SCROLL_KEY) || '0', 10) || 0; } catch (e) {}
    if (!saved || saved < 200) return;
    if (!isBack) return;
    // نفتح كروت كفاية الأول عشان الصفحة تبقى بطول الموضع المحفوظ
    var tries = 0;
    (function step() {
      var enough = document.documentElement.scrollHeight - window.innerHeight >= saved + 80;
      if (!enough && tries < 12) {
        var btn = document.querySelector('.afa-loadmore button');
        if (btn) { btn.click(); tries++; setTimeout(step, 60); return; }
      }
      window.scrollTo({ top: saved, behavior: 'auto' });
      setTimeout(function () { window.scrollTo({ top: saved, behavior: 'auto' }); }, 120);
    })();
  }

  /* ======================================================================
     3) التحميل التلقائي (infinite) بدل زرار «شوف المزيد»
     ====================================================================== */
  function infiniteFeed() {
    var wrap = document.querySelector('.afa-loadmore');
    if (!wrap) return;
    var btn = wrap.querySelector('button');
    if (!btn) return;

    var loader = document.createElement('div');
    loader.className = 'v4-loader';
    loader.setAttribute('aria-hidden', 'true');
    loader.innerHTML = '<span class="v4-loader__dot"></span><span class="v4-loader__dot"></span><span class="v4-loader__dot"></span><span>بيت حمّل المزيد…</span>';

    var sentinel = document.createElement('div');
    sentinel.className = 'v4-sentinel';

    wrap.parentNode.insertBefore(loader, wrap.nextSibling);
    wrap.parentNode.insertBefore(sentinel, loader.nextSibling);

    var busy = false;
    function more() {
      if (busy) return;
      if (document.querySelector('.afa-loadmore') === null) return;
      busy = true;
      loader.classList.add('is-on');
      btn.click();
      setTimeout(function () {
        loader.classList.remove('is-on');
        busy = false;
        if (!document.querySelector('.afa-loadmore')) {
          if (io) io.disconnect();
        }
      }, reduce ? 60 : 260);
    }

    var io = null;
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { if (e.isIntersecting) more(); });
      }, { rootMargin: '700px 0px' });
      io.observe(sentinel);
    }
  }

  /* ======================================================================
     4) شرائح فلاتر الموبايل (بدل السايدبار اللي كان آخر الصفحة)
     - شريط مختصر (سطر واحد) بيتفتح بالضغط، عشان ما يغطّيش محتوى الكروت
     - العدد جوه الشريحة بيظهر بس لما بيفرّق فعلاً
     ====================================================================== */
  function mobileFilters() {
    if (document.querySelector('.v4-filters')) return;
    var side = document.querySelector('.Ld-side');
    if (!side) return;
    var groups = side.querySelectorAll('h3');
    if (!groups.length) return;
    // عدد الكورسات المتاحة فعلاً (المش معلَّمة «قيد الإعداد»)
    var available = document.querySelectorAll('.v-course:not(.v-course--soon)').length;
    var box = document.createElement('div');
    box.className = 'v4-filters';
    box.setAttribute('aria-label', 'تصفية النتائج');
    var html = '';
    var current = '';
    var noFilter = !location.search;
    Array.prototype.forEach.call(groups, function (h, gi) {
      var ul = h.nextElementSibling;
      if (!ul || ul.tagName !== 'UL') return;
      var chips = '';
      // مخرج سريع من أي فلتر: «الكل»
      if (gi === 0) {
        chips += '<a class="v4-chip' + (noFilter ? ' is-active' : '') + '" href="/courses.html"' +
          (noFilter ? ' aria-current="page"' : '') + '>الكل</a>';
      }
      Array.prototype.forEach.call(ul.querySelectorAll('a'), function (a) {
        var b = a.querySelector('b');
        var n = b ? parseInt(b.textContent.trim(), 10) : NaN;
        // العدد يظهر بس لو بيقل عن إجمالي المتاح (يعني بيفرّق)، مش «1» مكرر جنب كل حاجة
        var showN = !isNaN(n) && available > 1 && n < available;
        var label = a.textContent.trim();
        if (b) label = label.replace(b.textContent.trim(), '').trim();
        var active = a.hasAttribute('aria-current') || a.classList.contains('is-active') ||
          (a.getAttribute('href') && location.search && a.getAttribute('href') === location.pathname + location.search);
        if (active && !current) current = label;
        chips += '<a class="v4-chip' + (active ? ' is-active' : '') + '" href="' + a.getAttribute('href') + '"' +
          (active ? ' aria-current="page"' : '') + '>' + label +
          (showN ? '<b>' + n + '</b>' : '') + '</a>';
      });
      if (chips) html += '<div class="v4-filters__row"><span class="v4-filters__lbl">' + h.textContent.trim() + '</span>' + chips + '</div>';
    });
    if (!html) return;
    box.innerHTML =
      '<button class="v4-filters__toggle" type="button" aria-expanded="false" aria-controls="v4FiltersBody">' +
        '<svg class="v-ico" aria-hidden="true"><use href="/assets/icons/sprite-v2.svg#i-level"></use></svg>' +
        '<span class="v4-filters__ttl">تصفية</span>' +
        (current ? '<span class="v4-filters__on">' + current + '</span>' : '') +
        '<svg class="v-ico v4-filters__caret" aria-hidden="true"><use href="/assets/icons/sprite-v2.svg#i-chevron-down"></use></svg>' +
      '</button>' +
      '<div class="v4-filters__body" id="v4FiltersBody">' + html + '</div>';

    var anchor = document.querySelector('.Ld-res') || document.querySelector('.Ld-grid2') ||
      document.querySelector('.v-grid') || document.querySelector('main');
    if (!anchor) return;
    // قبل النتائج مباشرة
    var host = anchor.closest('.container') || anchor.parentNode;
    host.insertBefore(box, anchor);

    var btn = box.querySelector('.v4-filters__toggle');
    if (btn) btn.addEventListener('click', function () {
      var open = box.classList.toggle('is-open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }


  /* ======================================================================
     4b) موبايل: كارت الشراء ينزل تحت مشغّل الدروس
     ====================================================================== */
  function mobileBuyCard() {
    var mq = window.matchMedia('(max-width:900px)');
    var band = document.querySelector('.v4-band');
    var course = document.querySelector('.Le-course');
    if (!band || !course) return;
    var buy = course.querySelector('.v-buycard');
    if (!buy) return;
    var home = buy.parentNode;
    function apply() {
      if (mq.matches) {
        if (buy.parentNode !== band.parentNode || buy.previousElementSibling !== band) {
          band.parentNode.insertBefore(buy, band.nextSibling);
        }
      } else if (buy.parentNode !== home) {
        home.appendChild(buy);
      }
    }
    apply();
    if (mq.addEventListener) mq.addEventListener('change', apply);
    else if (mq.addListener) mq.addListener(apply);
  }

  /* ======================================================================
     5) كورس «ابدأ على مستقل»: مشغّل + اختبار
     ====================================================================== */
  var QUIZ_URL = '/assets/data/mostaql-quizzes.json';
  var LESSONS_URL = '/assets/data/mostaql-lessons.json';
  var PASS = 50;
  var UNLOCK_AT = 0.9;   /* 90% من مدة الفيديو أو النهاية */

  function key(n) { return 'v4-mostaql-' + n; }
  function ukey(n) { return 'v4-mostaql-watched-' + n; }
  function getRes(n) {
    try { return JSON.parse(localStorage.getItem(key(n)) || 'null'); } catch (e) { return null; }
  }
  function setRes(n, res) {
    try { localStorage.setItem(key(n), JSON.stringify(res)); } catch (e) {}
  }
  function isUnlocked(n) {
    try { return localStorage.getItem(ukey(n)) === '1'; } catch (e) { return false; }
  }
  function setUnlocked(n) {
    try { localStorage.setItem(ukey(n), '1'); } catch (e) {}
  }

  /* ---- YouTube IFrame API (تحميل مرة واحدة) ---- */
  var ytQueue = [], ytLoading = false;
  function loadYT(cb) {
    if (window.YT && window.YT.Player) { cb(); return; }
    ytQueue.push(cb);
    if (ytLoading) return;
    ytLoading = true;
    window.onYouTubeIframeAPIReady = function () {
      ytQueue.forEach(function (f) { try { f(); } catch (e) {} });
      ytQueue = [];
    };
    var tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(tag);
  }

  function player() {
    var root = document.querySelector('[data-v4-course]');
    if (!root) return;
    var lessons = Array.prototype.slice.call(root.querySelectorAll('.v4-lesson'));
    if (!lessons.length) return;

    var frameEl = root.querySelector('.v4-player__frame');
    var panel = root.querySelector('.v4-player');
    var numEl = root.querySelector('[data-v4-num]');
    var titleEl = root.querySelector('[data-v4-title]');
    var descEl = root.querySelector('[data-v4-desc]');
    var quizBox = root.querySelector('.v4-quiz');
    var progressFill = root.querySelector('.v4-progress__fill');
    var progressTxt = root.querySelector('.v4-progress__txt');

    var current = null, yt = null, ticker = null, quizzes = null, meta = null;

    function updateProgress() {
      var done = lessons.filter(function (l) {
        var r = getRes(l.dataset.lesson);
        return r && r.pass;
      }).length;
      if (progressFill) progressFill.style.width = Math.round((done / lessons.length) * 100) + '%';
      if (progressTxt) progressTxt.textContent = 'خلصت ' + done + ' من ' + lessons.length + ' درس';
      lessons.forEach(function (l) {
        var r = getRes(l.dataset.lesson);
        l.classList.toggle('is-done', !!(r && r.pass));
      });
    }

    function lockedHTML(n) {
      var l = (meta || []).filter(function (x) { return String(x.n) === String(n); })[0] || {};
      var title = l.title || '';
      return '<div class="v4-lock">' +
        '<div class="v4-lock__ico" aria-hidden="true">🔒</div>' +
        '<h3 class="v4-lock__t">الاختبار مقفول لحد ما تشوف الدرس</h3>' +
        '<p class="v4-lock__p">شوف الدرس ' + n + (title ? ' «' + title + '»' : '') +
        ' عشان الاختبار يتفتح. بيتفتح لوحده لما توصل لـ90% من الفيديو أو تخلّصه.</p>' +
        '<div class="v4-lock__bar"><span data-v4-watched></span></div>' +
        '<p class="v4-lock__pct" data-v4-pct>اتفرجت 0% من الدرس</p>' +
        '</div>';
    }

    function setWatched(pct) {
      var bar = quizBox.querySelector('[data-v4-watched]');
      var txt = quizBox.querySelector('[data-v4-pct]');
      var p = Math.max(0, Math.min(100, Math.round(pct)));
      if (bar) bar.style.width = p + '%';
      if (txt) txt.textContent = 'اتفرجت ' + p + '% من الدرس';
    }

    function unlockIfWatched() {
      if (!current || isUnlocked(current)) return;
      setUnlocked(current);
      loadQuiz(current);
      toast('اتفتح اختبار الدرس ' + current + ' — تقدر تجاوبه دلوقتي.');
    }

    function toast(msg) {
      if (window.AFA && window.AFA.toast) { window.AFA.toast(msg); return; }
      var t = document.createElement('div');
      t.className = 'v4-toast';
      t.textContent = msg;
      document.body.appendChild(t);
      setTimeout(function () { t.classList.add('is-on'); }, 20);
      setTimeout(function () { t.classList.remove('is-on'); setTimeout(function () { t.remove(); }, 300); }, 3600);
    }

    function startTracking() {
      if (ticker) clearInterval(ticker);
      ticker = setInterval(function () {
        if (!yt || typeof yt.getCurrentTime !== 'function') return;
        var dur = 0, cur = 0;
        try { dur = yt.getDuration(); cur = yt.getCurrentTime(); } catch (e) { return; }
        if (!dur) return;
        var pct = (cur / dur) * 100;
        setWatched(pct);
        if (pct >= UNLOCK_AT * 100) unlockIfWatched();
      }, 1000);
    }

    function loadQuiz(n) {
      if (!quizBox) return;
      quizBox.hidden = false;
      quizBox.innerHTML = '<div class="v4-loader is-on"><span class="v4-loader__dot"></span><span class="v4-loader__dot"></span><span class="v4-loader__dot"></span><span>بيت حمّل الاختبار…</span></div>';
      var go = function (data) {
        var set = (data || []).filter(function (x) { return String(x.lesson) === String(n); })[0];
        if (!set) { quizBox.innerHTML = '<p class="v4-note">الاختبار ده لسه مش متاح.</p>'; return; }
        renderQuiz(set, quizBox, n);
      };
      if (quizzes) return go(quizzes);
      fetch(QUIZ_URL, { cache: 'force-cache' })
        .then(function (r) { return r.json(); })
        .then(function (d) { quizzes = d; go(d); })
        .catch(function () {
          quizBox.innerHTML = '<p class="v4-note">تعذر تحميل الاختبار. جرّب تحديث الصفحة.</p>';
        });
    }

    function renderQuiz(set, box, n) {
      var prev = getRes(n);
      var html = '<div class="v4-quiz__head"><h3>اختبار الدرس ' + set.lesson + '</h3>' +
        '<span>4 أسئلة · النجاح ' + PASS + '% · لازم ' + Math.ceil(set.questions.length * PASS / 100) + ' صح من ' + set.questions.length + '</span></div><form novalidate>';
      set.questions.forEach(function (q, qi) {
        html += '<div class="v4-q" data-q="' + q.id + '"><p class="v4-q__p"><span class="v4-q__n">' + (qi + 1) + '</span>' + q.prompt + '</p><div class="v4-q__opts">';
        q.options.forEach(function (o) {
          html += '<label class="v4-opt"><input type="radio" name="q' + qi + '" value="' + o.id + '"><span>' + o.text + '</span></label>';
        });
        html += '</div></div>';
      });
      html += '<div class="v4-quiz__foot"><button class="v-btn v-btn--primary" type="submit">صحّح الاختبار</button>' +
        '<span class="v4-quiz__score" role="status"></span></div></form>';
      box.innerHTML = html;

      var form = box.querySelector('form');
      var scoreEl = box.querySelector('.v4-quiz__score');
      if (prev) {
        scoreEl.textContent = (prev.pass ? 'نجحت قبل كده: ' : 'آخر نتيجة: ') + prev.score + ' من ' + prev.total;
        scoreEl.className = 'v4-quiz__score ' + (prev.pass ? 'is-pass' : 'is-fail');
      }
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var correct = 0, answered = 0;
        set.questions.forEach(function (q, qi) {
          var picked = form.querySelector('input[name="q' + qi + '"]:checked');
          var right = set.correctByQuestionId && set.correctByQuestionId[q.id];
          if (picked) answered++;
          var wrapEl = form.querySelector('.v4-q[data-q="' + q.id + '"]');
          Array.prototype.forEach.call(wrapEl.querySelectorAll('.v4-opt'), function (lab) {
            var input = lab.querySelector('input');
            lab.classList.remove('is-right', 'is-wrong');
            if (input.value === right) lab.classList.add('is-right');
            else if (picked && input.checked) lab.classList.add('is-wrong');
          });
          if (picked && picked.value === right) correct++;
        });
        if (!answered) {
          scoreEl.textContent = 'جاوب على سؤال واحد على الأقل.';
          scoreEl.className = 'v4-quiz__score is-fail';
          return;
        }
        var pct = Math.round((correct / set.questions.length) * 100);
        var pass = pct >= PASS;
        scoreEl.textContent = correct + ' من ' + set.questions.length + ' · ' + pct + '% — ' + (pass ? 'نجحت ✓' : 'محتاج تحاول تاني');
        scoreEl.className = 'v4-quiz__score ' + (pass ? 'is-pass' : 'is-fail');
        setRes(n, { score: correct, total: set.questions.length, pass: pass, at: Date.now() });
        updateProgress();
      });
    }

    function setHead(n) {
      var l = (meta || []).filter(function (x) { return String(x.n) === String(n); })[0] || {};
      if (numEl) numEl.textContent = n;
      if (titleEl) titleEl.textContent = l.title || '';
      if (descEl) descEl.textContent = l.desc || '';
    }

    function openLesson(btn) {
      var n = btn.dataset.lesson;
      var vid = btn.dataset.video;
      lessons.forEach(function (l) { l.classList.toggle('is-active', l === btn); });
      current = n;
      setHead(n);
      if (btn.getAttribute('aria-disabled') === 'true' || !vid) {
        if (panel) panel.hidden = true;
        if (ticker) { clearInterval(ticker); ticker = null; }
        if (quizBox) {
          quizBox.hidden = false;
          quizBox.innerHTML = '<p class="v4-note">الدرس السابع لسه مش منشور على قناة عرب فريلانسر، فمفيش فيديو ولا اختبار ليه دلوقتي. أول ما ينزل هيظهر هنا على طول.</p>';
        }
        return;
      }
      if (panel) panel.hidden = false;
      /* المشغّل */
      if (yt && typeof yt.loadVideoById === 'function') {
        yt.loadVideoById(vid);
      } else {
        frameEl.innerHTML = '<div id="v4yt"></div>';
        loadYT(function () {
          yt = new window.YT.Player('v4yt', {
            videoId: vid,
            playerVars: { rel: 0, modestbranding: 1, playsinline: 1, origin: location.origin },
            events: {
              onReady: function () { startTracking(); },
              onStateChange: function (e) {
                if (e.data === 0) unlockIfWatched();
                if (e.data === 1) startTracking();
              }
            }
          });
        });
      }
      startTracking();
      /* الاختبار */
      if (isUnlocked(n)) loadQuiz(n);
      else if (quizBox) { quizBox.hidden = false; quizBox.innerHTML = lockedHTML(n); setWatched(0); }
    }

    lessons.forEach(function (btn) {
      btn.addEventListener('click', function () { openLesson(btn); });
    });

    /* بيانات الدروس (وصف كل درس) */
    fetch(LESSONS_URL, { cache: 'force-cache' })
      .then(function (r) { return r.json(); })
      .then(function (d) { meta = d.lessons || []; setHead(current || 1); })
      .catch(function () {});

    updateProgress();
    /* افتح الدرس الأول على طول زي المنصات */
    var first = lessons.filter(function (l) { return l.dataset.video; })[0] || lessons[0];
    if (first) openLesson(first);
  }

  /* ======================================================================
     نقاط شريط «مقالات مرتبطة» على الموبايل: بتتحرك مع السحب وبتنقلك للكارت
     ====================================================================== */
  function relatedDots() {
    var strip = document.querySelector('.v4-related .v4-posts');
    if (!strip) return;
    var items = [].slice.call(strip.children);
    if (items.length < 2 || items.length > 8) return;

    var box = document.createElement('div');
    box.className = 'v4-dots';
    box.setAttribute('role', 'tablist');
    box.setAttribute('aria-label', 'مقالات مرتبطة');

    var btns = items.map(function (li, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-label', 'المقال ' + (i + 1));
      b.addEventListener('click', function () {
        var d = li.getBoundingClientRect().left - strip.getBoundingClientRect().left;
        strip.scrollBy({ left: d, behavior: reduce ? 'auto' : 'smooth' });
      });
      box.appendChild(b);
      return b;
    });
    strip.parentNode.insertBefore(box, strip.nextSibling);

    var raf = 0;
    function sync() {
      raf = 0;
      var on = strip.scrollWidth - strip.clientWidth > 8;
      box.classList.toggle('is-on', on);
      if (!on) return;
      var base = strip.getBoundingClientRect().left, best = 0, bestD = Infinity;
      items.forEach(function (li, i) {
        var d = Math.abs(li.getBoundingClientRect().left - base);
        if (d < bestD - 1) { bestD = d; best = i; }
      });
      btns.forEach(function (b, i) { b.setAttribute('aria-current', i === best ? 'true' : 'false'); });
    }
    function queue() { if (!raf) raf = requestAnimationFrame(sync); }

    strip.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    sync();
  }

  /* ======================================================================
     التشغيل
     ====================================================================== */
  function init() {
    headerAutoHide();
    scrollMemory();
    mobileFilters();
    mobileBuyCard();
    player();
    relatedDots();
    // fast.js بيبني زرار «شوف المزيد» بعد التحميل — نستنى لحد ما يظهر
    var tries = 0;
    (function waitMore() {
      if (document.querySelector('.afa-loadmore button')) { infiniteFeed(); return; }
      if (tries++ < 40) setTimeout(waitMore, 100);
    })();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
