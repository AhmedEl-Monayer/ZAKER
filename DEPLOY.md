# دليل النشر على الإنترنت

هذا الدليل يشرح كيفية تشغيل المنصة على استضافة حقيقية بحيث يستخدمها أي شخص من أي جهاز، دون الحاجة لإبقاء جهازك مفتوحاً.

---

## قبل أن تبدأ: ما تحتاجه المنصة

| المتطلب | السبب |
|---|---|
| **تخزين دائم أو قاعدة سحابية** | إما قرص دائم (Volume) تحفظ عليه قاعدة البيانات والملفات، أو قاعدة Turso سحابية مجانية تحفظ البيانات والملفات بدلاً من القرص. |
| **عملية Node دائمة التشغيل** | المنصة تستخدم SSE للإشعارات الفورية، ولا تعمل على Serverless مثل Vercel/Netlify. |
| **HTTPS** | في وضع الإنتاج يتم ضبط الكوكي `secure`، لذا لن يعمل تسجيل الدخول بدون HTTPS. |
| **نسخة واحدة فقط (Replica = 1)** | SQLite لا يدعم تعدد النسخ المتزامنة. |

> الحد الأدنى: Node.js 24+ إن كنت ستشغّل بدون Docker، أو Docker إن كنت ستستخدم الصورة الجاهزة.

---

## الخيار المجاني تماماً — Abasthan + Turso (بدون بطاقة بنكية) ✅

هذا هو الحل المستخدم للنسخة المنشورة: <https://cook-pleasant-whale.abasthan.app>. استضافة Node مجانية بدون بطاقة، والبيانات والملفات كلها في قاعدة Turso السحابية، لذلك لا تحتاج قرصاً دائماً.

| الجزء | الدور | المجانية |
|---|---|---|
| **GitHub** | حفظ الكود وتشغيل مهمة الإيقاظ | مجاني، بدون بطاقة |
| **Abasthan** | تشغيل الموقع + HTTPS + رابط ثابت `*.abasthan.app` | أول تطبيق مجاني لكل حساب، 512MB RAM، بدون بطاقة |
| **Turso** | قاعدة البيانات والملفات المرفوعة | 5 جيجا + 500 مليون قراءة/شهر، بدون بطاقة |

> رابط Abasthan **ثابت ولا يتغير** عند إعادة النشر أو إعادة التشغيل. الخطة المجانية تُنيم التطبيق بعد **٩٠ دقيقة** خمول، لكنه يستيقظ تلقائياً عند أول زيارة.
>
> جدولة GitHub Actions قد تتأخر ساعات على المستودعات العامة، لذلك الخادم نفسه يفتح `/api/health` على رابطه العام كل ٣٠ دقيقة لمنع النوم، بغض النظر عن GitHub. اضبط `KEEP_ALIVE_URL` لتغيير الرابط، و`KEEP_ALIVE_MINUTES` لتغيير المدة (٥ دقائق كحد أدنى). ملف `keep-alive.yml` يبقى كخط دفاع إضافي. لا ترفع عدد النسخ عن 1 لأن قاعدة البيانات لا تدعم كتابات متزامنة متعددة.

### 1) أنشئ حساب GitHub
افتح <https://github.com/signup> وسجّل بالبريد الإلكتروني. مجاني تماماً وبدون بطاقة.

### 2) أنشئ قاعدة بيانات Turso مجانية
1. افتح <https://app.turso.tech/signup> وسجّل بحساب GitHub.
2. أنشئ قاعدة بيانات جديدة على الخطة **Free**.
3. في المنطقة (Region) اختر **`fra` (Frankfurt)** — أقرب منطقة لمصر. لو مش موجودة اختار `ams` (Amsterdam).
4. انسخ من لوحة التحكم:
   - `TURSO_DATABASE_URL` — يبدأ بـ `libsql://...`
   - `TURSO_AUTH_TOKEN` — رمز الوصول (اعمل **Create token** إن لم يظهر).

### 3) ارفع الكود إلى GitHub
أنشئ مستودعاً جديداً (Repository) وارفع محتويات هذا المجلد إليه. ملف `.gitignore` يستبعد تلقائياً `node_modules` و`data` و`uploads` و`.env`. تأكد أن `package.json` و`Dockerfile` ظهروا في **أول صفحة** للمستودع، مش داخل مجلد إضافي.

### 4) أنشئ Web Service على Abasthan
1. افتح <https://dashboard.abasthan.com> وسجّل بحساب GitHub أو Google (بدون بطاقة).
2. **Create App → Web Service**.
3. اختر **Public Git Repository** وأدخل رابط المستودع:
   `https://github.com/AhmedEl-Monayer/ZAKER` ثم اضغط **Deploy from URL**.
   (أو اربط GitHub من **Git Provider** واختر المستودع والفرع `main`.)
4. بعد اكتشاف الإعدادات اختر:
   - **Runtime:** `Node.js` — **Version:** `22`
   - **Branch:** `main`
   - **Name:** `zaker`
   - **Build Command:** `npm ci --include=dev && npm run build`
   - **Start Command:** `npm start`
   - **Instance Type:** `Free`
5. أضف المتغيرات (يمكنك لصقها مرة واحدة بزر **Import .env File**):

| الاسم | القيمة |
|---|---|
| `NODE_ENV` | `production` |
| `TURSO_DATABASE_URL` | الرابط الذي نسخته من Turso |
| `TURSO_AUTH_TOKEN` | الرمز الذي نسخته من Turso |
| `DEVELOPER_PASSWORD` | كلمة مرور قوية تختارها أنت |
| `APP_SECRET` | سر قوي وثابت ولّده مرة واحدة |
| `MAX_FILE_MB` | `10` |
| `MAX_MEDIA_MB` | `50` (أو أقل حسب مساحة قاعدة البيانات) |
| `PORT` | `9400` |

6. اضغط **Deploy Web Service** وانتظر دقيقة إلى ثلاث دقائق حتى تكتمل عملية البناء.

توليد `APP_SECRET` (مرة واحدة فقط، ثم احتفظ به):

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

نسخة `.env` جاهزة للّصق:

```env
NODE_ENV=production
TURSO_DATABASE_URL=libsql://...
TURSO_AUTH_TOKEN=...
DEVELOPER_PASSWORD=كلمة-مرور-قوية
APP_SECRET=السر-الثابت
MAX_FILE_MB=10
MAX_MEDIA_MB=50
PORT=9400
```

### 5) متغير الرابط (مهم للإيقاظ)
بعد اكتمال النشر انسخ رابط التطبيق الثابت من صفحة التطبيق (مثل `https://cook-pleasant-whale.abasthan.app`). ثم في مستودع GitHub: **Settings → Secrets and variables → Actions → Variables → New repository variable**
- الاسم: `APP_URL`
- القيمة: رابط الموقع الثابت

ملف `keep-alive.yml` يفتح `/api/health` كل 5 دقائق، فيمنع دخول التطبيق في سبات بعد الخمول ويحافظ على الرابط شغالاً.

### 6) أول دخول
افتح الرابط، ثم سجّل الدخول بحساب المطور:
- اسم المستخدم: `developer`
- كلمة المرور: التي وضعتها في `DEVELOPER_PASSWORD`

بعد ذلك لا تحتاج لإنشاء حسابات الطلاب يدوياً: شارك رابط الموقع، وسينشئ الطلاب حساباتهم بأنفسهم من صفحة **إنشاء حساب** بالاسم الكامل والرقم القومي (14 رقماً) وكلمة المرور. يدخل الطالب مباشرة بعد التسجيل، ولا يمكنه بعدها تغيير الاسم أو الرقم القومي أو الهاتف أو الصورة — **كلمة المرور فقط**.

> لا تغيّر `APP_SECRET` بعد إنشاء الحسابات، وإلا تصبح الأرقام القومية المشفرة غير مقروءة. احتفظ بنسخة منه في مكان آمن.

### النسخ الاحتياطي على Turso
```bash
turso db dump zaker > backup.sql
```
احتفظ بالنسخة في مكان آمن. الملفات المرفوعة محفوظة داخل قاعدة البيانات نفسها (جدول `assets`).

### ملاحظات مهمة
- تعمل نسخة واحدة فقط من الموقع، لأن قاعدة البيانات لا تدعم كتابات متزامنة متعددة.
- حد الملف العادي 10 ميجابايت (`MAX_FILE_MB`) وحد الفيديو/الصوت 50 ميجابايت (`MAX_MEDIA_MB`) لأنهما يُخزَّنان داخل قاعدة البيانات؛ خفّض القيم إن لزم.
- لا تستخدم القرص المحلي للبيانات على Abasthan: الحاوية مؤقتة، لكن Turso تحفظ كل شيء. لا تضبط `DATA_DIR` أو `UPLOAD_DIR` على مسار دائم.
- Render قد يطلب بطاقة حتى في الخطة المجانية، لذلك لم نعتمده.
- إذا أردت يوماً استضافة مدفوعة أقوى، انقل قاعدة البيانات إلى قرص دائم باتباع الخيار 2 أو 3 أدناه.

---


## الخيار 1 — Railway (الأسهل والموصى به)

Railway يوفّر HTTPS تلقائياً وقرصاً دائماً (Volume). تحتاج حساب Railway (يمكن التسجيل بحساب GitHub أو Google).

### أ) رفع المشروع

**إن كان Git مثبتاً لديك:**

```bash
git init
git add .
git commit -m "initial deploy"
```

ارفع المشروع إلى GitHub، ثم من لوحة Railway: **New Project → Deploy from GitHub repo**.

**بدون Git (عبر Railway CLI):**

```bash
npx @railway/cli login
npx @railway/cli init
npx @railway/cli up
```

الأمر `up` يرفع مجلد المشروع ويبني `Dockerfile` تلقائياً.

### ب) إضافة قرص دائم

من لوحة المشروع: **Service → Settings → Volumes → Add Volume** واختر مسار التركيب:

```
/data
```

### ج) متغيرات البيئة

من **Variables** أضف:

| المتغير | القيمة |
|---|---|
| `NODE_ENV` | `production` |
| `DATA_DIR` | `/data` |
| `UPLOAD_DIR` | `/data/uploads` |
| `APP_SECRET` | سر عشوائي طويل (انظر أدناه) |
| `DEVELOPER_PASSWORD` | كلمة مرور قوية لحساب المطور |
| `MAX_FILE_MB` | `20` (اختياري) |
| `MAX_MEDIA_MB` | `100` (اختياري) |

توليد `APP_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

> ⚠️ احتفظ بـ `APP_SECRET` ثابتاً وانسخه في مكان آمن. تغييره بعد إنشاء الحسابات يجعل الأرقام القومية المشفّرة غير قابلة للقراءة.

### د) النطاق

**Settings → Networking → Generate Domain** — ستحصل على رابط مثل:

```
https://zaker-production.up.railway.app
```

### هـ) أول تشغيل

لا تحتاج أي أوامر إضافية: عند أول إقلاع، إذا كانت قاعدة البيانات فارغة، ينشئ الخادم حساب المطور تلقائياً من متغيرات `DEVELOPER_*`.

سجّل الدخول باسم المستخدم `developer` وكلمة المرور التي وضعتها في `DEVELOPER_PASSWORD`، ثم **غيّر كلمة المرور فوراً** من صفحة الحساب.

الطلاب لا يحتاجون إنشاء حسابات من لوحة التحكم: شارك رابط الموقع وهم يسجّلون أنفسهم من صفحة **إنشاء حساب** بالاسم والرقم القومي. بعد التسجيل يملكون تغيير كلمة المرور فقط.

---

## الخيار 2 — Render + قرص دائم

Render يوفّر HTTPS تلقائياً، لكن **القرص الدائم متاح في الخطة المدفوعة فقط**. الخطة المجانية بلا قرص دائم، لذلك ستفقد البيانات عند كل نشر أو إعادة تشغيل.

1. ارفع المشروع إلى GitHub.
2. من Render: **New → Blueprint** واختر المستودع (ملف `render.yaml` موجود في المشروع)، أو أنشئ **Web Service** يدوياً بنوع **Docker**.
3. تأكد من:
   - **Plan:** Starter أو أعلى.
   - **Disk:** الاسم `zaker-data`، المسار `/data`، الحجم 5GB.
   - **Health Check Path:** `/api/health`.
4. أضف متغيرات البيئة نفسها المذكورة في Railway (`NODE_ENV`, `DATA_DIR=/data`, `UPLOAD_DIR=/data/uploads`, `APP_SECRET`, `DEVELOPER_PASSWORD`).
5. بعد النشر افتح رابط `onrender.com` وسجّل الدخول بحساب المطور.

---

## الخيار 3 — سيرفر VPS (تحكم كامل)

مناسب لـ DigitalOcean / Hetzner / Contabo / AWS Lightsail. يمنحك نطاقاً خاصاً وتحكماً كاملاً.

### 1) تجهيز السيرفر (Ubuntu 24.04)

```bash
sudo apt update
sudo apt install -y docker.io docker-compose-v2 nginx certbot python3-certbot-nginx
sudo systemctl enable --now docker
```

### 2) رفع المشروع

```bash
# من جهازك
scp -r ./zaker user@SERVER_IP:/home/user/
```

أو ارفعه عبر GitHub ثم `git clone` على السيرفر.

### 3) إعداد متغيرات البيئة

```bash
cd zaker
cp .env.example .env
nano .env
```

اضبط على الأقل:

```env
APP_SECRET=سر-عشوائي-طويل-وثابت
DEVELOPER_PASSWORD=كلمة-مرور-قوية
```

### 4) التشغيل

```bash
docker compose up -d --build
docker compose logs -f
```

الخادم يعمل الآن على `127.0.0.1:9400`، وقاعدة البيانات داخل Volume باسم `zaker_data`.

### 5) Nginx + HTTPS

أنشئ `/etc/nginx/sites-available/zaker`:

```nginx
server {
    listen 80;
    server_name your-domain.com;

    # يجب أن يكون أكبر من MAX_FILE_MB
    client_max_body_size 25m;

    # الإشعارات الفورية (SSE) تحتاج تعطيل التخزين المؤقت
    location /api/events {
        proxy_pass http://127.0.0.1:9400;
        proxy_http_version 1.1;
        proxy_set_header Connection '';
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 3600s;
    }

    location / {
        proxy_pass http://127.0.0.1:9400;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

ثم:

```bash
sudo ln -s /etc/nginx/sites-available/zaker /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
sudo certbot --nginx -d your-domain.com
```

سجّل الدخول من `https://your-domain.com`.

---

## ماذا يحدث عند أول تشغيل؟

1. ينشئ الخادم قاعدة البيانات والمجلدات تلقائياً.
2. إن لم يوجد أي مستخدم، ينشئ حساب المطور من:
   - `DEVELOPER_USERNAME` (افتراضي `developer`)
   - `DEVELOPER_PASSWORD` (افتراضي `Admin@12345`)
   - `DEVELOPER_NATIONAL_ID` (افتراضي `30001011234567`)
3. من حساب المطور أنشئ حسابات المسؤولين ومجموعات المواد. الطلاب لا يحتاجون حسابات يدوية: يسجّل كل طالب حسابه بنفسه من صفحة **إنشاء حساب**، ثم يدخل مباشرة.

### بيانات تجريبية (اختياري)

من داخل السيرفر/الحاوية:

```bash
docker compose exec app npm run seed:demo
```

> لا تشغّل هذه الخطوة على قاعدة بيانات الإنتاج إن كنت لا تريد بيانات وهمية.

---

## متغيرات البيئة

| المتغير | الافتراضي | الوصف |
|---|---|---|
| `NODE_ENV` | — | `production` لتفعيل الكوكي الآمن وخدمة الواجهة المبنية |
| `PORT` | `9400` | منفذ الخادم |
| `APP_SECRET` | يُولَّد في `data/.secret` | سر تشفير الأرقام القومية والجلسات — **ثبّته في الإنتاج** |
| `DATA_DIR` | `./data` | مجلد قاعدة البيانات |
| `UPLOAD_DIR` | `./uploads` | مجلد الملفات المرفوعة |
| `MAX_FILE_MB` | `20` | أقصى حجم للملف العادي |
| `MAX_MEDIA_MB` | `100` | أقصى حجم لفيديو الشرح أو التسجيل الصوتي |
| `ALLOWED_ORIGINS` | — | نطاقات إضافية مسموحة للطلبات، مفصولة بفاصلة |
| `KEEP_ALIVE_URL` | رابط النشر الثابت في الإنتاج | رابط عام يفتحه الخادم دورياً لمنع سبات الاستضافة |
| `KEEP_ALIVE_MINUTES` | `30` | الفاصل بين الفحوص الذاتية (٥ دقائق كحد أدنى) |
| `DEVELOPER_USERNAME` | `developer` | اسم حساب المطور عند أول تهيئة |
| `DEVELOPER_PASSWORD` | `Admin@12345` | كلمة مرور المطور عند أول تهيئة |
| `DEVELOPER_NATIONAL_ID` | `30001011234567` | الرقم القومي للمطور عند أول تهيئة |
| `DEVELOPER_NAME` | `مسؤول المنصة` | الاسم الظاهر للمطور |

> في Docker استخدم دائماً `DATA_DIR=/data` و`UPLOAD_DIR=/data/uploads` مع Volume على `/data`.

---

## النسخ الاحتياطي والاستعادة

### Docker / VPS

```bash
# نسخ احتياطي (قاعدة البيانات + الملفات)
docker run --rm \
  -v zaker_data:/data \
  -v "$PWD":/backup \
  alpine tar czf /backup/zaker-backup-$(date +%F).tar.gz -C /data .
```

```bash
# استعادة
docker compose down
docker run --rm \
  -v zaker_data:/data \
  -v "$PWD":/backup \
  alpine sh -c "rm -rf /data/* && tar xzf /backup/zaker-backup-YYYY-MM-DD.tar.gz -C /data"
docker compose up -d
```

> خذ النسخة الاحتياطية أثناء توقف الخادم أو بعد إيقافه مؤقتاً لضمان اتساق قاعدة SQLite.

### Railway / Render

نزّل نسخة من الـ Volume من لوحة التحكم، أو استخدم أوامر النسخ المتاحة في المنصة.

---

## تحديث النسخة

```bash
# VPS
git pull            # أو ارفع الملفات الجديدة
docker compose up -d --build
```

قاعدة البيانات والملفات تبقى كما هي داخل الـ Volume.

---

## استكشاف الأخطاء

| المشكلة | السبب والحل |
|---|---|
| تسجيل الدخول لا يستمر | الموقع يعمل على HTTP. الإنتاج يتطلب HTTPS (الكوكي `secure`). |
| `413 Request Entity Too Large` | ارفع `client_max_body_size` في Nginx أو `MAX_FILE_MB`. |
| الإشعارات لا تصل فوراً | فعّل `proxy_buffering off` لمسار `/api/events` وارفع `proxy_read_timeout`. |
| `طلب غير موثوق` | أضف نطاق الموقع كاملاً إلى `ALLOWED_ORIGINS` (مثل `https://example.com`). |
| ضياع البيانات بعد كل نشر | لا يوجد Volume دائم، أو لم يتم ضبط `DATA_DIR=/data`. |
| `database is locked` | شغّل نسخة واحدة فقط من الخدمة (Replica = 1). |
| `502 Bad Gateway` | الحاوية توقفت — راجع `docker compose logs -f`. |
| فحص الصحة `503` | تعذّر الوصول لقاعدة البيانات — تحقق من صلاحيات مجلد `/data`. |

---

## قائمة تحقق أمان قبل الإطلاق

- [ ] `APP_SECRET` قوي وثابت ومحفوظ خارج المستودع.
- [ ] كلمة مرور المطور الافتراضية تم تغييرها.
- [ ] الموقع يعمل على HTTPS.
- [ ] الـ Volume الدائم مربوط بـ `/data`.
- [ ] `ALLOWED_ORIGINS` مضبوط إن استخدمت نطاقاً خارجياً.
- [ ] نسخة احتياطية مجدولة من `/data`.
- [ ] لا توجد نسخة من `.env` أو `data/` أو `uploads/` داخل المستودع.
