# Push notifications (free plan)

Sends a notification to a person's phone or computer when VibeBook is closed, like Messenger. It runs on the free Firebase plan: a small free
**Cloudflare Worker** (`push-worker/`) does the sending.

**How it works.** When you send a message or a notification is made, the app tells the worker. The worker checks your Firebase login, checks
in the database that the message or notification really is yours and really new, then sends a short push through Firebase Cloud Messaging.
Chats are end-to-end encrypted, so a message push only says who wrote, never what.

## Your values

| What | Value |
| --- | --- |
| Firebase project | `vibebook-312b6` |
| Site address | `https://vibebook.web.app` |
| Worker name | `vibebook-push` |
| Worker address | `https://vibebook-push.vibebook-push.workers.dev` |

## Checklist

### 1. `.env` has all three push lines
`.env` is in the project root and is never committed. It needs these three lines in addition to the usual Firebase ones:
```
VITE_FIREBASE_MESSAGING_SENDER_ID=893640238541
VITE_FIREBASE_VAPID_KEY=<the Web Push public key>
VITE_PUSH_URL=https://vibebook-push.vibebook-push.workers.dev
```
- Sender ID and key: Firebase console > Project settings > **Cloud Messaging**. Sender ID is at the top; the key is under *Web configuration > Web Push certificates* (Generate key pair if there is none, then copy the **public** key).
- `VITE_PUSH_URL` starts with `https://` and has no `/` at the end.
- **Rebuild after any change to `.env`** (`npm run build`). The values are baked into the app when it is built.

### 2. The worker is deployed and has its secret
In the `push-worker` folder:
```
npx wrangler secret put SERVICE_ACCOUNT     # paste the whole Firebase service-account .json, press Enter
npx wrangler secret list                    # should show SERVICE_ACCOUNT
npx wrangler deploy
```
The service-account key is Firebase console > Project settings > **Service accounts** > Generate new private key. Keep that file secret: never put it
in the project, in `.env`, or in a zip you share.

`push-worker/wrangler.toml` must match your site: `PROJECT_ID`, `APP_URL`, and `ALLOWED_ORIGINS` (every address people open VibeBook from, separated by commas). After editing it, run `npx wrangler deploy` again.

### 3. Rules and app are deployed
```
firebase deploy --only firestore:rules
npm run build
firebase deploy --only hosting
```
Do not run a plain `firebase deploy` on the free plan.

### 4. Turn it on, per device
Settings > Notifications > **Push notifications**, then Allow. On iPhone, add VibeBook to the Home Screen first and turn it on from inside that app.
If the toggle still says setup is needed, the line under it lists exactly which `.env` values are missing.

## Test the worker (no app needed)
```
curl -i -X OPTIONS -H "Origin: https://vibebook.web.app" https://vibebook-push.vibebook-push.workers.dev
```
- `204` with `access-control-allow-origin`: the worker is alive and your site is allowed.
- `403 Forbidden`: the address you used is not in `ALLOWED_ORIGINS`. (Opening the worker address in a browser also shows Forbidden. That is normal.)

Then close the app, message yourself from a second account, and watch **Cloudflare dashboard > Workers & Pages > vibebook-push > Logs** (or `npx wrangler tail`).

## Troubleshooting

| What you see | Cause |
| --- | --- |
| Toggle says setup is needed | A line in step 1 is missing, or the app was not rebuilt and deployed after `.env` changed. |
| Toggle turns on, nothing arrives, no request in the worker logs | `VITE_PUSH_URL` is wrong or missing `https://`, or the app was not rebuilt. |
| Worker log shows 403 | The site address is not in `ALLOWED_ORIGINS`. |
| Worker log shows 401 `token not valid for this app` | `PROJECT_ID` in `wrangler.toml` is not `vibebook-312b6`. |
| Worker log shows an error about the access token or `JSON` | The `SERVICE_ACCOUNT` secret is missing or was not the whole `.json` file. Set it again. |
| Worker returns `{"sent":0}` | Nothing to send: the other person has no device with push turned on, or the message was not new. |
| iPhone never asks to allow notifications | VibeBook is not added to the Home Screen, or it is being opened in Safari instead of from the Home Screen icon. |

Free limits: 100,000 worker requests a day, far more than this app uses.

## If you move to the Blaze plan later
`functions/` is a Cloud Functions version of the same sender (no Cloudflare). It is not deployed by default. Add
`"functions": [{ "source": "functions", "codebase": "default" }]` to `firebase.json` and run `firebase deploy --only functions`.
