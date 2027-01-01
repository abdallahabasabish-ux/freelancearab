/* مولَّد بواسطة scripts/build.py — لا تعدّله يدوياً */
export const SLUGS = {};
export const courseHref = (id) => slugs(id);
function slugs(id) { return SLUGS[id] ? `/course/${SLUGS[id]}/` : `/course.html?id=${id}`; }
