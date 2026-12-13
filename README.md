<div align="center">

<img src="docs/icon.png" width="96" alt="سعراتي" />

# سعراتي · Sa3rati

**متعقّب سعرات وبروتين عربي، بيشتغل أوفلاين بالكامل — اكتب أكلك بالعامية المصرية وهو يحسبه.**

A personal, offline-first Arabic calorie & protein tracker for Android.
Type what you ate in Egyptian Arabic — it parses, matches, and logs it. No account, no cloud, no ads.

![version](https://img.shields.io/badge/version-1.1.0-0b5e47)
![platform](https://img.shields.io/badge/platform-Android-3ddc84?logo=android&logoColor=white)
![offline](https://img.shields.io/badge/offline-100%25-0b5e47)
![foods](https://img.shields.io/badge/foods-17%2C100-f59e0b)
![tests](https://img.shields.io/badge/tests-120%20passing-6d5df6)

</div>

## 📸 صور من التطبيق

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/today-light.png" width="220" alt="شاشة اليوم — فاتح" /><br /><b>اليوم (فاتح)</b></td>
    <td align="center"><img src="docs/screenshots/today-dark.png" width="220" alt="شاشة اليوم — داكن" /><br /><b>اليوم (داكن)</b></td>
    <td align="center"><img src="docs/screenshots/add-entry-preview.png" width="220" alt="معاينة فورية أثناء الكتابة" /><br /><b>معاينة فورية</b></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/weekly-report.png" width="220" alt="التقرير الأسبوعي" /><br /><b>التقرير الأسبوعي</b></td>
    <td align="center"><img src="docs/screenshots/settings.png" width="220" alt="الإعدادات" /><br /><b>الإعدادات</b></td>
    <td align="center" valign="middle">اكتب زي ما بتتكلم:<br /><br /><code>٣ اوراك فراخ مشوية فحم<br />و ٥ قطع شيش طاووق صغيره<br />و رز ٣٠٠جم</code><br /><br />⬅️ 1703 سعرة · 165.6 جم بروتين</td>
  </tr>
</table>

## ✨ المميزات

- **إدخال بالعامية المصرية** — بارسر نصي حر يفهم كل صيغ الجرامات (`230جم`، `٢٣٠ جرام`، `100 g`، `نص كيلو`)، الأرقام العربية، الكسور (`نص`، `ربع`، `تلت`)، المثنى (`بيضتين`، `وركين`، `رغيفين`)، والوحدات المصرية (`رغيف`، `طبق صغير/وسط/كبير`، `معلقة`، `علبة`، `سكوب`، `كوباية`). لو مكتبتش وزن، بيقدّره ويقولك افترض ايه — وتقدر تعدّله قبل الحفظ.
- **قاعدة بيانات ضخمة أوفلاين** — **17,100 صنف** بأسماء عربي و**72,372 اسم بديل** بالعامية (تومية/ثومية، بلوبيف، عيش بلدي/فلاحي…). بحث فوري (~1ms) مع تطبيع عربي كامل (ة/ه، ى/ي، أ/ا، التشكيل، الـ التعريف).
- **سجل يوم واحد متواصل** — من غير تقسيم وجبات. تعديل الجرامات يعيد حساب السعرات والبروتين فوراً، حذف مع تراجع، وتعديل أيام فاتت.
- **أهداف قابلة للتعديل** — الافتراضي 2000 سعرة / 160 جم بروتين، حلقتين تقدّم و«باقي لك كام».
- **تقرير أسبوعي (السبت ← الجمعة)** — متوسط سعرات وبروتين، أيام متسجلة، أيام جوه الهدف، رسم بياني وجدول يوم بيوم.
- **تذكير آخر اليوم** — إشعار محلي (الافتراضي 21:30) لو مسجلتش أكل، بيتلغي أول ما تسجل وبيعيش بعد إعادة التشغيل.
- **نسخ احتياطي** — تصدير/استيراد JSON (دمج أو استبدال) مع تحقق ونسخة أمان قبل الاستبدال.
- **أصناف مخصصة** — ضيف أي أكلة ناقصة بقيمها، وبتتقدم في البحث وبتعيش مع التحديثات.
- **واجهة عربي RTL** — خط Cairo مدمج، وضع فاتح/داكن/تلقائي، أرقام عربية أو غربية.

## 🔒 الخصوصية

التطبيق **أوفلاين 100%**: مفيهوش صلاحية إنترنت أصلاً (`INTERNET` permission مش موجودة في الـ APK)، مفيش حسابات ولا تحليلات ولا تتبع. بياناتك (السجل، الإعدادات، الأصناف المخصصة) محفوظة على موبايلك بس في SQLite، ومبتخرجش منه إلا لو صدّرت نسخة احتياطية بنفسك. جرّب وضع الطيران — كل حاجة شغالة.

## 🗄️ قاعدة البيانات — بصراحة

كل صنف شايل `source` و`confidence` (1–4)، ومفيش رقم متقدَّم على إنه مؤكد وهو تقدير:

| المصدر | الأصناف | المعنى |
|---|---:|---|
| USDA | 6,109 | قيم مرجعية من USDA FoodData Central (SR Legacy) مترجمة للعربي |
| تقدير `estimate` | 4,449 | تقدير مدروس — منتجات معبأة/فاست فود/أكل شارع من غير ملصق موثّق |
| وصفة `recipe` | 3,917 | محسوبة من مكوّنات وصفات مصرية/عربية نموذجية |
| Open Food Facts | 1,452 | منتجات معبأة بتتباع في مصر (بيانات ملصقات، متفلترة) |
| مرجع `reference` | 1,165 | جداول تغذية قياسية |
| ملصق `label` | 8 | قيم ملصق موثّقة |

الأطباق المصرية بتنويعاتها (بالسمنة/بالزيت، بيتي/خفيفة) تقديرات وصفات في حدود ±10–15%، والمنتجات ذات البراندات أغلبها تقديرات عامة مقربة إلا لو مكتوب `OFF`/`label`. التفاصيل الكاملة وسقف البيانات الحقيقي في [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md)، والأصناف قليلة الثقة متسجلة في `data/low_confidence_review.csv` للمراجعة والتصحيح.

## 🛠️ التقنية

| الطبقة | الاختيار |
|---|---|
| التطبيق | [Capacitor 8](https://capacitorjs.com) + TypeScript + Vite (من غير فريم وورك UI) |
| التخزين | SQLite على الجهاز (سجل/إعدادات/أصناف مخصصة) + fallback لـ localStorage |
| قاعدة الأكل | SQLite + JSON seed مدمجين في الـ APK، بحث بفهرس مقلوب (inverted index) في الذاكرة |
| الإشعارات | `@capacitor/local-notifications` (تذكير محلي، من غير سيرفر) |
| الاختبارات | Vitest — **120 اختبار** (بارسر، أسبوعي، نسخ احتياطي، تذكير، قاعدة بيانات، fuzz 10k نص) |

## 🚀 البناء من السورس

المتطلبات: Node 20+، Python 3، ولبناء الـ APK: JDK 17/21 + Android SDK.

```bash
# 1) قاعدة البيانات (دمج + تحقق)
python3 tools/build_db.py
python3 tools/validate_db.py

# 2) الاختبارات
cd app && npm install
npx vitest run ../tests --root ..

# 3) واجهة الويب (للتطوير/المعاينة)
npm run dev

# 4) APK موقّع (محتاج keystore خاص بيك — شوف تحت)
bash build_apk.sh
```

**التوقيع:** اعمل keystore خاص بيك وحط `app/android/keystore.properties` فيه `storeFile` و`storePassword` و`keyAlias` و`keyPassword`. الملف ده والـ keystore **مش بيترفعوا على git أبداً** (موجودين في `.gitignore`) — احفظ نسخة منهم في مكان آمن، لأن من غيرهم مش هتقدر تحدّث التطبيق فوق نفسه.

## 📱 التثبيت على الموبايل

التطبيق شخصي ومش منشور على Play Store، فبيتثبت من ملف APK مباشرة. الشرح خطوة بخطوة:
[بالعربي](docs/INSTALL_AR.md) · [English](docs/INSTALL_EN.md)

> ملحوظة: حذف التطبيق بيمسح بياناته — صدّر نسخة احتياطية من الإعدادات الأول.

## 📁 بنية المشروع

```
app/            تطبيق Capacitor (src/ TypeScript، android/ المشروع الأصلي)
data/chunks/    أجزاء قاعدة بيانات الأكل (JSON) — مصدر الحقيقة
tools/          build_db.py · validate_db.py · أدوات بناء
tests/          اختبارات البارسر/الأسبوعي/النسخ الاحتياطي/قاعدة البيانات
docs/           شرح التثبيت، مصادر البيانات، صور الشاشات
DECISIONS.md    سجل القرارات التقنية
build_apk.sh    بناء APK الإصدار بأمر واحد
```

## 📚 مصادر البيانات والتراخيص

- **USDA FoodData Central** — نطاق عام (public domain).
- **Open Food Facts** — بيانات منتجات © مساهمي Open Food Facts، مرخصة [ODbL](https://opendatacommons.org/licenses/odbl/) — [openfoodfacts.org](https://openfoodfacts.org). صفوف `OFF` في القاعدة مشتقة من البيانات دي.
- خط **Cairo** — [SIL Open Font License](https://openfontlicense.org).

## الحالة

**v1.1.0** — تطبيق شخصي شغال على موبايل صاحبه يومياً. مش منتج تجاري ومش منشور على أي متجر.

---

<div dir="ltr">

## English summary

**Sa3rati (سعراتي)** is a personal, offline-first Android calorie & protein tracker built around one idea: log food the way you actually talk. Type a meal in Egyptian Arabic free text — `٣ اوراك فراخ مشوية فحم و ٥ قطع شيش طاووق صغيره و رز ٣٠٠جم` — and the parser resolves quantities, units, duals and fractions against a bundled database of **17,100 Arabic-named foods / 72,372 colloquial aliases**, shows a live editable preview with stated assumptions, and logs it to a single continuous daily list.

Features: editable kcal/protein goals (default 2000 / 160 g), Saturday→Friday weekly report with averages, chart and table, end-of-day local reminder, JSON backup export/import, custom foods, Arabic RTL UI with light/dark themes. **100% offline** — the APK has no `INTERNET` permission, no accounts, no analytics; all data stays in on-device SQLite.

Every food row carries a `source` and `confidence` level; estimates are labelled as estimates (see [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md)). Stack: Capacitor 8 + vanilla TypeScript + Vite, SQLite, Vitest (120 tests). Build with `bash build_apk.sh` (JDK 17/21 + Android SDK + your own keystore — never committed).

</div>
