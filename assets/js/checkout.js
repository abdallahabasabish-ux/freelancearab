/* ============================================================
   checkout.js — صفحة إتمام الاشتراك: سعر ظاهر، كود خصم، إجمالي
   ============================================================ */
import { fetchCourseById, getThumb, escapeHtml, durationText, LEVELS } from './courses-data.js';
import { waitForAuth, initHeaderAuth } from './auth.js';
import {
  isDemo, priceOf, isPaid, money, totals, validateCode, CODE_MESSAGES,
  getEnrollment, hasAccess, enroll
} from './pricing.js';

const $ = (s) => document.querySelector(s);
const toast = (m, t) => window.AFA?.toast(m, t);
initHeaderAuth();

const params = new URLSearchParams(location.search);
const courseId = params.get('course') || '';
const startCode = params.get('code') || '';

let course = null, user = null, applied = { percent: 0, code: '' };

const DEMO_COURSE = {
  id: 'demo-design', title: 'أساسيات التصميم الجرافيكي', price: 899,
  shortDesc: 'من أول مبدأ تصميم لحد ملف جاهز للعميل.', lessonsCount: 24,
  level: 'beginner', category: 'التصميم', instructor: 'أكاديمية عرب فريلانسر'
};

(async function main() {
  if (isDemo()) $('#coDemo').hidden = false;

  if (!courseId) return showError();

  try {
    course = await fetchCourseById(courseId);
  } catch { /* مسودة */ }

  if (!course && isDemo()) course = DEMO_COURSE;
  if (!course) return showError();

  user = await Promise.race([
    waitForAuth().catch(() => null),
    new Promise((r) => setTimeout(() => r(null), 4000))
  ]);

  renderSummary();

  const existing = user ? await getEnrollment(user.uid, course.id) : null;
  if (user && hasAccess(course, existing)) return renderDone(course);

  if (isPaid(course) && startCode) {
    $('#coCode').value = startCode;
    applyCode(startCode, true);
  } else {
    updateTotals(0);
    renderPay();
  }
})();

function showError() {
  $('#coSkeleton').hidden = true;
  $('#coError').hidden = false;
}

function renderSummary() {
  $('#coSkeleton').hidden = true;
  $('#coWrap').hidden = false;
  $('#coCrumb').textContent = course.title;
  $('#coTitle').textContent = course.title;
  const thumb = getThumb(course) || '/assets/img/course-mostaql-start.jpg';
  const img = $('#coThumb');
  img.src = thumb;
  img.alt = course.title;
  const bits = [
    (course.lessonsCount || 0) + ' دروس',
    durationText(course),
    LEVELS[course.level]?.label || 'جميع المستويات',
    course.instructor || ''
  ].filter(Boolean);
  $('#coMeta').innerHTML = bits.map((b) => '<span>' + escapeHtml(b) + '</span>').join('');
  $('#coList').textContent = isPaid(course) ? money(priceOf(course)) : 'مجاني';
  $('#coCode').closest('.co-code').hidden = !isPaid(course);
}

function updateTotals(percent) {
  const list = priceOf(course);
  const t = totals(list, percent);
  $('#coList').textContent = isPaid(course) ? money(t.list) : 'مجاني';
  const discRow = $('#coDiscRow');
  if (t.discount > 0) {
    discRow.hidden = false;
    $('#coPct').textContent = '(' + t.percent + '%)';
    $('#coDisc').textContent = '-' + money(t.discount);
  } else {
    discRow.hidden = true;
  }
  $('#coTotal').textContent = isPaid(course) ? money(t.total) : 'مجاني';
  return t;
}

function msg(text, kind) {
  const el = $('#coMsg');
  if (!text) { el.hidden = true; return; }
  el.hidden = false;
  el.className = 'co-msg co-msg--' + (kind || 'err');
  el.textContent = text;
}

async function applyCode(raw, silent) {
  if (!isPaid(course)) return;
  const btn = $('#coApply');
  btn.disabled = true;
  try {
    const res = await validateCode(raw, course);
    if (!res.ok) {
      applied = { percent: 0, code: '' };
      updateTotals(0);
      renderPay();
      msg(CODE_MESSAGES[res.reason] || 'الكود غير صحيح.', 'err');
      return;
    }
    applied = { percent: res.percent, code: res.code };
    const t = updateTotals(res.percent);
    renderPay(t);
    msg(res.percent >= 100
      ? 'الكود اتطبق: الكورس بقى مجاني بالكامل.'
      : 'الكود اتطبق: خصم ' + res.percent + '%.', 'ok');
    if (!silent) toast('تم تطبيق الكود.', 'success');
  } catch (err) {
    console.error(err);
    msg('تعذر التحقق من الكود دلوقتي. جرّب تاني.', 'err');
  } finally {
    btn.disabled = false;
  }
}

function renderPay(t) {
  const total = (t || totals(priceOf(course), applied.percent)).total;
  const cta = $('#coCta');
  const note = $('#coPayNote');
  cta.classList.remove('co-btn-disabled');

  if (!isPaid(course) || total === 0) {
    note.textContent = isPaid(course)
      ? 'الكود بيغطي الكورس بالكامل، مفيش دفع مطلوب.'
      : 'الكورس مجاني بالكامل في المرحلة الحالية.';
    cta.textContent = user ? 'أكمل التسجيل مجاناً' : 'سجّل الدخول لإكمال التسجيل';
    cta.href = '#';
    cta.onclick = (e) => { e.preventDefault(); complete(); };
    return;
  }

  note.textContent = 'الدفع الإلكتروني قيد التفعيل. الكورس مدفوع وإتمام الشراء هيتاح أول ما نفعّل بوابة الدفع.';
  cta.textContent = 'الدفع قيد التفعيل';
  cta.href = '#';
  cta.classList.add('co-btn-disabled');
  cta.onclick = (e) => { e.preventDefault(); toast('الدفع هيتفعّل قريباً.', 'warning'); };
}

async function complete() {
  if (!user) {
    location.href = '/login.html?next=' + encodeURIComponent(location.pathname + location.search);
    return;
  }
  const cta = $('#coCta');
  cta.classList.add('co-btn-disabled');
  cta.textContent = 'جاري التسجيل…';
  try {
    await enroll({ user, course, code: applied.code, percent: applied.percent });
    renderDone(course);
    toast('تم تسجيلك في الكورس.', 'success');
  } catch (err) {
    console.error(err);
    cta.classList.remove('co-btn-disabled');
    const map = {
      CODE_USED_UP: 'الكود خلص قبل ما تكمل. جرّب كود تاني.',
      CODE_EXPIRED: 'الكود انتهت صلاحيته.',
      CODE_INACTIVE: 'الكود اتوقف.',
      CODE_NOT_FOUND: 'الكود غير صحيح.',
      CODE_WRONG_COURSE: 'الكود ده مش شغال على الكورس ده.',
      AUTH_REQUIRED: 'سجّل الدخول الأول.'
    };
    toast(map[err.message] || 'تعذر إكمال التسجيل. جرّب تاني.', 'error');
    renderPay();
  }
}

function renderDone(c) {
  $('#coDone').hidden = false;
  $('#coTotals').hidden = true;
  $('#coCode').closest('.co-code').hidden = true;
  $('#coPayNote').textContent = 'انت مشترك في الكورس بالفعل.';
  const cta = $('#coCta');
  cta.classList.remove('co-btn-disabled');
  cta.textContent = 'ادخل الكورس';
  const first = c.outline?.[0]?.lessons?.[0]?.id;
  cta.href = '/lesson.html?course=' + encodeURIComponent(c.id) + (first ? '&lesson=' + first : '');
  cta.onclick = null;
  const start = $('#coStart');
  start.href = cta.href;
}

$('#coApply').addEventListener('click', () => applyCode($('#coCode').value));
$('#coCode').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); applyCode($('#coCode').value); }
});
