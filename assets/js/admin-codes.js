/* ============================================================
   admin-codes.js — أكواد الخصم واستخداماتها
   المصادر: discountCodes (الأكواد) + collection-group enrollments (الاستخدامات)
   كل الفلترة والجمع بيحصل محلياً بعد قراءتين.
   ============================================================ */

import { db } from './firebase-config.js';
import {
  collection, getDocs, collectionGroup, query, where
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { requireAdmin } from './admin-guard.js';
import { normalizeAr } from './courses-data.js';
import { isDemo, money } from './pricing.js';

const $ = (s) => document.querySelector(s);
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const DEMO_CODES = [
  { id: 'FREE100',   percent: 100, maxUses: 50, usedCount: 12, active: true,  scope: 'all' },
  { id: 'SAVE50',    percent: 50,  maxUses: 0,  usedCount: 3,  active: true,  scope: 'all' },
  { id: 'USEDUP',    percent: 100, maxUses: 2,  usedCount: 2,  active: true,  scope: 'all' },
  { id: 'EXPIRED',   percent: 30,  maxUses: 0,  usedCount: 0,  active: true,  scope: 'all',
    expiresAt: { seconds: 1767225600 } },
  { id: 'PAUSED',    percent: 40,  maxUses: 0,  usedCount: 0,  active: false, scope: 'all' },
  { id: 'DESIGN100', percent: 100, maxUses: 20, usedCount: 0,  active: true,  scope: ['demo-design'] }
];

const DEMO_REDEMPTIONS = [
  { courseId: 'demo-photoshop', courseTitle: 'فوتوشوب 2026 من الصفر', code: 'FREE100',
    percent: 100, list: 899, total: 0, status: 'active',
    studentName: 'سارة محمود', studentEmail: 'sara@example.com', at: 1766900000 },
  { courseId: 'demo-photoshop', courseTitle: 'فوتوشوب 2026 من الصفر', code: 'SAVE50',
    percent: 50, list: 899, total: 449, status: 'pending_payment',
    studentName: 'أحمد سمير', studentEmail: 'ahmed@example.com', at: 1766800000 },
  { courseId: 'demo-photoshop', courseTitle: 'فوتوشوب 2026 من الصفر', code: 'FREE100',
    percent: 100, list: 899, total: 0, status: 'active',
    studentName: 'منة الله حسن', studentEmail: 'menna@example.com', at: 1766600000 },
  { courseId: 'demo-design', courseTitle: 'أساسيات التصميم الجرافيكي', code: 'DESIGN100',
    percent: 100, list: 649, total: 0, status: 'active',
    studentName: 'يوسف عادل', studentEmail: 'youssef@example.com', at: 1766400000 }
];

let codes = [];
let redemptions = [];

/* وضع المعاينة: بيانات تجريبية فقط، بدون قراءة Firestore ولا صلاحيات إدارة */
if (isDemo()) {
  main();
} else {
  const ctx = await requireAdmin();
  if (ctx) main();
}

async function main() {
  if (isDemo()) {
    $('#demoNote').hidden = false;
    codes = DEMO_CODES.slice();
    redemptions = DEMO_REDEMPTIONS.map((r) => ({ ...r, at: { seconds: r.at } }));
  } else {
    await loadReal();
  }
  $('#adminSkeleton').hidden = true;
  $('#adminContent').hidden = false;
  renderCodes();
  renderRedemptions();
  $('#searchInput').addEventListener('input', renderRedemptions);
  $('#exportBtn').addEventListener('click', exportCSV);
}

async function loadReal() {
  const [codesSnap, enrollSnap] = await Promise.all([
    getDocs(collection(db, 'discountCodes')).catch(() => ({ docs: [] })),
    getDocs(query(collectionGroup(db, 'enrollments'), where('code', '!=', null))).catch(() => ({ docs: [] }))
  ]);

  codes = codesSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.usedCount || 0) - (a.usedCount || 0));

  redemptions = enrollSnap.docs.map((d) => {
    const e = d.data();
    return {
      courseId: e.courseId || d.id,
      courseTitle: e.courseTitle || e.courseId || d.id,
      code: e.code || '',
      percent: Number(e.discountPercent || 0),
      list: Number(e.listPrice || 0),
      total: Number(e.totalPaid ?? e.total ?? 0),
      status: e.status || (Number(e.totalPaid ?? e.total ?? 0) === 0 ? 'active' : 'pending_payment'),
      studentName: e.studentName || e.fullName || '',
      studentEmail: e.studentEmail || e.email || '',
      at: e.createdAt || null
    };
  }).sort((a, b) => (secs(b.at) - secs(a.at)));
}

function secs(ts) {
  if (!ts) return 0;
  if (typeof ts.toDate === 'function') return ts.toDate().getTime() / 1000;
  if (typeof ts.seconds === 'number') return ts.seconds;
  const d = new Date(ts);
  return isNaN(d) ? 0 : d.getTime() / 1000;
}
function fmtDate(ts) {
  const s = secs(ts);
  if (!s) return '—';
  return new Date(s * 1000).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', year: 'numeric' });
}

/* ==================== الأكواد ==================== */
function renderCodes() {
  $('#codesEmpty').hidden = codes.length > 0;

  $('#statCodes').textContent = codes.filter((c) => c.active !== false).length;
  $('#statUses').textContent = codes.reduce((n, c) => n + Number(c.usedCount || 0), 0);
  $('#statFree').textContent = redemptions.filter((r) => Number(r.total) === 0).length;
  $('#statDiscount').textContent = new Intl.NumberFormat('en-US').format(
    redemptions.reduce((n, r) => n + Math.max(0, Number(r.list || 0) - Number(r.total || 0)), 0)
  );

  $('#codesList').innerHTML = codes.map((c) => {
    const used = Number(c.usedCount || 0);
    const max = Number(c.maxUses || 0);
    const pct = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;
    const exp = c.expiresAt ? fmtDate(c.expiresAt) : 'بدون تاريخ انتهاء';
    const scopeTxt = !c.scope || c.scope === 'all' ? 'كل الكورسات'
      : Array.isArray(c.scope) ? `${c.scope.length} كورس محدد` : 'كورس واحد';
    let state = '<span class="tag-soft ok">شغال</span>';
    if (c.active === false) state = '<span class="tag-soft off">موقوف</span>';
    else if (max > 0 && used >= max) state = '<span class="tag-soft warn">خلص رصيده</span>';
    else if (c.expiresAt && secs(c.expiresAt) * 1000 < Date.now()) state = '<span class="tag-soft warn">منتهي</span>';

    return `
    <div class="row-card card">
      <div class="row-main">
        <span class="row-title code-line"><span class="code-pill">${esc(c.id)}</span>${state}</span>
        <span class="row-meta" style="margin-top:.35rem;">
          <span><svg class="icon" aria-hidden="true"><use href="#i-percent"></use></svg>خصم ${Number(c.percent || 0)}%</span>
          <span><svg class="icon" aria-hidden="true"><use href="/assets/icons/sprite.svg#i-book-open"></use></svg>${esc(scopeTxt)}</span>
          <span><svg class="icon" aria-hidden="true"><use href="/assets/icons/sprite.svg#i-clock"></use></svg>${esc(exp)}</span>
        </span>
      </div>
      <div class="row-meta">
        <span class="usage-line">
          <span><svg class="icon" aria-hidden="true"><use href="/assets/icons/sprite.svg#i-users"></use></svg>${used}${max > 0 ? ' / ' + max : ' استخدام'}</span>
          ${max > 0 ? `<span class="bar-track"><span class="bar-fill" style="width:${pct}%"></span></span>` : ''}
        </span>
      </div>
    </div>`;
  }).join('');
}

/* ==================== الاستخدامات ==================== */
function renderRedemptions() {
  const q = normalizeAr($('#searchInput').value);
  const list = q
    ? redemptions.filter((r) => normalizeAr(
        `${r.code} ${r.courseTitle} ${r.studentName} ${r.studentEmail}`).includes(q))
    : redemptions;

  $('#redemptionsEmpty').hidden = list.length > 0;

  $('#redemptionsList').innerHTML = list.map((r) => {
    const free = Number(r.total) === 0;
    const badge = free
      ? '<span class="tag-soft ok">تسجيل مجاني</span>'
      : '<span class="tag-soft warn">بانتظار الدفع</span>';
    const money_txt = free
      ? '0 ج.م'
      : `${money(r.total)} <span style="color:var(--text-3);text-decoration:line-through;">${money(r.list)}</span>`;
    return `
    <div class="row-card card">
      <div class="row-main">
        <span class="row-title code-line"><span class="code-pill">${esc(r.code)}</span>${badge}
          <span class="tag-soft">خصم ${Number(r.percent || 0)}%</span></span>
        <span class="row-meta" style="margin-top:.35rem;">
          <span><svg class="icon" aria-hidden="true"><use href="/assets/icons/sprite.svg#i-graduation-cap"></use></svg>${esc(r.courseTitle)}</span>
          <span><svg class="icon" aria-hidden="true"><use href="/assets/icons/sprite.svg#i-user"></use></svg>${esc(r.studentName || 'بدون اسم')}</span>
          <span><svg class="icon" aria-hidden="true"><use href="/assets/icons/sprite.svg#i-mail"></use></svg><span dir="ltr">${esc(r.studentEmail || '—')}</span></span>
          <span><svg class="icon" aria-hidden="true"><use href="/assets/icons/sprite.svg#i-calendar"></use></svg>${esc(fmtDate(r.at))}</span>
        </span>
      </div>
      <div class="row-meta"><span><svg class="icon" aria-hidden="true"><use href="#i-receipt"></use></svg>${money_txt}</span></div>
    </div>`;
  }).join('');
}

/* ==================== CSV ==================== */
function exportCSV() {
  const head = ['code', 'percent', 'course', 'student', 'email', 'list', 'total', 'status', 'date'];
  const rows = redemptions.map((r) => [
    r.code, r.percent, r.courseTitle, r.studentName, r.studentEmail,
    r.list, r.total, r.status, fmtDate(r.at)
  ]);
  const csv = [head, ...rows]
    .map((row) => row.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'discount-redemptions.csv';
  a.click();
  URL.revokeObjectURL(a.href);
  window.AFA?.toast('تم تصدير الملف', 'success');
}
