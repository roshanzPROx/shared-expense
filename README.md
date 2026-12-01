# Shared Expenses (Navin & Roshan)

A small app for tracking who owes whom. It runs on **Cloudflare Pages** with a free **Cloudflare D1** database, so both phones see the same transactions.

**What it does**
- **Add expense:** who paid, how much, a **reason**, and how to split it: **half**, **full payment** (the other person owes all of it) or a **custom** amount you type.
- **Repayment:** tap **Settle up** on the balance card to open the green "Pay back" screen (separate from the expense form). It shows who pays whom (with a swap button), a big amount, one-tap **Full** / **Half** of what's owed, a note, the payment screenshot, and what the balance will be afterwards.
- **Screenshots:** attach up to 4 per transaction (bills, UPI receipts). They're shrunk on the phone to about 100–300 KB and stored in the same free D1 database, so there's nothing extra to set up or pay for. The free 500 MB database holds roughly 2,000 screenshots. Settings shows how much space they use.
- Both phones stay in sync, with an optional passcode, Undo on every delete, and backups.

```
public/           the website (index.html, icons, manifest, _headers)
functions/api/    the small server code Cloudflare runs for /api/...
lib/entries.js    helpers used by that server code
schema.sql        the database tables (the app creates them by itself; this is for reference)
```

---

## Deploy with GitHub and the Cloudflare dashboard (no coding)

### 1. Put the project on GitHub
1. Go to <https://github.com/new>, name the repository `shared-expenses`, choose **Private**, and click **Create repository**.
2. Click **uploading an existing file**.
3. Unzip `shared-expenses.zip` on your computer. Open the `shared-expenses` folder and drag **everything inside it** (`public`, `functions`, `lib`, `schema.sql`, `README.md`) onto the GitHub page. Keep the folders as they are.
4. Click **Commit changes**.

### 2. Create the database
1. Log in at <https://dash.cloudflare.com>.
2. Open **Storage & Databases → D1 SQL Database → Create**.
3. Name it `shared-expenses` and click **Create**. You don't need to create any tables, because the app does that itself.

### 3. Create the Pages project
1. Go to **Workers & Pages → Create application → Pages → Connect to Git**.
2. Choose your `shared-expenses` repository and click **Begin setup**.
3. Use these build settings:
   - Framework preset: **None**
   - Build command: `exit 0`
   - Build output directory: `public`
4. Click **Save and Deploy**.

### 4. Connect the database and set a passcode
1. Open your Pages project and go to **Settings → Bindings → Add → D1 database**.
   - Variable name: `DB` (in capital letters, exactly like this)
   - D1 database: `shared-expenses`
   - Click **Save**.
2. Recommended: go to **Settings → Variables and Secrets → Add**.
   - Type: **Secret**, Name: `APP_PASSCODE`, Value: a passcode you both will use, for example `482916`.
   - Click **Save**.
3. Go to **Deployments**, open the menu (⋯) on the latest deployment and choose **Retry deployment**. New settings only take effect after a new deployment.

### 5. Use it
- Open `https://<your-project>.pages.dev` on both phones and enter the passcode.
- Add it to your home screen so it opens like an app:
  - **iPhone (Safari):** Share → **Add to Home Screen**
  - **Android (Chrome):** ⋮ → **Add to Home screen** / **Install app**
- If one of you already saved transactions in the earlier version on the same website address, the app offers to upload them the first time it connects.

### Updating later
Edit a file on GitHub and commit it. Cloudflare redeploys automatically within about a minute.

---

## Or deploy from your computer with Wrangler

Run these from inside the `shared-expenses` folder (so the `functions` folder is included):

```bash
npx wrangler login
npx wrangler d1 create shared-expenses
npx wrangler pages project create shared-expenses --production-branch main
npx wrangler pages deploy public --project-name shared-expenses
```

Then do **step 4** above in the dashboard (bind `DB`, add `APP_PASSCODE`) and run the deploy command once more.

To try it on your computer first:

```bash
npx wrangler pages dev public --d1 DB=local-db --binding APP_PASSCODE=1234
```

---

## Troubleshooting

| You see | What to do |
|---|---|
| "Database not connected yet" | The `DB` binding is missing, or you haven't redeployed since adding it. Do step 4 again. |
| The passcode screen keeps rejecting the code | Check `APP_PASSCODE` under Settings → Variables and Secrets. If you change it, redeploy. |
| You want no passcode | Delete the `APP_PASSCODE` variable and redeploy. Anyone with the link can then use the app. |
| You want a copy of your data | In the app, open Settings → **Download backup**. |

On Cloudflare's free plan, D1 allows millions of row reads and 100,000 row writes per day, far more than two people need.
