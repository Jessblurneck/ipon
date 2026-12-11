# Getting IPON onto your iPhone (free, from a Windows PC)

Apple only lets iPhone apps be built on a Mac. You do not need to own one: GitHub
lends you a Mac in the cloud for free, builds the IPON app there, and gives you a
file called **IPON-unsigned.ipa**. You then install that file on your iPhone from
your Windows PC with a free program called **Sideloadly**, using your own Apple ID.

This is a real app on your home screen with the IPON icon, not a website.

What you need:

- Your Windows PC (this one, with the IPON project folder on it).
- Your iPhone and a USB cable that connects it to the PC.
- A free Apple ID (the one you already use on your iPhone is fine).
- A free GitHub account (you will create it in Part A).

What it costs: nothing, as long as you stay inside GitHub's free monthly allowance
(see "Limits" at the end).

---

## What the build does (in plain words)

The file `.github/workflows/ios-build.yml` is a recipe that GitHub follows on its
cloud Mac. Each time it runs, it:

1. Downloads the IPON project from your GitHub repository.
2. Installs the tools the project needs and builds the app's screens (`npm run build`).
3. Creates a fresh iPhone project with Capacitor (`npx cap add ios`). This iPhone
   project is made new on every run, so it is not stored in the repository.
4. Puts the IPON icon (`resources/ios/AppIcon-1024.png`) into the iPhone project.
5. Copies the app's screens and plugins (reminders, sharing, haptics, files) into it.
6. Builds the iPhone app with Apple's Xcode, **without** signing it.
7. Packs it as **IPON-unsigned.ipa** and offers it for download on the run's page.

"Unsigned" is expected. Sideloadly signs it with your Apple ID when it installs it.

It runs by itself every time you push changes to the `main` branch, and you can
also start it by hand.

---

## Part A: Create a free GitHub account and a private repository

1. Go to <https://github.com/signup> and create a free account. Confirm your email.
   GitHub will ask you to set up two-factor authentication; follow its steps.
2. When signed in, click the **+** at the top right, then **New repository**.
3. Fill in:
   - **Repository name:** `ipon`
   - Choose **Private** (only you can see it).
   - Leave **Add a README**, **.gitignore** and **license** all turned **off**. The
     project already has its own files, and an empty repository is easier to push to.
4. Click **Create repository**. Keep that page open: it shows your repository
   address, which looks like `https://github.com/YOUR-USERNAME/ipon.git`.

## Part B: Send (push) the project to GitHub

The project folder is already prepared as a Git repository with one saved version
(a "commit"). Large private folders (old backups, design screenshots, the Android
APK, `node_modules`) are excluded on purpose by the `.gitignore` file.

1. Open **Git Bash** (installed with Git for Windows; search for it in the Start menu).
2. Go to the project folder:

   ```bash
   cd ~/Downloads/ipon/ipon
   ```

3. Optional but recommended: put your own name and the email of your GitHub account
   on future saved versions (replace the example values):

   ```bash
   git config user.name "Your Name"
   git config user.email "you@example.com"
   ```

4. Connect the folder to your new repository (use YOUR address from Part A):

   ```bash
   git remote add origin https://github.com/YOUR-USERNAME/ipon.git
   ```

5. Push it:

   ```bash
   git push -u origin main
   ```

   The first time, a window opens asking you to sign in to GitHub. Choose
   **Sign in with your browser** and approve it. After that, pushing works without
   asking again.

6. Refresh the repository page on GitHub. You should see the project files.

Later, after you change the app, save and send a new version with:

```bash
git add -A
git commit -m "Describe what you changed"
git push
```

## Part C: Run the build and download IPON-unsigned.ipa

1. On your repository page on GitHub, click the **Actions** tab.
   - If GitHub asks whether to enable workflows, click the green button to enable them.
2. The push in Part B usually starts a build automatically. You will see a run named
   **iOS build (unsigned .ipa)**. To start one by hand: click
   **iOS build (unsigned .ipa)** on the left, then **Run workflow**, then the green
   **Run workflow** button.
3. Wait until the run shows a green check mark. A build usually takes around
   10 to 20 minutes. A red cross means it failed: click it, open the step marked
   with the red cross, and copy the error text so it can be fixed.
4. Click the finished run. Scroll down to **Artifacts** and click
   **IPON-unsigned.ipa** to download it. Save it somewhere easy, such as your
   Desktop. (If your browser hands you a `.zip` instead, open the zip and take the
   `.ipa` out of it.)

Downloads are kept for 30 days. You can always run the build again to get a new one.

## Part D: Install it on your iPhone with Sideloadly

### One-time setup on the PC

1. **Install iTunes and iCloud from Apple's website, not from the Microsoft Store.**
   Sideloadly needs the "web" versions. If you already have the Microsoft Store
   versions, uninstall them first. The download links for the web versions are on
   <https://sideloadly.io> in the "Before you install" section.
2. Download and install **Sideloadly for Windows** from <https://sideloadly.io>
   (only download it from that site).
3. Plug your iPhone into the PC with the USB cable. Unlock the iPhone and tap
   **Trust** when it asks whether to trust this computer, then enter your passcode.

### One-time setup on the iPhone: Developer Mode (iOS 16 and newer)

Apple requires Developer Mode before an app you install yourself will open.

1. On the iPhone, open **Settings > Privacy & Security**.
2. Scroll to the bottom and turn on **Developer Mode**.
3. Tap **Restart** in the alert. After the restart, tap **Turn On** / **Enable** in the
   message that appears and enter your passcode.

If you do not see Developer Mode in Privacy & Security yet, do the install below
first (with the iPhone connected), then check again; it usually appears after the
phone has been connected to a PC or an app has been installed this way.

### Install the app

1. Open Sideloadly. Your iPhone should appear in the device list at the top.
2. Drag **IPON-unsigned.ipa** onto the Sideloadly window (or click the IPA icon and
   choose the file).
3. Type your **Apple ID email** in the Apple account box.
4. Click **Start**. Enter your Apple ID password when asked, and the code from your
   other Apple device if two-factor authentication asks for it. Your Apple ID and
   password are sent only to Apple, according to Sideloadly.
5. Wait for **Done** at the bottom of Sideloadly.

### Trust the app on the iPhone (first time)

1. Open **Settings > General > VPN & Device Management** (on some iOS versions it
   is called **Profiles & Device Management**).
2. Under **Developer App**, tap your Apple ID email, then tap **Trust**.
3. Open IPON from your home screen.

### Every 7 days: re-install to keep it working

A free Apple ID signs the app for **7 days only**. After that IPON stops opening.
This is an Apple rule for free accounts.

To renew it, connect the iPhone and repeat **Install the app** with the **same
.ipa and the same Apple ID**. Do **not** delete IPON from the iPhone first:
installing over it with the same Apple ID keeps your saved data. Deleting the app
deletes your savings data, so use IPON's own backup/export before doing anything
risky.

Sideloadly also has an automatic refresh option that can re-sign the app before it
expires while the PC and the iPhone are on the same Wi-Fi. It is optional; the
manual re-install above always works.

---

## Limits and good to know

- **Free Apple ID:** apps last 7 days, and Sideloadly states a free account is
  limited to **3 sideloaded apps** at a time. A paid Apple Developer account
  (99 USD per year) makes apps last a year, but it is not needed.
- **GitHub free allowance:** on a **private** repository, GitHub Free includes
  12 USD of build time per month. Apple (macOS) build time is priced at about
  0.062 USD per minute, so that is roughly **190 macOS minutes a month**, enough
  for about 10 to 15 builds. Without a payment card on your GitHub account, builds
  simply stop when the allowance is used up; you are not charged. Every push to
  `main` starts a build, so push when you actually want a new app file.
- **Storage:** GitHub Free includes 500 MB for downloads like the .ipa. Each build
  file is kept for 30 days and then deleted automatically.
- **App id:** the app is built with the id `ph.ipon.app` (from `capacitor.config.json`).
  If Sideloadly reports that this id is not available for your Apple ID, open
  Sideloadly's **Advanced options** and change the bundle id to something unique,
  for example `ph.ipon.app.yourname`. Keep using that same id every week, or the
  re-install will create a second copy of the app without your data.
- **Privacy:** keep the repository **Private**. The `.gitignore` file keeps local
  backups, design screenshots, release files and any `.env` files out of GitHub.

## If the build fails

The iPhone build has only been prepared on a Windows PC and is untested until it
first runs on GitHub. If a step turns red, open it, copy the last 30 or so lines of
the log, and share them so the workflow can be adjusted. The most likely places are
the steps named **Generate the native iOS project**, **Copy the web app and plugins
into the iOS project** (CocoaPods) and **Build the app for iPhone**.

---

Sources checked on 11 December 2026: <https://sideloadly.io> and
<https://sideloadly.io/faq> (web iTunes/iCloud, 7-day limit, 3-app limit, trust
path, Developer Mode, same Apple ID to keep data); Apple's
"Enabling Developer Mode on a device" documentation (Privacy & Security switch,
restart, confirm); GitHub's "GitHub Actions billing" documentation (12 USD free
compute, 0.062 USD per macOS minute, 500 MB storage, blocked without a payment
method). Not verified from an official source: the exact build time (10 to 20
minutes is an estimate), whether Sideloadly's Advanced options are labelled exactly
as written above in the current version, and when exactly the Developer Mode switch
appears on a phone that has never been connected to a Mac.
