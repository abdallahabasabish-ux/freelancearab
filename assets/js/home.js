/* ============================================================
   home.js — يعبّئ شبكة الكورسات في index.html
   يعرض أحدث 6 كورسات منشورة (استعلام واحد من Firestore)
   ============================================================ */

import { fetchPublishedCourses, renderCourseCard } from './courses-data.js';

const grid = document.getElementById('coursesGrid');

/* بطاقة "كورسات جديدة قريباً" — تُستخدم كبديل مؤقت أثناء التحميل البطيء */
function soonCard() {
  const soon = document.createElement('div');
  soon.className = 'course-card card course-soon';
  soon.innerHTML = `
    <div class="soon-inner">
      <svg class="icon icon-xl" aria-hidden="true"><use href="/assets/icons/sprite.svg#i-graduation-cap"></use></svg>
      <h3>كورسات جديدة قريباً</h3>
      <p>بنضيف كورسات جديدة باستمرار. سجّل حسابك المجاني ليصلك إشعار عند نزول كل كورس.</p>
      <a href="/register.html" class="btn btn-outline btn-sm">أنشئ حسابك المجاني</a>
    </div>`;
  return soon;
}

if (grid) {
  let settled = false;
  /* لو التحميل اتأخر أكتر من 7 ثواني، اعرض بطاقة الكورسات القادمة بدل الهياكل الفارغة */
  const slowTimer = setTimeout(() => {
    if (settled) return;
    grid.innerHTML = '';
    grid.appendChild(soonCard());
  }, 7000);

  try {
    const courses = await fetchPublishedCourses();
    settled = true;
    clearTimeout(slowTimer);
    grid.innerHTML = '';

    if (!courses.length) {
      grid.innerHTML = `
        <div class="empty-state" style="padding: 2.5rem 1rem;">
          <svg class="icon icon-xl" aria-hidden="true"><use href="/assets/icons/sprite.svg#i-graduation-cap"></use></svg>
          <h3>الكورسات قادمة قريباً!</h3>
          <p>فريقنا يحضّر لك محتوى مميزاً — سجّل الآن ليصلك كل جديد.</p>
          <a href="/register.html" class="btn btn-accent">أنشئ حسابك المجاني</a>
        </div>`;
    } else {
      courses.slice(0, 6).forEach((c) => grid.appendChild(renderCourseCard(c)));
      if (courses.length < 3) grid.appendChild(soonCard());

      if (courses.length > 6) {
        const more = document.createElement('div');
        more.className = 'home-more';
        more.innerHTML = `
          <a href="/courses.html" class="btn btn-outline">
            استعرض جميع الكورسات
            <svg class="icon" aria-hidden="true"><use href="/assets/icons/sprite.svg#i-arrow-left"></use></svg>
          </a>`;
        grid.after(more);
      }
    }
  } catch (err) {
    settled = true;
    clearTimeout(slowTimer);
    console.error(err);
    grid.innerHTML = `
      <div class="error-state" style="padding: 2.5rem 1rem;">
        <svg class="icon icon-xl" aria-hidden="true"><use href="/assets/icons/sprite.svg#i-wifi-off"></use></svg>
        <h3>تعذر تحميل الكورسات</h3>
        <a href="/courses.html" class="btn btn-primary">الانتقال لصفحة الكورسات</a>
      </div>`;
  }
}
