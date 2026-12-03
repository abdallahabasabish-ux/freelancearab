/* مولَّد بواسطة scripts/build.py — لا تعدّله يدوياً */
export const SLUGS = {"5PyqpJeTRQ5JlTV7sXw1": "photoshop-2026-basics"};
export const courseHref = (id) => slugs(id);
function slugs(id) { return SLUGS[id] ? `/course/${SLUGS[id]}/` : `/course.html?id=${id}`; }
