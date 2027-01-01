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
     ====================================================================== */
  function mobileFilters() {
    if (document.querySelector('.v4-filters')) return;
    var side = document.querySelector('.Ld-side');
    if (!side) return;
    var groups = side.querySelectorAll('h3');
    if (!groups.length) return;
    var box = document.createElement('div');
    box.className = 'v4-filters';
    box.setAttribute('aria-label', 'تصفية النتائج');
    var html = '';
    Array.prototype.forEach.call(groups, function (h) {
      var ul = h.nextElementSibling;
      if (!ul || ul.tagName !== 'UL') return;
      var chips = '';
      Array.prototype.forEach.call(ul.querySelectorAll('a'), function (a) {
        var b = a.querySelector('b');
        var label = a.textContent.trim();
        if (b) label = label.replace(b.textContent.trim(), '').trim();
        var active = a.hasAttribute('aria-current') || a.classList.contains('is-active') ||
          (a.getAttribute('href') && location.search && a.getAttribute('href') === location.pathname + location.search);
        chips += '<a class="v4-chip' + (active ? ' is-active' : '') + '" href="' + a.getAttribute('href') + '"' +
          (active ? ' aria-current="page"' : '') + '>' + label +
          (b ? '<b>' + b.textContent.trim() + '</b>' : '') + '</a>';
      });
      if (chips) html += '<div class="v4-filters__row"><span class="v4-filters__lbl">' + h.textContent.trim() + '</span>' + chips + '</div>';
    });
    if (!html) return;
    box.innerHTML = html;

    var anchor = document.querySelector('.Ld-res') || document.querySelector('.Ld-grid2') ||
      document.querySelector('.v-grid') || document.querySelector('main');
    if (!anchor) return;
    // قبل النتائج مباشرة
    var host = anchor.closest('.container') || anchor.parentNode;
    host.insertBefore(box, anchor);
  }

  /* ======================================================================
     5) كورس «ابدأ على مستقل»: مشغّل + اختبار
     ====================================================================== */
  var QUIZ_URL = '/assets/data/mostaql-quizzes.json';
  var PASS = 50;

  function key(n) { return 'v4-mostaql-' + n; }
  function getRes(n) {
    try { return JSON.parse(localStorage.getItem(key(n)) || 'null'); } catch (e) { return null; }
  }
  function setRes(n, res) {
    try { localStorage.setItem(key(n), JSON.stringify(res)); } catch (e) {}
  }

  function player() {
    var root = document.querySelector('[data-v4-course]');
    if (!root) return;
    var lessons = Array.prototype.slice.call(root.querySelectorAll('.v4-lesson'));
    if (!lessons.length) return;

    var panel = root.querySelector('.v4-player');
    var frame = panel && panel.querySelector('.v4-player__frame');
    var titleEl = panel && panel.querySelector('.v4-player__t');
    var closeBtn = panel && panel.querySelector('.v4-player__x');
    var quizBox = root.querySelector('.v4-quiz');
    var progressFill = root.querySelector('.v4-progress__fill');
    var progressTxt = root.querySelector('.v4-progress__txt');
    var current = null;
    var quizzes = null;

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

    function loadQuiz(n) {
      if (!quizBox) return;
      quizBox.innerHTML = '<div class="v4-loader is-on"><span class="v4-loader__dot"></span><span class="v4-loader__dot"></span><span class="v4-loader__dot"></span><span>بيت حمّل الاختبار…</span></div>';
      quizBox.hidden = false;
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

    function openLesson(btn) {
      var n = btn.dataset.lesson;
      var vid = btn.dataset.video;
      lessons.forEach(function (l) { l.classList.toggle('is-active', l === btn); });
      current = n;
      if (panel && frame) {
        if (vid) {
          frame.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + vid +
            '?rel=0&modestbranding=1&playsinline=1" title="' + (btn.dataset.title || '') +
            '" allow="accelerometer;autoplay;clipboard-write;encrypted-media;gyroscope;picture-in-picture;web-share" allowfullscreen loading="lazy"></iframe>';
          panel.hidden = false;
          if (titleEl) titleEl.textContent = btn.dataset.title || '';
        } else {
          frame.innerHTML = '';
          panel.hidden = true;
        }
      }
      if (btn.getAttribute('aria-disabled') === 'true') {
        if (quizBox) {
          quizBox.hidden = false;
          quizBox.innerHTML = '<p class="v4-note">الدرس السابع لسه مش منشور على قناة عرب فريلانسر، فمفيش فيديو ولا اختبار ليه دلوقتي. أول ما ينزل هيظهر هنا على طول.</p>';
        }
        return;
      }
      loadQuiz(n);
    }

    lessons.forEach(function (btn) {
      btn.addEventListener('click', function () { openLesson(btn); });
    });
    if (closeBtn && panel) {
      closeBtn.addEventListener('click', function () {
        panel.hidden = true;
        if (frame) frame.innerHTML = '';
        lessons.forEach(function (l) { l.classList.remove('is-active'); });
      });
    }
    updateProgress();
  }

  /* ======================================================================
     التشغيل
     ====================================================================== */
  function init() {
    headerAutoHide();
    scrollMemory();
    mobileFilters();
    player();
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
