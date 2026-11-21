# Push notifications (free plan)

Push needs a small server that sends the notification while the app is closed. This project uses a free **Cloudflare Worker**
(`push-worker/`), so the Firebase project can stay on the free **Spark** plan.

How it works: when you send a message or a notification is made, the app tells the worker. The worker checks your Firebase login, checks in
the database that the message or notification is really yours and really new, then sends a short push through Firebase Cloud Messaging.
Chats are end-to-end encrypted, so a message push only says who wrote, never what.

## One-time setup

1. **Firebase keys** (done if the toggle in Settings turns on): Project settings > Cloud Messaging. Copy the Sender ID and make a Web Push key pair.
   Put them in `.env` as `VITE_FIREBASE_MESSAGING_SENDER_ID` and `VITE_FIREBASE_VAPID_KEY`.
2. **Service-account key**: Project settings > Service accounts > Generate new private key. A `.json` file downloads. Keep it secret; never put it in the app or commit it.
3. **Cloudflare**: make a free account at cloudflare.com. Then in the `push-worker` folder:
   ```
   cd push-worker
   npx wrangler login
   npx wrangler secret put SERVICE_ACCOUNT      # paste the whole contents of the .json file, press Enter
   npx wrangler deploy
   ```
   It prints an address like `https://vibebook-push.<your-name>.workers.dev`.
4. Check `push-worker/wrangler.toml`: `PROJECT_ID`, `APP_URL` (where people open VibeBook) and `ALLOWED_ORIGINS` (the same addresses) must match your site.
5. Add the worker address to `.env`: `VITE_PUSH_URL=https://vibebook-push.<your-name>.workers.dev`
6. Deploy the rules, rebuild and deploy the app: `firebase deploy --only firestore:rules`, then your usual build and `firebase deploy --only hosting`.
7. On each device: Settings > Notifications > Push notifications. iPhone: add VibeBook to the Home Screen first and open it from there.

If the **Firebase Cloud Messaging API (V1)** is shown as disabled in Project settings > Cloud Messaging, enable it.

## Troubleshooting

- Toggle says setup is needed: one of the three `.env` values is missing. Rebuild after changing `.env`.
- Nothing arrives: Cloudflare dashboard > Workers > vibebook-push > Logs. A `401` means the login check failed (wrong `PROJECT_ID`), a `403` means the address is not in `ALLOWED_ORIGINS`.
- Free limits: 100,000 worker requests a day, far more than this app uses.

## If you move to the Blaze plan later

`functions/` is a Firebase Cloud Functions version of the same sender (no Cloudflare). It is not deployed by default; add it back to
`firebase.json` as `"functions": [{ "source": "functions", "codebase": "default" }]` and run `firebase deploy --only functions`.
