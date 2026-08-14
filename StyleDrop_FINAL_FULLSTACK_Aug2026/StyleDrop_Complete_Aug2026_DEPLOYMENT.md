# StyleDrop Full Deployment Checklist

- [ ] Upload/push the `StyleDrop_Complete_Project` folder to GitHub.
- [ ] Create the Render Blueprint from `render.yaml`.
- [ ] Set `ADMIN_USERNAME`.
- [ ] Set a new strong `ADMIN_PASSWORD`.
- [ ] Set `ADMIN_EMAIL`.
- [ ] Create a Google Web Client ID and set `GOOGLE_CLIENT_ID`.
- [ ] Add the exact live HTTPS site origin to Google Authorized JavaScript Origins.
- [ ] Create a Resend API key and set `RESEND_API_KEY`.
- [ ] Set `EMAIL_FROM` to a sender/domain permitted by the email provider.
- [ ] Deploy and wait for `/api/health` to report `ok: true`.
- [ ] Test admin login.
- [ ] Test customer registration and email verification.
- [ ] Test password reset.
- [ ] Test Google login.
- [ ] Test checkout while logged out (must be blocked).
- [ ] Test checkout while logged in (must create a server-side order).
- [ ] Test admin order status changes.
- [ ] Test inventory decrement after an order.
- [ ] Test the WhatsApp pre-filled order message.
- [ ] Add a custom domain only after the Render URL works.

## Important Render data note

Render Free web services do not provide persistent local filesystem storage. The included Blueprint therefore provisions Render Postgres. Render currently states that Free Postgres is 1 GB and expires after 30 days; upgrade before relying on it for long-term production data.
