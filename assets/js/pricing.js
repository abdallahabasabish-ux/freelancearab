/* ============================================================
   pricing.js — الأسعار وأكواد الخصم والاشتراك (طبقة واحدة)
   البيانات الحقيقية في Firestore: courses/{id}.price، discountCodes/{CODE}
   والاشتراك في users/{uid}/enrollments/{courseId}
   وضع المعاينة: ?demo=1 على نطاق المعاينة يستخدم بيانات تجريبية
   ============================================================ */
import { db } from './firebase-config.js';
import {
  doc, getDoc, setDoc, runTransaction, serverTimestamp, increment
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export const CURRENCY = 'ج.م';

export function isDemo() {
  try {
    return /(^|\.)vercel\.app$/.test(location.hostname) &&
      new URLSearchParams(location.search).get('demo') === '1';
  } catch { return false; }
}

/* ---------- الأسعار ---------- */
export function priceOf(course) {
  const n = Number(course?.price ?? 0);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}
export function isPaid(course) { return priceOf(course) > 0; }
export function money(n) {
  const v = Math.max(0, Math.round(Number(n) || 0));
  return new Intl.NumberFormat('en-US').format(v) + ' ' + CURRENCY;
}
export function priceLabel(course) { return isPaid(course) ? money(priceOf(course)) : 'مجاني'; }

export function totals(price, percent) {
  const list = Math.max(0, Math.round(Number(price) || 0));
  const p = Math.max(0, Math.min(100, Number(percent) || 0));
  const discount = Math.round((list * p) / 100);
  return { list, percent: p, discount, total: Math.max(0, list - discount) };
}

/* ---------- الأكواد ---------- */
export function normCode(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 32);
}

const DEMO_CODES = {
  FREE100:   { percent: 100, maxUses: 50, usedCount: 12, active: true,  scope: 'all' },
  SAVE50:    { percent: 50,  maxUses: 0,  usedCount: 3,  active: true,  scope: 'all' },
  USEDUP:    { percent: 100, maxUses: 2,  usedCount: 2,  active: true,  scope: 'all' },
  EXPIRED:   { percent: 30,  maxUses: 0,  usedCount: 0,  active: true,  scope: 'all', expiresAt: { seconds: 1767225600 } },
  PAUSED:    { percent: 40,  maxUses: 0,  usedCount: 0,  active: false, scope: 'all' },
  DESIGN100: { percent: 100, maxUses: 20, usedCount: 0,  active: true,  scope: ['demo-design'] }
};

function tsDate(v) {
  if (!v) return null;
  if (typeof v.toDate === 'function') return v.toDate();
  if (typeof v.seconds === 'number') return new Date(v.seconds * 1000);
  const d = new Date(v);
  return isNaN(d) ? null : d;
}

function scopeOk(scope, courseId) {
  if (!scope || scope === 'all') return true;
  if (Array.isArray(scope)) return scope.indexOf(courseId) > -1;
  return scope === courseId;
}

/** يتحقق من كود ويعيد {ok, reason, percent, code} */
export async function validateCode(raw, course) {
  const code = normCode(raw);
  if (!code) return { ok: false, reason: 'empty', code: '' };

  let data = null, denied = false;
  if (isDemo()) {
    data = DEMO_CODES[code] ? { ...DEMO_CODES[code] } : null;
  } else {
    try {
      const snap = await getDoc(doc(db, 'discountCodes', code));
      data = snap.exists() ? snap.data() : null;
    } catch (err) {
      if (err?.code === 'permission-denied') denied = true;
      else throw err;
    }
  }
  if (denied) return { ok: false, reason: 'unavailable', code };
  if (!data) return { ok: false, reason: 'not_found', code };
  if (data.active === false) return { ok: false, reason: 'inactive', code };
  const exp = tsDate(data.expiresAt);
  if (exp && exp.getTime() < Date.now()) return { ok: false, reason: 'expired', code };
  const max = Number(data.maxUses || 0);
  if (max > 0 && Number(data.usedCount || 0) >= max) return { ok: false, reason: 'used_up', code };
  if (!scopeOk(data.scope, course?.id)) return { ok: false, reason: 'wrong_course', code };
  return { ok: true, code, percent: Math.max(0, Math.min(100, Number(data.percent) || 0)), data };
}

export const CODE_MESSAGES = {
  empty: 'اكتب الكود الأول.',
  not_found: 'الكود غير صحيح. راجع الحروف وحاول تاني.',
  inactive: 'الكود متوقف دلوقتي.',
  expired: 'الكود منتهي.',
  used_up: 'الكود وصل للحد الأقصى من الاستخدام.',
  wrong_course: 'الكود ده مش شغال على الكورس ده.',
  unavailable: 'التحقق من الأكواد هيتفعّل مع نشر الموقع. جرّب تاني بعد كده.'
};

/* ---------- الاشتراك ---------- */
export function enrollmentId(uid, courseId) { return courseId; }

export async function getEnrollment(uid, courseId) {
  if (!uid || !courseId) return null;
  if (isDemo()) {
    try {
      const all = JSON.parse(localStorage.getItem('afa-demo-enroll') || '{}');
      return all[uid + '__' + courseId] || null;
    } catch { return null; }
  }
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'enrollments', courseId));
    return snap.exists() ? snap.data() : null;
  } catch { return null; }
}

export function hasAccess(course, enrollment) {
  if (!isPaid(course)) return true;
  return !!enrollment && enrollment.status === 'active';
}

function demoEnroll(uid, course, payload) {
  const all = JSON.parse(localStorage.getItem('afa-demo-enroll') || '{}');
  all[uid + '__' + course.id] = payload;
  localStorage.setItem('afa-demo-enroll', JSON.stringify(all));
  return payload;
}

/** اشتراك مجاني أو بكود 100% */
export async function enroll({ user, course, code = '', percent = 0 }) {
  if (!user?.uid) throw new Error('AUTH_REQUIRED');
  const list = priceOf(course);
  const t = totals(list, percent);
  const payload = {
    courseId: course.id, uid: user.uid,
    status: t.total === 0 ? 'active' : 'pending_payment',
    source: percent > 0 ? 'code' : (list === 0 ? 'free' : 'payment'),
    code: code || null, percent: t.percent,
    listPrice: list, total: t.total, currency: CURRENCY
  };

  if (isDemo()) {
    return demoEnroll(user.uid, course, { ...payload, createdAt: { seconds: Math.floor(Date.now() / 1000) } });
  }

  if (t.total !== 0) {
    /* مسار الدفع لسه قيد التفعيل: نسجل طلب معلّق فقط */
    await setDoc(doc(db, 'users', user.uid, 'enrollments', course.id), {
      ...payload, createdAt: serverTimestamp()
    }, { merge: true });
    return { ...payload, createdAt: new Date() };
  }

  const enrollRef = doc(db, 'users', user.uid, 'enrollments', course.id);
  if (code) {
    const codeRef = doc(db, 'discountCodes', code);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(codeRef);
      if (!snap.exists()) throw new Error('CODE_NOT_FOUND');
      const c = snap.data();
      if (c.active === false) throw new Error('CODE_INACTIVE');
      const exp = tsDate(c.expiresAt);
      if (exp && exp.getTime() < Date.now()) throw new Error('CODE_EXPIRED');
      const max = Number(c.maxUses || 0);
      if (max > 0 && Number(c.usedCount || 0) >= max) throw new Error('CODE_USED_UP');
      if (!scopeOk(c.scope, course.id)) throw new Error('CODE_WRONG_COURSE');
      tx.set(enrollRef, { ...payload, createdAt: serverTimestamp() });
      tx.update(codeRef, { usedCount: increment(1) });
    });
  } else {
    await setDoc(enrollRef, { ...payload, createdAt: serverTimestamp() }, { merge: true });
  }
  return { ...payload, createdAt: new Date() };
}
