#!/usr/bin/env python3
"""Static build: legal pages, per-course pages, sitemap, robots, slugs.
Run from repo root: python3 scripts/build.py  (needs internet for Firestore REST read of published courses)."""
import json, re, html, urllib.request, datetime, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = 'https://courses.freelancearab.com'
NAME = 'أكاديمية عرب فريلانسر'
EMAIL = 'freelancearab@hotmail.com'
SLUG_OVERRIDE = {}

# استبعاد دائم: كورس «أساسيات أدوبي فوتوشوب 2026» (المدرّب مصطفى مكرم) اتشال من الموقع
# بطلب صاحب الموقع (عبدالله، 1 يناير 2027). الاستبعاد هنا بيمنع رجوعه في أي build جاي
# حتى لو لسه status=published في Firestore. للرجوع: شيل الـdoc id من المجموعة دي.
EXCLUDE_COURSE_IDS = {'5PyqpJeTRQ5JlTV7sXw1'}
EXCLUDE_SLUGS = {'photoshop-2026-basics'}

# صفحات كورسات مكتوبة يدويًا (مش من القالب) — الـbuild ميعيدش توليدها عشان ميمسحش شغل مخصص.
# كورس «ابدأ على مستقل» عنده مشغّل دروس واختبارات مبنية يدويًا في course/mostaql-start/.
HANDMADE_SLUGS = {'mostaql-start'}
# علامة الصفحة المكتوبة يدويًا: لو الصفحة الموجودة فيها العلامة دي، الـbuild ميكتبش عليها.
HANDMADE_MARK = 'data-v4-course'
TODAY = datetime.date.today().isoformat()
esc = html.escape

idx = (ROOT / 'index.html').read_text(encoding='utf-8')
_TOPBAR = re.search(r'<div class="v?-?topbar">.*?</div></div>', idx, re.S)
_HEADER = re.search(r'<header class="(?:v-header|site-header)[^"]*">.*?</header>', idx, re.S)
HEADER = (_TOPBAR.group(0) if _TOPBAR else '') + (_HEADER.group(0) if _HEADER else '')
FOOTER = re.search(r'<footer class="(?:v-footer|site-footer)[^"]*">.*?</footer>', idx, re.S).group(0)
HEADER = HEADER.replace('nav-link active', 'nav-link')
HEAD_THEME = re.search(r'<script>\s*\(function \(\) \{.*?</script>', idx, re.S).group(0)

def head(title, desc, canon, extra='', robots=''):
    return f'''<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{esc(title)}</title>
  <meta name="description" content="{esc(desc)}">
  <link rel="canonical" href="{canon}">
  {robots}
  <meta property="og:title" content="{esc(title)}">
  <meta property="og:description" content="{esc(desc)}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="{canon}">
  <meta property="og:site_name" content="{NAME}">
  <meta property="og:locale" content="ar_AR">
  <meta property="og:image" content="{SITE}/assets/icons/og-image.png">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="manifest" href="/manifest.json">
  <meta name="theme-color" content="#ffffff">
  <link rel="icon" type="image/svg+xml" href="/assets/icons/icon.svg">
  <link rel="apple-touch-icon" href="/assets/icons/icon-192.png">
  {HEAD_THEME}
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/assets/css/style.css">
  <link rel="stylesheet" href="/assets/css/pages.css">
  <link rel="stylesheet" href="/assets/css/courses.css">
{extra}  <link rel="stylesheet" href="/assets/css/pro.css">
</head>
<body>
'''

TAIL = '''
  <script src="/assets/js/theme.js" defer></script>
  <script src="/assets/js/main.js" defer></script>
  <script type="module" src="/assets/js/auth-ui.js"></script>
</body>
</html>
'''

def page(title, desc, path, body, ld=''):
    canon = f'{SITE}/{path}'
    h = head(title, desc, canon, ld)
    return h + HEADER + f'\n\n  <main>\n{body}\n  </main>\n\n' + FOOTER + TAIL

def doc(h1, lead, sections):
    s = ''.join(f'<section><h2>{esc(t)}</h2>{b}</section>' for t, b in sections)
    return f'''    <div class="container doc-page">
      <nav class="breadcrumb" aria-label="مسار التصفح"><a href="/">الرئيسية</a> <span>›</span> <span class="current">{esc(h1)}</span></nav>
      <article class="doc">
        <h1>{esc(h1)}</h1>
        <p class="doc-lead">{lead}</p>
        {s}
        <p class="doc-updated">آخر تحديث: {TODAY}</p>
      </article>
    </div>'''

mail = f'<a href="mailto:{EMAIL}" dir="ltr">{EMAIL}</a>'

PRIVACY = doc('سياسة الخصوصية',
  f'نحترم خصوصيتك. توضح هذه الصفحة ما الذي تجمعه {NAME} من بيانات، ولماذا، وكيف تتحكم فيه.', [
 ('البيانات التي نجمعها', '''<p>عند إنشاء حساب أو تسجيل الدخول نحفظ: الاسم، والبريد الإلكتروني، والصورة الشخصية إن سجلت بحساب Google، وبيانات الملف الشخصي التي تكتبها بنفسك مثل الدولة.</p>
<p>أثناء التعلم نحفظ تقدمك في الدروس، ونتائج الاختبارات، والملاحظات التي تكتبها، والشهادات التي حصلت عليها، والإشعارات الخاصة بحسابك.</p>
<p>إذا وافقت على مشاركة موقعك عند التسجيل، نأخذ اسم الدولة فقط لأغراض الإحصاء، ولا نحتفظ بإحداثيات موقعك الدقيقة. الموافقة اختيارية، ويمكنك رفضها دون أي تأثير على استخدام الأكاديمية.</p>'''),
 ('كيف نستخدم بياناتك', '''<ul><li>تشغيل حسابك وحفظ تقدمك ومتابعة رحلتك التعليمية.</li><li>إصدار الشهادات والتحقق منها.</li><li>إرسال رسائل البريد المتعلقة بالحساب والشهادات.</li><li>تحسين الأكاديمية من خلال إحصاءات عامة غير تعريفية.</li></ul>
<p>لا نبيع بياناتك الشخصية ولا نؤجرها لأي جهة.</p>'''),
 ('الخدمات التي نعتمد عليها', '''<p>نستخدم خدمات طرف ثالث لتشغيل الموقع، ولكل منها سياسة خصوصية خاصة بها: Firebase من Google (تسجيل الدخول وقاعدة البيانات)، وGitHub Pages (استضافة صفحات الموقع)، وCloudflare (معالجة تسليم الاختبارات)، وEmailJS (إرسال رسائل البريد)، وخدمة OpenStreetMap Nominatim (تحويل موقعك إلى اسم دولة عند موافقتك)، وخطوط Google Fonts، ومشغّل YouTube لعرض الفيديوهات.</p>'''),
 ('ملفات تعريف الارتباط والتخزين المحلي', '''<p>نخزّن في متصفحك إعداد الوضع الليلي أو النهاري، وبيانات جلسة تسجيل الدخول، وذاكرة مؤقتة تسمح للموقع بالعمل بسرعة وبدون اتصال.</p>
<p>عند تفعيل الإعلانات مستقبلاً عبر Google AdSense، قد تستخدم Google وشركاؤها ملفات تعريف الارتباط لعرض إعلانات مناسبة بناءً على زياراتك لهذا الموقع ومواقع أخرى. يمكنك إدارة هذا الخيار من <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">إعدادات إعلانات Google</a>، أو الاطلاع على <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer">كيف تستخدم Google البيانات</a>.</p>'''),
 ('حقوقك', f'''<p>يمكنك في أي وقت تعديل بيانات ملفك من صفحة الملف الشخصي، أو طلب حذف حسابك وبياناتك بالكامل بمراسلتنا على {mail}. سنرد خلال مدة معقولة.</p>'''),
 ('الأطفال', '<p>الأكاديمية موجهة للشباب والبالغين. لا نجمع عمداً بيانات من أطفال دون الثالثة عشرة. إذا اعتقدت أن طفلاً سجّل لدينا، راسلنا وسنحذف الحساب.</p>'),
 ('التواصل بخصوص الخصوصية', f'<p>لأي سؤال عن هذه السياسة راسلنا على {mail}. قد نحدّث السياسة من وقت لآخر، وسيظهر تاريخ آخر تحديث أسفل الصفحة.</p>'),
])

TERMS = doc('شروط الاستخدام',
  f'باستخدامك {NAME} فأنت توافق على الشروط التالية. اقرأها بهدوء.', [
 ('طبيعة الخدمة', '<p>الأكاديمية منصة تعليمية عربية مجانية تقدّم كورسات في مهارات العمل الحر مع شهادات إتمام. المحتوى للتعلم والتثقيف، ولا يمثل نصيحة مهنية أو قانونية أو مالية، ولا نضمن حصولك على عمل أو دخل معيّن.</p>'),
 ('حسابك', '<p>أنت مسؤول عن صحة بيانات حسابك وسرية طريقة دخولك. يجب ألا تشارك حسابك مع غيرك، وألا تستخدم الأكاديمية بشكل ينتهك القانون أو حقوق الآخرين.</p>'),
 ('الاستخدام المقبول', '<ul><li>لا تحاول اختراق الموقع أو الوصول لبيانات غيرك أو تعطيل الخدمة.</li><li>لا تغش في الاختبارات أو تزوّر الشهادات.</li><li>لا تنسخ المحتوى أو تعيد نشره تجارياً دون إذن مكتوب.</li></ul>'),
 ('الملكية الفكرية', '<p>الفيديوهات والنصوص والتصميمات داخل الأكاديمية محمية بحقوق أصحابها. يُسمح لك بالمشاهدة والتعلم الشخصي، ويمكنك مشاركة روابط الكورسات بحرية.</p>'),
 ('الشهادات', '<p>شهادة الإتمام تثبت إكمالك لمتطلبات الكورس داخل الأكاديمية، ويمكن لأي شخص التحقق منها من صفحة <a href="/verify.html">التحقق من شهادة</a>. نحتفظ بحق إلغاء أي شهادة ثبت أنها حُصل عليها بالغش.</p>'),
 ('إخلاء المسؤولية', '<p>نقدّم الخدمة كما هي، وقد تتوقف أو تتغير أو تحتوي أخطاء. لا نتحمل مسؤولية أي خسارة ناتجة عن استخدامك للمحتوى أو انقطاع الخدمة، في حدود ما يسمح به القانون.</p>'),
 ('التعديل والتواصل', f'<p>قد نعدّل هذه الشروط، واستمرارك في الاستخدام يعني قبولك للنسخة المحدثة. للاستفسار راسلنا على {mail}.</p>'),
])

ABOUT = doc('من نحن',
  f'{NAME} منصة عربية مجانية لتعليم مهارات العمل الحر، من مجتمع «عرب فريلانسر».', [
 ('قصتنا', '<p>بدأ «عرب فريلانسر» كمدونة عربية تشرح العمل الحر خطوة بخطوة: كيف تبدأ على منصات مثل مستقل وخمسات وفايفر، وكيف تستلم أرباحك، وكيف تبني ملفك. وبعد مئات الأسئلة من متابعينا، أنشأنا هذه الأكاديمية لتجمع التعلم المنظم في مكان واحد.</p>'),
 ('ماذا نقدّم', '<ul><li>كورسات عربية مجانية يقدمها مدربون متخصصون.</li><li>تتبع لتقدمك في كل درس واختبارات قصيرة.</li><li>شهادة إتمام يمكن التحقق منها بأي وقت.</li><li>مقالات وأدلة مجانية على <a href="https://www.freelancearab.com/" target="_blank" rel="noopener noreferrer">مدونة عرب فريلانسر</a>.</li></ul>'),
 ('رسالتنا', '<p>أن يجد أي شاب عربي طريقاً واضحاً ومجانياً لاكتساب مهارة حقيقية تفتح له باب العمل الحر، بلغته وعلى سرعته.</p>'),
 ('تواصل معنا', f'<p>نسعد بأسئلتك واقتراحاتك. تفاصيل التواصل في صفحة <a href="/contact.html">اتصل بنا</a>، أو مباشرة على {mail}.</p>'),
])

CONTACT = doc('اتصل بنا',
  'عندك سؤال أو اقتراح أو ملاحظة على كورس؟ يسعدنا نسمعك.', [
 ('البريد الإلكتروني', f'<p>الطريقة الأسرع للتواصل: {mail}. نرد عادة خلال أيام قليلة.</p>'),
 ('مشاكل الحساب والشهادات', '<p>اكتب لنا من البريد المسجل في حسابك واذكر اسم الكورس ووصفاً مختصراً للمشكلة، ويفضّل إرفاق لقطة شاشة.</p>'),
 ('على الشبكات الاجتماعية', '''<ul><li><a href="https://www.facebook.com/freelancearab" target="_blank" rel="noopener noreferrer">فيسبوك</a></li><li><a href="https://www.linkedin.com/company/freelancearab" target="_blank" rel="noopener noreferrer">لينكدإن</a></li><li><a href="https://www.youtube.com/@freelancearab" target="_blank" rel="noopener noreferrer">يوتيوب</a></li><li><a href="https://www.freelancearab.com/" target="_blank" rel="noopener noreferrer">مدونة عرب فريلانسر</a></li></ul>'''),
 ('العنوان', '<p>مصر، مرسى مطروح.</p>'),
])

PAGES = [
 ('privacy-policy.html', 'سياسة الخصوصية | ' + NAME, 'سياسة الخصوصية في أكاديمية عرب فريلانسر: ما البيانات التي نجمعها وكيف نستخدمها وكيف تتحكم فيها.', PRIVACY),
 ('terms.html', 'شروط الاستخدام | ' + NAME, 'شروط استخدام أكاديمية عرب فريلانسر: الحساب، الاستخدام المقبول، الشهادات وحقوق المحتوى.', TERMS),
 ('about.html', 'من نحن | ' + NAME, 'تعرّف على أكاديمية عرب فريلانسر، منصة عربية مجانية لتعليم مهارات العمل الحر بكورسات وشهادات إتمام.', ABOUT),
 ('contact.html', 'اتصل بنا | ' + NAME, 'تواصل مع أكاديمية عرب فريلانسر لأي سؤال أو اقتراح أو مشكلة في الحساب أو الشهادات.', CONTACT),
]
for fn, t, d, body in PAGES:
    (ROOT / fn).write_text(page(t, d, fn, body), encoding='utf-8')

# ---------- courses ----------
def fv(v):
    if 'stringValue' in v: return v['stringValue']
    if 'integerValue' in v: return int(v['integerValue'])
    if 'doubleValue' in v: return v['doubleValue']
    if 'timestampValue' in v: return v['timestampValue']
    if 'booleanValue' in v: return v['booleanValue']
    if 'arrayValue' in v: return [fv(x) for x in v['arrayValue'].get('values', [])]
    if 'mapValue' in v: return {k: fv(x) for k, x in v['mapValue'].get('fields', {}).items()}
    return None

def fetch_courses():
    body = json.dumps({"structuredQuery": {"from": [{"collectionId": "courses"}],
        "where": {"fieldFilter": {"field": {"fieldPath": "status"}, "op": "EQUAL", "value": {"stringValue": "published"}}},
        "limit": 100}}).encode()
    req = urllib.request.Request('https://firestore.googleapis.com/v1/projects/freelance-arab/databases/(default)/documents:runQuery',
                                 data=body, headers={'content-type': 'application/json'})
    out = []
    for r in json.load(urllib.request.urlopen(req, timeout=30)):
        d = r.get('document')
        if d:
            c = {k: fv(v) for k, v in d['fields'].items()}
            c['id'] = d['name'].split('/')[-1]
            out.append(c)
    return out

LEVELS = {'beginner': 'مبتدئ', 'intermediate': 'متوسط', 'advanced': 'متقدم'}
courses = fetch_courses()
courses = [c for c in courses
           if c['id'] not in EXCLUDE_COURSE_IDS
           and SLUG_OVERRIDE.get(c['id'], c['id']) not in EXCLUDE_SLUGS]
GENERATED_COURSES = [c for c in courses if SLUG_OVERRIDE.get(c['id'], c['id']) not in HANDMADE_SLUGS]
slugs = {c['id']: SLUG_OVERRIDE.get(c['id'], c['id']) for c in courses}
(ROOT / 'assets/js/course-slugs.js').write_text(
    '/* مولَّد بواسطة scripts/build.py — لا تعدّله يدوياً */\nexport const SLUGS = ' + json.dumps(slugs) + ';\n'
    'export const courseHref = (id) => slugs(id);\nfunction slugs(id) { return SLUGS[id] ? `/course/${SLUGS[id]}/` : `/course.html?id=${id}`; }\n', encoding='utf-8')

tmpl = (ROOT / 'course.html').read_text(encoding='utf-8')
for c in GENERATED_COURSES:
    slug = slugs[c['id']]
    _target = ROOT / 'course' / slug / 'index.html'
    if _target.exists() and HANDMADE_MARK in _target.read_text(encoding='utf-8'):
        print(f'skip handmade: course/{slug}/')
        continue
    url = f'{SITE}/course/{slug}/'
    title = f"{c['title']} | {NAME}"
    desc = (c.get('shortDesc') or c.get('description') or '')[:155]
    hours = c.get('durationHours') or 0
    outline = c.get('outline') or []
    lessons = [l for s in outline for l in s.get('lessons', [])]
    ld = {'@context': 'https://schema.org', '@type': 'Course', 'name': c['title'], 'description': c.get('shortDesc') or c.get('description', ''),
          'inLanguage': 'ar', 'url': url, 'image': c.get('thumbnailURL') or f'{SITE}/assets/icons/og-image.png',
          'educationalLevel': LEVELS.get(c.get('level'), ''), 'isAccessibleForFree': True,
          'provider': {'@type': 'Organization', 'name': NAME, 'sameAs': f'{SITE}/'},
          'offers': {'@type': 'Offer', 'price': 0, 'priceCurrency': 'USD', 'category': 'Free', 'url': url},
          'hasCourseInstance': {'@type': 'CourseInstance', 'courseMode': 'online',
              'courseWorkload': f'PT{int(hours)}H' if hours else None,
              'instructor': {'@type': 'Person', 'name': c.get('instructor', '')}}}
    ld['hasCourseInstance'] = {k: v for k, v in ld['hasCourseInstance'].items() if v}
    ld = {k: v for k, v in ld.items() if v not in ('', None)}
    bc = {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': 1, 'name': 'الرئيسية', 'item': f'{SITE}/'},
        {'@type': 'ListItem', 'position': 2, 'name': 'الكورسات', 'item': f'{SITE}/courses.html'},
        {'@type': 'ListItem', 'position': 3, 'name': c['title'], 'item': url}]}
    h = tmpl
    h = re.sub(r'<title>.*?</title>', f'<title>{esc(title)}</title>', h, flags=re.S)
    h = re.sub(r'<meta name="description" content=".*?">', f'<meta name="description" content="{esc(desc)}">', h)
    h = h.replace('href="https://courses.freelancearab.com/course.html"', f'href="{url}"')
    h = h.replace('<meta property="og:type" content="website">',
        f'<meta property="og:type" content="website">\n  <meta property="og:title" content="{esc(title)}">\n  <meta property="og:description" content="{esc(desc)}">\n  <meta property="og:url" content="{url}">\n  <meta property="og:image" content="{c.get("thumbnailURL") or SITE + "/assets/icons/og-image.png"}">\n  <meta property="og:locale" content="ar_AR">\n  <meta name="twitter:card" content="summary_large_image">')
    h = h.replace('</head>', f'  <script type="application/ld+json" id="jsonld-course">{json.dumps(ld, ensure_ascii=False)}</script>\n  <script type="application/ld+json">{json.dumps(bc, ensure_ascii=False)}</script>\n</head>')
    h = h.replace('<html lang="ar" dir="rtl">', f'<html lang="ar" dir="rtl" data-course-id="{c["id"]}">')
    if '<base' not in h:
        pass
    # crawlable content inside the skeleton block (JS hides it once the live view renders)
    sec = ''.join(f'<h3>{esc(s.get("title",""))}</h3><ul>' + ''.join(f'<li>{esc(l.get("title",""))}</li>' for l in s.get('lessons', [])) + '</ul>' for s in outline)
    desc_html = ''.join(f'<p>{esc(p)}</p>' for p in (c.get('description') or '').split('\n') if p.strip())
    static = f'''<div class="container static-course" id="skeletonView" style="padding-block: 2rem 3rem;">
      <nav class="breadcrumb" aria-label="مسار التصفح"><a href="/">الرئيسية</a> <span>›</span> <a href="/courses.html">الكورسات</a> <span>›</span> <span class="current">{esc(c["title"])}</span></nav>
      <h1>{esc(c["title"])}</h1>
      <p><strong>المدرّب:</strong> {esc(c.get("instructor",""))} · <strong>المستوى:</strong> {LEVELS.get(c.get("level"),"للجميع")} · <strong>المدة:</strong> نحو {hours} ساعات · <strong>الدروس:</strong> {len(lessons)} · <strong>التصنيف:</strong> {esc(c.get("category",""))}</p>
      <h2>عن الكورس</h2>
      {desc_html}
      <h2>محتوى الكورس</h2>
      {sec}
      <p><a class="btn btn-accent" href="/register.html">سجّل مجاناً وابدأ التعلم</a></p>
    </div>'''
    h = re.sub(r'<div class="container" id="skeletonView".*?</div>\s*</div>\s*</div>', static, h, count=1, flags=re.S)
    d = ROOT / 'course' / slug
    d.mkdir(parents=True, exist_ok=True)
    (d / 'index.html').write_text(h, encoding='utf-8')

# ---------- sitemap / robots ----------
urls = [('', '1.0'), ('courses.html', '0.9')] + [(f'course/{slugs[c["id"]]}/', '0.9') for c in courses] + \
       [(p[0], '0.3') for p in PAGES] + [('verify.html', '0.4')]
sm = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + ''.join(
    f'  <url><loc>{SITE}/{u}</loc><lastmod>{TODAY}</lastmod><priority>{p}</priority></url>\n' for u, p in urls) + '</urlset>\n'
(ROOT / 'sitemap.xml').write_text(sm, encoding='utf-8')
(ROOT / 'robots.txt').write_text(f'''User-agent: *
Allow: /
Disallow: /admin/
Disallow: /dashboard.html
Disallow: /profile.html
Disallow: /notifications.html
Disallow: /certificates.html
Disallow: /lesson.html
Disallow: /login.html
Disallow: /register.html
Disallow: /course.html

Sitemap: {SITE}/sitemap.xml
''', encoding='utf-8')
print('built', len(courses), 'course pages;', len(urls), 'sitemap urls')
