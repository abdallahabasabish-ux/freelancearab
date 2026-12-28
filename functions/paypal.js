/**
 * PayPal (live) integration for the academy.
 * Secrets are read from Firebase params, never from the repo:
 *   PAYPAL_CLIENT_ID, PAYPAL_SECRET, PAYPAL_WEBHOOK_ID
 * Set once with: firebase functions:secrets:set PAYPAL_CLIENT_ID (etc.)
 */
const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

const PAYPAL_CLIENT_ID = defineSecret('PAYPAL_CLIENT_ID');
const PAYPAL_SECRET = defineSecret('PAYPAL_SECRET');
const PAYPAL_WEBHOOK_ID = defineSecret('PAYPAL_WEBHOOK_ID');

const API = process.env.PAYPAL_ENV === 'sandbox'
  ? 'https://api-m.sandbox.paypal.com'
  : 'https://api-m.paypal.com';

const db = getFirestore();

async function accessToken() {
  const auth = Buffer.from(`${PAYPAL_CLIENT_ID.value()}:${PAYPAL_SECRET.value()}`).toString('base64');
  const res = await fetch(`${API}/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials'
  });
  if (!res.ok) throw new HttpsError('internal', 'PAYPAL_AUTH_FAILED');
  const json = await res.json();
  return json.access_token;
}

async function paypal(path, method, body, extraHeaders) {
  const token = await accessToken();
  const res = await fetch(`${API}${path}`, {
    method: method || 'GET',
    headers: Object.assign({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'PayPal-Request-Id': body && body.__requestId ? body.__requestId : undefined
    }, extraHeaders || {}),
    body: body ? JSON.stringify(body) : undefined
  });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, json };
}

function toCents(v) { return Math.round(Number(v || 0) * 100); }
function money(cents, currency) { return { currency_code: currency, value: (cents / 100).toFixed(2) }; }

async function computeTotal(courseId, code) {
  const snap = await db.collection('courses').doc(courseId).get();
  if (!snap.exists) throw new HttpsError('not-found', 'COURSE_NOT_FOUND');
  const course = snap.data();
  const currency = course.currency || 'USD';
  const listCents = toCents(course.priceUSD != null ? course.priceUSD : course.price);
  if (!listCents) throw new HttpsError('failed-precondition', 'COURSE_IS_FREE');

  let percent = 0;
  let codeId = null;
  if (code) {
    const cSnap = await db.collection('discountCodes').doc(String(code).trim().toUpperCase()).get();
    if (!cSnap.exists) throw new HttpsError('not-found', 'CODE_NOT_FOUND');
    const c = cSnap.data();
    if (c.active === false) throw new HttpsError('failed-precondition', 'CODE_INACTIVE');
    if (c.expiresAt && c.expiresAt.toMillis && c.expiresAt.toMillis() < Date.now()) {
      throw new HttpsError('failed-precondition', 'CODE_EXPIRED');
    }
    if (c.maxUses && (c.usedCount || 0) >= c.maxUses) throw new HttpsError('failed-precondition', 'CODE_USED_UP');
    const scope = c.courseIds || c.courses;
    if (Array.isArray(scope) && scope.length && !scope.includes(courseId)) {
      throw new HttpsError('failed-precondition', 'CODE_WRONG_COURSE');
    }
    percent = Math.min(100, Math.max(0, Number(c.percent || 0)));
    codeId = cSnap.id;
  }

  const totalCents = Math.round(listCents * (100 - percent) / 100);
  return { course, currency, listCents, percent, totalCents, codeId };
}

/** ينشئ أوردر PayPal ويرجّع لينك الموافقة. */
exports.paypalCreateOrder = onCall({ secrets: [PAYPAL_CLIENT_ID, PAYPAL_SECRET] }, async (req) => {
  const uid = req.auth && req.auth.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'AUTH_REQUIRED');
  if (!req.auth.token.email_verified) throw new HttpsError('permission-denied', 'EMAIL_NOT_VERIFIED');

  const courseId = String((req.data && req.data.courseId) || '');
  const code = (req.data && req.data.code) || null;
  const t = await computeTotal(courseId, code);

  if (t.totalCents <= 0) {
    // الكود بيغطي الكورس بالكامل: تسجيل مباشر بدون دفع
    await enrollFree(uid, courseId, t.codeId);
    return { free: true, total: 0, currency: t.currency };
  }

  const order = await paypal('/v2/checkout/orders', 'POST', {
    intent: 'CAPTURE',
    purchase_units: [{
      reference_id: courseId,
      custom_id: `${uid}|${courseId}`,
      description: `Academy course ${courseId}`,
      amount: money(t.totalCents, t.currency)
    }],
    application_context: {
      brand_name: 'Arab Freelancer Academy',
      user_action: 'PAY_NOW',
      shipping_preference: 'NO_SHIPPING'
    },
    __requestId: `${uid}-${courseId}-${Date.now()}`
  });

  if (!order.ok) throw new HttpsError('internal', 'PAYPAL_ORDER_FAILED');

  await db.collection('orders').doc(order.json.id).set({
    uid, courseId, code: t.codeId, percent: t.percent,
    listCents: t.listCents, totalCents: t.totalCents, currency: t.currency,
    status: 'created', provider: 'paypal', createdAt: FieldValue.serverTimestamp()
  });

  const link = (order.json.links || []).find((l) => l.rel === 'payer-action' || l.rel === 'approve');
  return { free: false, orderId: order.json.id, approveUrl: link ? link.href : null, total: t.totalCents / 100, currency: t.currency };
});

/** يتحقق من التحصيل على السيرفر ويفتح الكورس بعد النجاح فقط. */
exports.paypalCaptureOrder = onCall({ secrets: [PAYPAL_CLIENT_ID, PAYPAL_SECRET] }, async (req) => {
  const uid = req.auth && req.auth.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'AUTH_REQUIRED');
  const orderId = String((req.data && req.data.orderId) || '');
  if (!orderId) throw new HttpsError('invalid-argument', 'ORDER_REQUIRED');

  const orderRef = db.collection('orders').doc(orderId);
  const orderSnap = await orderRef.get();
  if (!orderSnap.exists) throw new HttpsError('not-found', 'ORDER_NOT_FOUND');
  const order = orderSnap.data();
  if (order.uid !== uid) throw new HttpsError('permission-denied', 'ORDER_NOT_YOURS');

  if (order.status === 'paid') {
    await enrollPaid(uid, order.courseId, orderId);
    return { status: 'paid', courseId: order.courseId };
  }

  const cap = await paypal(`/v2/checkout/orders/${orderId}/capture`, 'POST', {}, { Prefer: 'return=representation' });
  if (!cap.ok) {
    const issue = (cap.json.details && cap.json.details[0] && cap.json.details[0].issue) || 'CAPTURE_FAILED';
    throw new HttpsError('failed-precondition', issue);
  }

  const unit = (cap.json.purchase_units || [])[0] || {};
  const capture = ((unit.payments && unit.payments.captures) || [])[0] || {};
  const okStatus = cap.json.status === 'COMPLETED' && capture.status === 'COMPLETED';
  const paidCents = toCents(capture.amount && capture.amount.value);
  const currency = (capture.amount && capture.amount.currency_code) || order.currency;

  if (!okStatus || paidCents !== order.totalCents || currency !== order.currency) {
    await orderRef.set({
      status: 'mismatch',
      capturedCents: paidCents,
      capturedCurrency: currency,
      providerStatus: cap.json.status,
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });
    throw new HttpsError('failed-precondition', 'AMOUNT_MISMATCH');
  }

  await orderRef.set({
    status: 'paid',
    captureId: capture.id || null,
    paidCents,
    paidAt: FieldValue.serverTimestamp(),
    payerEmail: (cap.json.payer && cap.json.payer.email_address) || null
  }, { merge: true });

  await enrollPaid(uid, order.courseId, orderId, {
    amount: paidCents / 100, currency, captureId: capture.id || null
  });
  if (order.code) await bumpCode(order.code);

  return { status: 'paid', courseId: order.courseId };
});

async function enrollPaid(uid, courseId, orderId, extra) {
  const ref = db.collection('users').doc(uid).collection('enrollments').doc(courseId);
  await ref.set(Object.assign({
    courseId,
    status: 'active',
    source: 'paypal',
    orderId,
    enrolledAt: FieldValue.serverTimestamp()
  }, extra || {}), { merge: true });
}

async function enrollFree(uid, courseId, codeId) {
  const ref = db.collection('users').doc(uid).collection('enrollments').doc(courseId);
  await ref.set({
    courseId, status: 'active', source: codeId ? 'code' : 'free',
    code: codeId || null, enrolledAt: FieldValue.serverTimestamp()
  }, { merge: true });
  if (codeId) await bumpCode(codeId);
}

async function bumpCode(codeId) {
  try {
    await db.collection('discountCodes').doc(codeId).set({
      usedCount: FieldValue.increment(1)
    }, { merge: true });
  } catch (e) { console.error('bumpCode', e); }
}

/** Webhook: تحقق توقيع PayPal ثم سجل الحدث. */
exports.paypalWebhook = onRequest({ secrets: [PAYPAL_WEBHOOK_ID, PAYPAL_CLIENT_ID, PAYPAL_SECRET] }, async (req, res) => {
  const event = req.body || {};
  const verify = await paypal('/v1/notifications/verify-webhook-signature', 'POST', {
    auth_algo: req.get('paypal-auth-algo'),
    cert_url: req.get('paypal-cert-url'),
    transmission_id: req.get('paypal-transmission-id'),
    transmission_sig: req.get('paypal-transmission-sig'),
    transmission_time: req.get('paypal-transmission-time'),
    webhook_id: PAYPAL_WEBHOOK_ID.value(),
    webhook_event: event
  });

  if (!verify.ok || !verify.json || verify.json.verification_status !== 'SUCCESS') {
    res.status(400).send('invalid signature');
    return;
  }

  await db.collection('paypalEvents').doc(String(event.id || Date.now())).set({
    type: event.event_type || null,
    resourceId: (event.resource && event.resource.id) || null,
    receivedAt: FieldValue.serverTimestamp()
  }, { merge: true });

  const captureId = event.resource && event.resource.id;
  if (event.event_type === 'PAYMENT.CAPTURE.COMPLETED' && captureId) {
    const q = await db.collection('orders').where('captureId', '==', captureId).limit(1).get();
    if (!q.empty) {
      await q.docs[0].ref.set({ status: 'paid', webhookConfirmed: true }, { merge: true });
    }
  }
  res.status(200).send('ok');
});
