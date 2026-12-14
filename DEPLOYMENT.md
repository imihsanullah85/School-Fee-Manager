# Production deployment checklist

## 1. Supabase

- Create a production Supabase project.
- Run migrations `202612140001` through `202612140004` in order.
- Create staff users in Supabase Authentication.
- Confirm each staff user has one row in `public.staff_members` with role `admin`, `accountant`, or `teacher`.
- Replace the seeded school name from `My Private School` with the real school name before onboarding staff.
- Confirm Row Level Security is enabled on `schools`, `staff_members`, `students`, `fee_payments`, and `fee_reminders`.

## 2. Next.js host

Set these required variables in the hosting provider:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

Deploy from the `main` branch. The production build command is `npm run build`, and the start command for a Node host is `npm run start`.

## 3. Optional WhatsApp Cloud mode

Create a Meta WhatsApp Business Cloud app and add these server-only variables:

```env
WHATSAPP_ACCESS_TOKEN=your-meta-access-token
WHATSAPP_PHONE_NUMBER_ID=your-phone-number-id
WHATSAPP_API_VERSION=v22.0
WHATSAPP_APP_SECRET=your-meta-app-secret
WHATSAPP_WEBHOOK_VERIFY_TOKEN=generate-a-long-random-value
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
```

Configure the Meta webhook callback as:

```text
https://YOUR-PRODUCTION-DOMAIN/api/whatsapp/webhook
```

Use the same `WHATSAPP_WEBHOOK_VERIFY_TOKEN` when Meta verifies the endpoint. Subscribe the app to message status updates. Never expose the access token, app secret, or service-role key to the browser.

## 4. Launch smoke test

1. Sign in as an admin.
2. Add a test student with a test phone number.
3. Record a full payment and a partial payment.
4. Switch to a previous month and confirm the records are separate.
5. Print a receipt and download a CSV report.
6. Sign in as a teacher and confirm that add, payment, and reminder mutations are unavailable.
7. Test the manual WhatsApp flow with a test contact.
8. If Cloud mode is enabled, send only to an approved test recipient, then verify the webhook updates delivery status.
9. Remove test data before onboarding the school.

## Account-specific activation still required

The codebase is deployment-ready, but no hosting or Meta account credentials are included in source control. A production owner must supply the deployment account, production Supabase project, verified WhatsApp Business number, Meta credentials, and the final domain.
