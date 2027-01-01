# Firebase Password Reset Email — Branded Setup Guide

Firebase sends password-reset emails directly from Google's servers (not from `/api/contact`), so the reset email UI is controlled in **Firebase Console**.

## Steps (Both `astras-ai-staging` and `astras-ai-main`)
1. Open **Firebase Console → Authentication → Templates → Password reset**.
2. Click the **edit icon (pencil)**.
3. Set:
   - **Sender name:** `Astras AI`
   - **Subject:** `Reset your Astras AI password`
   - **From / Reply-to:** your preferred Gmail/domain address *(custom sender domain requires DNS TXT/SPF/DKIM verification in Firebase Console)*.
4. Switch to **Message** and paste this clean branded text/HTML snippet *(keep `%EMAIL%`, `%APP_NAME%`, and `%LINK%` placeholders intact — Firebase strips unsupported CSS)*:

```html
<p>Hi,</p>
<p>We received a request to reset the password for your <strong>%APP_NAME%</strong> account (<strong>%EMAIL%</strong>).</p>
<p><a href="%LINK%"><strong>Reset your password &rarr;</strong></a></p>
<p>If you didn&apos;t request this, you can safely ignore this email — your password won&apos;t change.</p>
<p>Thanks,<br/>The Astras AI Team<br/><a href="https://astrasai.in">astrasai.in</a></p>
```

5. *(Optional)* Under **Customize action URL**, keep Firebase's default `https://<project>.firebaseapp.com/__/auth/action` unless you deploy a custom branded `/auth/action` handler.
6. Click **Save**, then trigger a test reset from `/login → Forgot password?`.

> **Note:** Firebase Console restricts full CSS layouts in Auth email templates to prevent phishing abuse. For fully custom Aurora Porcelain reset emails in V5.0, generate reset links server-side with `admin.auth().generatePasswordResetLink(email)` and deliver them through your verified SMTP / transactional email provider.
