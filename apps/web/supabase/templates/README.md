# Supabase Auth Email Templates

Workloop-branded HTML email templates for Supabase Authentication, styled after [`apps/web/src/lib/mailer.ts`](../../src/lib/mailer.ts) and routed through `/auth/confirm` (`token_hash` verification via `supabase.auth.verifyOtp`).

## Template Mapping

| Supabase Template | File | Recommended Subject | `/auth/confirm` Type |
| --- | --- | --- | --- |
| Confirm signup | [`confirm-signup.html`](./confirm-signup.html) | `Confirm your Workloop email` | `signup` |
| Reset password | [`reset-password.html`](./reset-password.html) | `Reset your Workloop password` | `recovery` |
| Magic link | [`magic-link.html`](./magic-link.html) | `Your Workloop sign-in link` | `magiclink` |
| Invite user | [`invite-user.html`](./invite-user.html) | `You're invited to Workloop` | `invite` |
| Change email | [`change-email.html`](./change-email.html) | `Confirm your new Workloop email` | `email_change` |

## Dashboard Setup Checklist

1. **Authentication -> URL Configuration**
   - Set **Site URL** to `https://www.workloop.my.id`.
   - Add **Redirect URLs**:
     - `https://www.workloop.my.id/auth/confirm`
     - `http://localhost:3000/auth/confirm`
2. **Authentication -> Email Templates**
   - Copy each `.html` file from this directory into the matching Supabase template editor and set the recommended **Subject** above.
   - Keep `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=...` intact instead of `{{ .ConfirmationURL }}` so links work reliably across devices and email clients without PKCE verifier loss.
3. **Project Settings -> Authentication -> SMTP Settings**
   - Configure Brevo Custom SMTP with sender `info@workloop.my.id`.
4. **Live Delivery Verification**
   - Test a real **Sign Up** confirmation email (`confirm-signup.html`).
   - Test a real **Forgot Password** email (`reset-password.html` -> redirects to `/reset-password`).
   - Test a **Magic Link** or **Change Email** email if enabled for your project.
