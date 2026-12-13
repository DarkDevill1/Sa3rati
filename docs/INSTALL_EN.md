# Installing "Sa3rati" (سعراتي) on your phone

This is a personal app, not published on the Play Store, so it installs from an APK file directly. One-time setup.

## Steps

1. **Get `Sa3rati-v1.1.0.apk` onto your phone** — WhatsApp (send to yourself), Google Drive, USB cable, or direct download.
2. **Open the file** from Files or the download notification.
3. **Allow installs from this source**: Android will block it first. Tap **Settings** and enable
   **"Allow from this source"** for the app you're installing from (Files / Chrome / Drive / WhatsApp), then go back.
   Older Android: Settings → Security → **Unknown sources**.
4. **Install**: tap **Install**. If Play Protect warns about an unrecognised app, choose
   **More details → Install anyway**. This is expected for a personal self-signed app.
   The app works 100% offline and sends no data anywhere.
5. **First run**:
   - Allow **notifications** when asked (end-of-day reminder).
   - Allow **Alarms & reminders** if asked, so the reminder fires on time.
   - Check your goals in Settings (default 2000 kcal / 160 g protein).
   - Try typing: `صدر فراخ 200 جم ورز 250 جم` and tap «ضيف» (Add).
6. **Stop the phone killing it in the background** (so the reminder arrives):
   - **Samsung**: Settings → Apps → Sa3rati → Battery → **Unrestricted**. Also Device care →
     Battery → Background usage limits → make sure Sa3rati is not in Sleeping apps.
   - **Xiaomi/Redmi**: Settings → Apps → Sa3rati → Battery saver → No restrictions; enable Autostart.
   - **Oppo/Realme**: Settings → Battery → App management → Sa3rati → allow background running.
   - **Huawei/Honor**: Settings → Battery → App launch → Sa3rati → manage manually, enable all.

## Updating later

Install the newer APK over the old one (same signature); your data stays.
Export a backup from Settings first, just in case.

## Important warnings

- **Uninstalling erases your data** (log + custom foods) unless you exported a backup first.
- **Back up the keystore + password** in `keystore_BACKUP/` somewhere safe (cloud + offline).
  Losing them means you can never update the app over itself.
- The app is **fully offline** — try airplane mode; everything works.
