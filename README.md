# STUDY HERO

O‘zbek tilidagi React + Vite ta’lim platformasi. Firebase sozlanmagan bo‘lsa, ilova alohida demo rejimida ishlaydi: profil, vazifalar, dars progressi, test natijalari va reja faqat shu brauzerning `localStorage` xotirasida saqlanadi. Demo rejimi haqiqiy autentifikatsiya yoki bulutli saqlash hisoblanmaydi.

## Ishga tushirish

1. Node.js 20 yoki undan yangisini o‘rnating.
2. Loyiha ildizida paketlarni o‘rnating:

   ```bash
   npm install
   ```

3. Haqiqiy Firebase auth va bulutli saqlash uchun `.env.example` faylidan `.env.local` yarating va Firebase Web app qiymatlarini kiriting:

   ```env
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=your-project-id
   VITE_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   ```

4. Firebase Console → Authentication → Sign-in method bo‘limida Email/Password usulini yoqing. Firestore Database yarating.
5. Ilovani boshlang:

   ```bash
   npm run dev
   ```

Firebase hali ulanmagan bo‘lsa, `/login` sahifasidagi “Demo sifatida kirish” tugmasi bilan demo profilga kiring. Demo hisob uchun kiritilgan email/parol tekshirilmaydi; bu hisob faqat shu brauzerda ishlaydi va Firebase’ga ma’lumot yubormaydi. Firebase sozlangandan so‘ng dev serverni qayta ishga tushiring.

## Firebase va Cloud Functions

Firebase CLI bilan tizimga kiring va loyihani bog‘lang:

```bash
npm install -g firebase-tools
firebase login
firebase use --add
```

Security Rules va vazifani XP bilan faqat bir marta yakunlaydigan, dars vaqtini ham qayd etadigan Cloud Functions’ni deploy qiling:

```bash
cd functions
npm install
cd ..
firebase deploy --only firestore:rules,functions
```

Funksiyalarni deploy qilish uchun Firebase loyihasida billing yoqilgan bo‘lishi mumkin. `completeTask` XP, level, haftalik XP va vazifa holatini bitta Firestore transaction’da yangilaydi. `completeLesson` dars progressi, o‘qish vaqti va streakni takroriy mukofotsiz qayd etadi. Weekly leaderboard faqat shu funksiya orqali yig‘ilgan XPdan tuziladi.

### Admin huquqi

Admin panel Firebase Authentication tokenidagi `admin: true` custom claimni tekshiradi. Bu claimni faqat ishonchli muhitdagi Firebase Admin SDK yoki Google Cloud Admin SDK orqali, foydalanuvchining UID’siga biriktirib bering. Uni frontend, Firestore foydalanuvchi profili yoki ro‘yxatdan o‘tish formasidan yoqib bo‘lmaydi. Claim berilgach, foydalanuvchi tizimdan chiqib qayta kirishi kerak.

## Asosiy imkoniyatlar

- Firebase Email/Password ro‘yxatdan o‘tish, kirish va parolni tiklash.
- Shaxsiy Firestore profil, vazifalar, o‘quv rejasi, dars progressi va test natijalari.
- 11 fan bo‘yicha namunaviy mavzular, darslar va javob tekshiradigan testlar.
- Server tomonidan himoyalangan XP/level, takroriy vazifa mukofotidan himoya, dars vaqti/streak va haftalik XP reytingi.
- Umumiy XP reytingi, o‘quvchi statistikasi, yutuqlar, light/dark rejim.
- Mobil moslashuvchan, klaviatura fokusini ko‘rsatadigan interfeys.

## Build va Vercel

```bash
npm run build
```

Vercel’da repository’ni import qiling, build command sifatida `npm run build`, output directory sifatida `dist` belgilang. Yuqoridagi `VITE_FIREBASE_*` qiymatlarini Vercel project environment variables’ga kiriting va qayta deploy qiling. `vercel.json` SPA route’larini `index.html` ga yo‘naltiradi. Cloud Functions va Firestore Rules Firebase CLI bilan alohida deploy qilinadi.

## Xavfsizlik va mavjud chegaralar

Firebase Web API key’i Firebase loyiha konfiguratsiyasining ommaviy identifikatoridir; Firestore Security Rules va Authentication ruxsatni himoya qiladi. Service-account private key yoki Admin SDK credential’larini frontend’ga, `.env.local`’ga commit qilmang.

Reytingdagi umumiy XP va haftalik XP haqiqiy profil hamda serverda hisoblangan vazifalar mukofotiga asoslanadi. Test javoblari ushbu namunaviy kontentda frontend’da hisoblanadi; test natijalariga XP berilmaydi. Shuning uchun testlar o‘quv amaliyoti va shaxsiy progress uchun mo‘ljallangan; natijalar yuqori ishonch talab qiladigan sertifikat yoki mukofotlarda ishlatilmasligi kerak.


## Gmail orqali 4 xonali ro‘yxatdan o‘tish kodi

Ro‘yxatdan o‘tish email kodi Firebase Cloud Functions orqali yuboriladi. Firebase sozlanmagan demo rejimida yangi hisob yaratish o‘chiriladi.

`functions` papkasida dependency o‘rnating va quyidagi Firebase secrets qiymatlarini sozlang:

```bash
cd functions
npm install
firebase functions:secrets:set SMTP_HOST
firebase functions:secrets:set SMTP_PORT
firebase functions:secrets:set SMTP_USER
firebase functions:secrets:set SMTP_PASS
firebase functions:secrets:set SMTP_FROM
```

Masalan, Gmail SMTP uchun `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER` — jo‘natuvchi Gmail manzili, `SMTP_PASS` — Google hisobida yaratilgan App Password, `SMTP_FROM` — jo‘natuvchi nomi va emaili (masalan `StudyHero <you@gmail.com>`). Oddiy Gmail parolini ishlatmang.

So‘ng loyiha ildizida:

```bash
firebase deploy --only functions
```

Frontend `.env.local` faylida Firebase Web konfiguratsiyasi qiymatlari bo‘lishi kerak. `firebase.json` dagi Functions sozlamalari bilan mos Firebase loyihasiga deploy qiling.
