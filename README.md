# AcadVault (HTML · CSS · JavaScript)

Your classes, files, quizzes, attendance and grades — on your phone **and** laptop.
Plain HTML, CSS and JavaScript: no PHP, no database server, no hosting bills.

- **Hosted free on GitHub Pages** (only the app's code lives there — never your data).
- **Your data stays on your devices** (browser storage) and **syncs through your own Google Drive**
  (an `AcadVault` folder: `acadvault-data.json` + `Files/<subject>/…`).
- **Works offline** and **installs like an app** (Add to Home screen).
- Starts with your BSIT curriculum (1st–4th year, 164 units) and current weekly schedule.

## What's inside

```
acadvault-app/
├── index.html            App shell (top bar, bottom bar, + button)
├── manifest.webmanifest  Makes it installable
├── sw.js                 Offline support (bump VERSION after editing files)
├── css/app.css           All styles
├── icons/                App icons
└── js/
    ├── config.js         ← paste your Google Client ID here (optional)
    ├── app.js            Start-up, pages, button handlers
    ├── views.js          Dashboard, Schedule, Classes, Grades, Search, Settings
    ├── course.js         Class page: Overview, Activities, Quizzes, Files, Attendance
    ├── forms.js          + menu and every add/edit form
    ├── ui.js             Helpers: dates, modals, photo shrinking, viewer, flashcards
    ├── model.js          Read helpers
    ├── db.js             Local database (IndexedDB)
    ├── drive.js          Google Drive sync
    └── seed.js           Curriculum + schedule
```

## 1. Put it on GitHub Pages (5 minutes)

1. On github.com click **New repository**. Name it `acadvault-app`, keep it **Public**
   (free Pages needs public; your data is never in the repo), and create it.
2. Click **uploading an existing file**. Drag in everything **inside** the `acadvault-app` folder
   (index.html, sw.js, manifest.webmanifest, and the css, js, icons folders). Click **Commit changes**.
   *(Or in VS Code: Source Control → Publish to GitHub.)*
3. Repo **Settings → Pages** → *Source: Deploy from a branch* → Branch **main**, folder **/(root)** → **Save**.
4. After about a minute your app is live at `https://YOUR-USERNAME.github.io/acadvault-app/`.

## 2. Turn on phone ↔ laptop sync (Google Drive, ~10 minutes, once)

1. Go to **https://console.cloud.google.com/** → create a project named **AcadVault**.
2. **APIs & Services → Library** → search **Google Drive API** → **Enable**.
3. **Google Auth Platform** (or *OAuth consent screen*) → **Get started**: app name *AcadVault*,
   your email, audience **External**, finish. Then **Audience → Test users → Add users** → your Gmail.
4. **Clients → Create client** → *Application type*: **Web application** →
   **Authorized JavaScript origins** → add `https://YOUR-USERNAME.github.io` (no path, no slash at the end) → **Create**.
5. Copy the **Client ID** (ends with `.apps.googleusercontent.com`).
6. Open AcadVault → ⚙️ **Settings** → paste it → **Connect Google Drive** → choose your Google account → **Continue**.
   Google may say *"Google hasn't verified this app"* — that's normal for your own personal app: click **Continue**.
7. On your other device: open the same link → Settings → paste the same Client ID → Connect.
   *(Tip: paste the Client ID into `js/config.js` on GitHub so every device has it automatically.)*

The app only gets **drive.file** access: it can see the files it creates, nothing else in your Drive.

### How syncing works
- Everything is saved on the device first (works offline), then synced to Drive a few seconds later.
- The chip at the top shows **Synced**, **Syncing…**, the number of files waiting (⏳), or **Tap to sync**.
- Google sign-ins last about 1 hour. When the chip says **Tap to sync**, tap it — that's it.
- Files you upload on the laptop appear on the phone; they download the first time you open them
  (then they're kept for offline use). Photos show previews automatically.
- Deleting a file moves it to your Google Drive **Trash** (restorable for 30 days).

## 3. Install it like an app

- **Android (Chrome):** open the link → menu ⋮ → **Add to Home screen** / **Install app**.
- **iPhone (Safari):** Share → **Add to Home Screen**.
- **Laptop (Chrome/Edge):** click the install icon in the address bar.

## Backups

Settings → **Export backup** downloads one `.json` file with all your records (and the files stored on that device).
**Import backup** merges it back — nothing newer is overwritten. With Drive sync on, Drive is already your backup.

## Updating the app later

Edit the files on GitHub (or push from VS Code), then change `VERSION` in `sw.js`
(e.g. `acadvault-v2`) so installed copies pick up the new version. Your data is not affected.

## Notes

- Storage: browsers let a site use a large share of the device's free space; Google Drive gives 15 GB free.
- Don't use “Clear browsing data → Site data” for the app's site unless it's synced — that erases this device's copy.
- Photos are shrunk to about 1800 px (usually under 1 MB) before saving.
