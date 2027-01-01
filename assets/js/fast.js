/* fast.js — إحساس فيسبوك: شريط سفلي، فلترة فورية بدون reload، تحميل تدريجي */
(function () {
  'use strict';
  var SPRITE = '/assets/icons/sprite-v2.svg';

  function svgIcon(name) {
    return '<svg class="v-ico" aria-hidden="true"><use href="' + SPRITE + '#i-' + name + '"></use></svg>';
  }

  function buildBottomNav() {
    if (document.querySelector('.afa-bottomnav') || document.documentElement.hasAttribute('data-no-bottomnav')) return;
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
        svgIcon(it[2]) + '<span>' + it[1] + '</span></a>';
    }).join('');
    var nav = document.createElement('nav');
    nav.className = 'afa-bottomnav';
    nav.setAttribute('aria-label', 'تنقل سريع');
    nav.innerHTML = html;
    document.body.appendChild(nav);
  }

  var state = { q: '', cat: '', catSlug: '' };

  function allItems() {
    return Array.prototype.slice.call(document.querySelectorAll('.v-course, .Lf-row'));
  }
  function textOf(el) { return (el.getAttribute('data-search') || el.textContent || '').trim(); }
  function catOf(el) {
    var c = el.querySelector('.v-course__cat');
    return c ? c.textContent.trim() : '';
  }

  function applyFilter() {
    var list = allItems(), shown = 0, q = state.q.trim();
    list.forEach(function (el) {
      var ok = (!q || textOf(el).indexOf(q) > -1) && (!state.cat || catOf(el).indexOf(state.cat) > -1) &&
        (!state.catSlug || (el.getAttribute('data-category') || '') === state.catSlug);
      el.classList.toggle('afa-hidden', !ok);
      el.style.display = ok ? '' : 'none';
      if (ok) shown++;
    });
    var empty = document.getElementById('afaEmpty');
    if (!empty && list.length) {
      empty = document.createElement('p');
      empty.id = 'afaEmpty';
      empty.className = 'afa-empty';
      empty.textContent = 'مفيش نتائج مطابقة. جرّب كلمة تانية أو شيل الفلتر.';
      var host = list[0].parentNode;
      host.parentNode.insertBefore(empty, host.nextSibling);
    }
    if (empty) empty.hidden = shown > 0;
    syncSections();
  }

  /* الأقسام والعناوين تتبع نتيجة الفلترة (بس لما يكون فيه فلتر شغّال) */
  function filtersActive() { return !!(state.q.trim() || state.cat || state.catSlug); }

  function syncSections() {
    var active = filtersActive();
    Array.prototype.forEach.call(document.querySelectorAll('.Ld-sec-h'), function (h) {
      var grid = h.nextElementSibling;
      if (!grid || !grid.querySelector('.v-course')) return;
      var any = !active || Array.prototype.some.call(grid.querySelectorAll('.v-course'), function (c) {
        return c.style.display !== 'none';
      });
      h.hidden = !any;
      grid.hidden = !any;
    });
    var res = document.querySelector('.Ld-res');
    if (!res) return;
    var h2 = res.querySelector('h2');
    var grid = res.nextElementSibling;
    if (!h2 || !grid) return;
    if (res.dataset.afaOrig === undefined) res.dataset.afaOrig = h2.textContent.trim();
    var n = 0;
    Array.prototype.forEach.call(grid.querySelectorAll('.v-course'), function (c) {
      if (c.style.display !== 'none') n++;
    });
    res.hidden = active && n === 0;
    h2.textContent = !active ? res.dataset.afaOrig : (n === 1 ? 'كورس واحد متاح الآن' : n + ' كورس متاح الآن');
  }

  function wireSearch() {
    Array.prototype.forEach.call(document.querySelectorAll('input[type="search"]'), function (inp) {
      if (inp.dataset.afaWired) return;
      inp.dataset.afaWired = '1';
      inp.addEventListener('input', function () { state.q = inp.value || ''; applyFilter(); });
      var form = inp.closest('form');
      if (form) form.addEventListener('submit', function (e) { e.preventDefault(); });
    });
  }

  function wireChips() {
    Array.prototype.forEach.call(document.querySelectorAll('.v-chips .v-chip, .Ld-cats a'), function (chip) {
      if (chip.dataset.afaWired) return;
      chip.dataset.afaWired = '1';
      chip.addEventListener('click', function (e) {
        if (chip.getAttribute('href') === '#' || !chip.getAttribute('href')) e.preventDefault();
        Array.prototype.forEach.call(chip.parentNode.querySelectorAll('.v-chip'), function (c) {
          c.classList.remove('v-chip--active');
        });
        if (chip.classList.contains('v-chip')) chip.classList.add('v-chip--active');
        var label = chip.textContent.replace(/\s+/g, ' ').trim();
        state.cat = /^(الكل|كل الكورسات)/.test(label) ? '' : label;
        applyFilter();
      });
    });
  }

  var STEP = 6;
  function wireLoadMore() {
    Array.prototype.forEach.call(
      document.querySelectorAll('.v-grid, .Ld-grid2, .Lf-list, .Lc-row, .Lc-grid'), function (host) {
        if (host.dataset.afaMore) return;
        var kids = Array.prototype.filter.call(host.children, function (k) {
          return k.matches('.v-course, .Lf-row');
        });
        if (kids.length <= STEP) return;
        host.dataset.afaMore = '1';
        kids.forEach(function (k, i) { if (i >= STEP) k.classList.add('afa-hidden'); });
        var wrap = document.createElement('div');
        wrap.className = 'afa-loadmore';
        wrap.innerHTML = '<button class="v-btn v-btn--ghost" type="button">شوف المزيد (' + (kids.length - STEP) + ')</button>';
        host.parentNode.insertBefore(wrap, host.nextSibling);
        wrap.querySelector('button').addEventListener('click', function () {
          Array.prototype.filter.call(host.children, function (k) {
            return k.classList.contains('afa-hidden');
          }).slice(0, STEP).forEach(function (k) { k.classList.remove('afa-hidden'); });
          var left = Array.prototype.filter.call(host.children, function (k) {
            return k.classList.contains('afa-hidden');
          }).length;
          if (!left) wrap.remove(); else this.textContent = 'شوف المزيد (' + left + ')';
        });
      });
  }

  function init() {
    var params = new URLSearchParams(location.search);
    state.catSlug = params.get('cat') || '';
    state.q = params.get('q') || '';
    buildBottomNav();
    wireSearch();
    wireChips();
    wireLoadMore();
    if (state.q) {
      var inp = document.querySelector('input[type="search"]');
      if (inp) inp.value = state.q;
    }
    if (filtersActive()) applyFilter();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
