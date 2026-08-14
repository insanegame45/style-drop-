STYLEDROP — COMPLETED FULL-STACK RELEASE
========================================

This release keeps the existing StyleDrop storefront UI and adds a Node/Express production backend.

WHAT IS NOW SERVER-BACKED
--------------------------
- Secure password hashing with Node scrypt
- HttpOnly signed login session cookie
- Customer registration
- Email verification code flow
- Password reset code flow
- Google Identity Services credential verification endpoint
- Customer checkout/order creation
- Server-side inventory stock validation/decrement
- Customer order history
- Admin user approval/suspension/ban controls
- Admin order status updates
- Admin product create/delete
- Product/category API
- Health endpoint
- Optional Render Postgres persistence
- Optional Resend email delivery

LOCAL START
-----------
1. Install Node.js 18+ (Node 22 LTS is recommended).
2. Open a terminal in this folder.
3. Run: npm install
4. Run: npm start
5. Open: http://localhost:3000

LOCAL DEMO ADMIN
----------------
Username: kelvyn
Password: zack45opoku

For a real deployment, set ADMIN_USERNAME and ADMIN_PASSWORD in environment variables. Do not use the demo password publicly.

LOCAL DEMO CUSTOMER
-------------------
Username: user1
Password: password

PRODUCTION EMAIL
----------------
The server sends verification/reset emails through Resend when these are configured:
RESEND_API_KEY
EMAIL_FROM

If they are not configured, development responses expose the one-time code so local testing can continue. Do not rely on that behavior in production.

GOOGLE LOGIN
------------
Set GOOGLE_CLIENT_ID to your Google Web Client ID.
Add your live HTTPS origin as an Authorized JavaScript Origin in Google Cloud Console.
The server verifies the returned Google ID token before creating a session.

RENDER
------
A render.yaml Blueprint is included.
It creates:
- StyleDrop Node web service
- Render Postgres database
- Generated SESSION_SECRET
- Secret placeholders for admin, Google, and Resend configuration

Important: Render's Free Postgres currently has a 1 GB limit and expires after 30 days. Upgrade the database before using it as a long-term production store.

SECURITY
--------
- Passwords are never stored in plaintext by the server.
- Password hashes are not returned by API responses.
- Authentication uses an HttpOnly cookie.
- Admin APIs require an authenticated admin session.
- Customer orders are restricted to the authenticated customer.
- Checkout is blocked for unauthenticated users and admins.

WHATSAPP
--------
The checkout flow opens a pre-filled WhatsApp message to the configured admin number. This does not silently send a WhatsApp message. Automated server-side sending requires a WhatsApp Business API provider.

PAYMENTS
--------
Cash on Delivery and Mobile Money status workflows are represented in the store. A real card/MoMo payment gateway still requires a provider account and API credentials before accepting real money.
