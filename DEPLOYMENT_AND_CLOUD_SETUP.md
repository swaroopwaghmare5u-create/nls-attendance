# NLS Student & Trainer Companion — Live Deployment & Install Guide

This app is now **production-clean** (zero demo/sample students, zero fake data).
Follow these 3 simple steps to share it with all students and install it on every phone.

---

## 1. Where & How Messages, PDFs, Photos, and Links Are Stored & Shared

| What is shared | Where it is stored | How every student receives it |
|---|---|---|
| **Chat messages, Replies, Reactions, Links** | **Firebase Cloud Firestore** (`messages` collection) | Real-time `onSnapshot` push — appears instantly on every student's phone with `✓` / `✓✓` ticks and offline cache. |
| **Photos** (auto-compressed `< 180 KB` JPEG) | **Firebase Cloud Storage** (`chat/...`) | Uploaded with live `%` progress bar and cached for 1 year (`Cache-Control: max-age=31536000`). Sender sees photo in `0 ms`. |
| **PDFs & Documents** (up to `10 MB`) | **Firebase Cloud Storage** (`chat_files/...`) | Shared as a clean PDF/DOC card with filename, file size, and 1-tap Open/Download link. |
| **Voice Notes** (`audio/webm`) | **Firebase Cloud Storage** (`chat_voice/...`) | Streamed right inside the chat bubble. |
| **Live Check-In / Check-Out Photos** | IndexedDB (local) + Cloud when connected | GPS station, lat/lng, and IST time burned permanently onto the photo. **Gallery upload is strictly blocked.** |
| **Batches, Students, Assignments, Attendance, Syllabus Progress, Duolingo, EOD Feedback** | **Firebase Cloud Firestore** | Synced in real time across Trainer and Student accounts. |

> **Note:** Your optional **Gemini API Key** (for AI Attendance Book OCR & extra syllabus examples) is stored **ONLY locally on the trainer's device** — never pushed to public Firestore!

---

## 2. Connect Live Firebase Cloud (5 Minutes — Free Spark Plan)

1. Go to [Firebase Console](https://console.firebase.google.com/) → **Create Project** (e.g. `nls-companion`).
2. Inside the project:
   - Enable **Build → Firestore Database** (Production mode).
   - Enable **Build → Storage**.
   - Enable **Build → Authentication** (Anonymous or Phone/Email sign-in).
   - Deploy [firestore.rules](./firestore.rules) and [storage.rules](./storage.rules) (or paste them into the Rules tabs in Firebase Console).
3. Go to **Project Settings → General → Your apps → Web (`</>`)**, copy the `firebaseConfig` object.
4. **Either:**
   - **Option A (Recommended before hosting):** Copy `.env.example` to `.env`, paste the 6 `VITE_FIREBASE_*` keys, and rebuild (`npm run build`).
   - **Option B (No code edit needed):** Open the app → tap **Cloud Setup** (on Login screen) or **Trainer → Sync → Real-Time Cloud** → paste the JSON object and tap **Connect Firebase Cloud**.

---

## 3. Host on HTTPS & Install on Phones (PWA — Instant, Free)

Android Chrome **only** shows **"Install App"** and allows **Live Camera + GPS** over **HTTPS** (`https://...`).

### Quick Deploy to Vercel / Netlify / Firebase Hosting
1. Run `npm run build` inside `nls-app/`.
2. Upload the `dist/` folder to:
   - **Firebase Hosting:** `npx firebase-tools@latest deploy --only hosting`
   - **or Netlify Drop:** drag `dist/` to `app.netlify.com/drop`
   - **or Vercel:** `npx vercel --prod`
3. Share your HTTPS link (e.g., `https://nls-companion.web.app`) on your batch WhatsApp group!

### How You & Students Install It on Phone
- **Android (Chrome):** Open the HTTPS link → tap `⋮` menu → **Install app** / **Add to Home screen**. It installs with the custom black **NLS** icon, splash screen, and runs full-screen!
- **iPhone (Safari):** Open the HTTPS link → Share icon → **Add to Home Screen**.

---

## 4. Build an Android APK File (Optional — Capacitor)

The app is already configured with [capacitor.config.ts](./capacitor.config.ts) (`com.nls.studentapp`).

```bash
cd nls-app
npm install @capacitor/core @capacitor/cli @capacitor/android
npm run build
npx cap add android
npx cap sync
npx cap open android
```

Then in **Android Studio**, add camera/location/audio permissions in `AndroidManifest.xml` and click **Build → Build Bundle(s) / APK(s) → Build APK(s)** to get your installable `.apk` file!
