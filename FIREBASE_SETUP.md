# Setting up Firebase for Tara

This guide walks you through every click, from an empty Google account to Tara saving real data. It takes about 15 minutes. You don't need a credit card: everything here fits in Firebase's free **Spark** plan.

You'll do five things:

1. [Create a Firebase project](#1-create-a-firebase-project)
2. [Register Tara as a web app and copy its settings](#2-register-tara-as-a-web-app)
3. [Turn on email/password sign-in](#3-turn-on-emailpassword-sign-in)
4. [Create the database](#4-create-the-database)
5. [Publish the security rules](#5-publish-the-security-rules)

Then you'll [put the settings in `.env.local`](#6-put-the-settings-in-envlocal), [test it on your computer](#7-test-it-on-your-computer) and [add the settings to Vercel](#8-add-the-settings-to-vercel).

> **If a button has a different name:** Google renames things in the Firebase console from time to time. If you can't find something, type its name (for example "Authentication") into the search bar at the top of the console.

---

## 1. Create a Firebase project

1. Go to **https://console.firebase.google.com** and sign in with your Google account.
2. Click **Create a project**. (If you already have projects, it's the **+** card at the start of the list.)
3. **Project name:** type `Tara` (or anything you like). Under the name, Firebase shows a **project ID** such as `tara-4f2a1`. Remember where to find it: you'll need it in step 5.
4. Tick the box to accept the terms and click **Continue**.
5. If it offers **Gemini in Firebase**, you can leave it off. Click **Continue**.
6. **Google Analytics:** switch it **off**. Tara doesn't use it. Click **Create project**.
7. Wait about 30 seconds, then click **Continue**. You're now on your project's **Project Overview** page.

## 2. Register Tara as a web app

Firebase needs to know a website will connect to it. This step gives you the six values that connect Tara to your project.

1. On **Project Overview**, find the row of round icons under *"Get started by adding Firebase to your app"* and click the **`</>`** icon (Web).
   *Not there?* Click the **gear icon ⚙** next to "Project Overview" in the top left → **Project settings** → stay on the **General** tab → scroll down to **Your apps** → **Add app** → **`</>`**.
2. **App nickname:** type `Tara web`.
3. **Leave "Also set up Firebase Hosting" unticked.** Tara is hosted on Vercel.
4. Click **Register app**.
5. Under **Add Firebase SDK** you'll see a code box that looks like this:

   ```js
   const firebaseConfig = {
     apiKey: "AIzaSyB3x...",
     authDomain: "tara-4f2a1.firebaseapp.com",
     projectId: "tara-4f2a1",
     storageBucket: "tara-4f2a1.firebasestorage.app",
     messagingSenderId: "812345678901",
     appId: "1:812345678901:web:9a8b7c6d5e4f"
   };
   ```

   **These six values are what you need.** Keep this tab open, or copy the box into a notepad. You'll paste them in step 6.
6. Click **Continue to console**. You can skip the other instructions on that page; the code already does them.

**Finding these values again later:** gear icon ⚙ → **Project settings** → **General** tab → scroll to **Your apps** → click **Tara web** → under **SDK setup and configuration**, choose **Config**.

## 3. Turn on email/password sign-in

1. In the left sidebar, open **Build** (it may be called **Security** in newer layouts) → click **Authentication**.
2. Click **Get started**.
3. Open the **Sign-in method** tab. Under **Native providers**, click **Email/Password**.
4. Switch on the **first** toggle, **Email/Password**. Leave the second one, *Email link (passwordless sign-in)*, off.
5. Click **Save**. Email/Password should now show **Enabled**.

## 4. Create the database

1. In the left sidebar: **Build** → **Firestore Database** → **Create database**.
2. If it asks for an **edition**, pick **Standard**.
3. **Database ID:** leave it as `(default)`. The code expects that name.
4. **Location:** choose **`asia-southeast1 (Singapore)`**, which is closest to the Philippines. ⚠️ **You can't change this later.**
5. **Secure rules:** choose **Start in production mode**. This blocks everything until step 5, which is what you want.
6. Click **Create**. After a few seconds you'll see an empty database with a **Data** tab and a **Rules** tab.

## 5. Publish the security rules

The rules decide who can read and write what. For example, only you can see your phone number, and only a trip's host can edit it. Until you publish them, the database refuses every request and Tara will show errors.

Choose **one** of these two ways.

### Option A: copy and paste in the console (easiest)

1. In VS Code, open [`firestore.rules`](firestore.rules) in the project folder. Select everything (**Ctrl+A**) and copy it (**Ctrl+C**).
2. In the Firebase console: **Firestore Database** → **Rules** tab.
3. Select everything in the editor there, delete it, and paste (**Ctrl+V**).
4. Click **Publish**. It should say the rules were published, with today's date.

If you change `firestore.rules` later, repeat these steps.

### Option B: from the terminal

1. In VS Code, open a terminal: **Terminal** menu → **New Terminal** (or **Ctrl+`**).
2. Run the command below. A browser window opens; sign in with the **same Google account** and click **Allow**.
   ```powershell
   npx firebase-tools login
   ```
3. Run the command below, replacing `tara-4f2a1` with **your** project ID (from step 1, or gear icon ⚙ → **Project settings** → **General** → **Project ID**). Use the ID, not the project name.
   ```powershell
   npx firebase-tools deploy --only firestore --project tara-4f2a1
   ```
4. It's done when you see **`✔ Deploy complete!`**

## 6. Put the settings in `.env.local`

Tara reads the six values from step 2 out of a file called `.env.local`. This file stays on your computer and isn't uploaded to GitHub (`.gitignore` excludes it).

1. In VS Code's file list on the left, right-click **`.env.example`** → **Copy**, then right-click an empty spot in the file list → **Paste**. You'll get `.env copy.example`.
2. Right-click it → **Rename** → type exactly **`.env.local`** and press Enter.
   *Or, in the terminal:* `Copy-Item .env.example .env.local`
3. Open `.env.local` and paste each value from step 2 **after the `=`**, without quotes or spaces:

   | In `firebaseConfig` | Line in `.env.local` |
   |---|---|
   | `apiKey` | `VITE_FIREBASE_API_KEY=` |
   | `authDomain` | `VITE_FIREBASE_AUTH_DOMAIN=` |
   | `projectId` | `VITE_FIREBASE_PROJECT_ID=` |
   | `storageBucket` | `VITE_FIREBASE_STORAGE_BUCKET=` |
   | `messagingSenderId` | `VITE_FIREBASE_MESSAGING_SENDER_ID=` |
   | `appId` | `VITE_FIREBASE_APP_ID=` |

   The finished file looks like this, with your values instead:

   ```
   VITE_FIREBASE_API_KEY=AIzaSyB3x...
   VITE_FIREBASE_AUTH_DOMAIN=tara-4f2a1.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=tara-4f2a1
   VITE_FIREBASE_STORAGE_BUCKET=tara-4f2a1.firebasestorage.app
   VITE_FIREBASE_MESSAGING_SENDER_ID=812345678901
   VITE_FIREBASE_APP_ID=1:812345678901:web:9a8b7c6d5e4f
   ```
4. Save the file (**Ctrl+S**).

These values aren't passwords: anyone who opens the website can see them in its code. Your data is protected by the rules from step 5.

## 7. Test it on your computer

1. In the terminal, run `npm run dev`. If it was already running, stop it with **Ctrl+C** first and run it again; it only reads `.env.local` when it starts.
2. Open **http://localhost:5173**. Click **Sign up** and create an account.
3. Check that it worked in the Firebase console:
   - **Authentication** → **Users** tab: your email is listed.
   - **Firestore Database** → **Data** tab: there's a **`users`** collection with one document. Click it to see your profile.
4. Try joining a trip, then look in Firestore again: a **`joins`** collection appears.

## 8. Add the settings to Vercel

Vercel doesn't get your `.env.local`, so the live site needs the same six values.

1. Go to **https://vercel.com**, open your **Tara** project → **Settings** (top tabs) → **Environment Variables** (left side).
2. For each line of your `.env.local`, fill in **Key** (for example `VITE_FIREBASE_API_KEY`) and **Value** (the part after `=`). Leave all environments ticked (Production, Preview, Development).
   *Shortcut:* you can paste the whole contents of `.env.local` into the **Key** box and Vercel fills in all six rows.
3. Click **Save**.
4. **Redeploy.** New variables only apply to new builds. Go to **Deployments** → on the newest one click the **⋯** menu → **Redeploy** → **Redeploy**.
5. Open your live site and sign up or log in to check it works.

### Optional: authorized domains

Email/password sign-in works on any domain, so you can skip this for now. If you later add **Sign in with Google**, Firebase will only allow it on approved domains. To approve your site: **Authentication** → **Settings** tab → **Authorized domains** → **Add domain** → type `your-app.vercel.app` (without `https://`). `localhost` is already on the list.

---

## Troubleshooting

To see detailed errors, open the browser's developer console: press **F12** and click the **Console** tab.

| What you see | Cause | Fix |
|---|---|---|
| "Firebase isn't configured" screen | Tara can't find your settings | Check that the file is named exactly `.env.local` (not `.env.local.txt`), sits next to `package.json`, and has all six values. Then restart `npm run dev`. On Vercel: check the variables and redeploy. |
| "Email/password sign-in isn't turned on…" | Step 3 was skipped | Enable Email/Password under Authentication → Sign-in method. |
| `Missing or insufficient permissions` in the console | Rules not published | Do step 5. |
| Stuck on the Tara logo after logging in, or errors mentioning "database (default) does not exist" | Database not created | Do step 4. |
| "Can't reach the server" | No internet, or something is blocking Firebase | Check your connection; try turning off ad blockers for the site. |

## Where things are, at a glance

| You need… | Firebase console path |
|---|---|
| The six config values | ⚙ → Project settings → General → Your apps → Tara web → Config |
| Project ID | ⚙ → Project settings → General → Project ID |
| Accounts that signed up | Authentication → Users |
| The saved data | Firestore Database → Data |
| The security rules | Firestore Database → Rules |
| Usage against the free limits | Firestore Database → Usage |
