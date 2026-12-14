# School Fee Manager

School Fee Manager is a secure fee-collection workspace for private schools. It gives administrators and accounts teams one place to manage students, record monthly payments, review collection performance, issue receipts, and follow up with families through WhatsApp.

## Product capabilities

- Staff authentication with Supabase Auth.
- School-level isolation through `school_id` and Supabase Row Level Security.
- Role-aware access for administrators, accountants, and view-only teachers.
- Student registration with duplicate detection using normalized parent phone, name, and class.
- Monthly fee collection with paid, partial, and unpaid states.
- Historical month selector for backdated collection work.
- Dashboard KPIs for expected, collected, outstanding, and follow-up totals.
- Management reports by class and student.
- CSV export for finance and administration.
- Print-ready fee receipts.
- Unpaid-student workspace with a bulk WhatsApp reminder queue.
- Reminder history with a seven-day duplicate guard.
- Optional WhatsApp Business Cloud API sending with signed delivery/read/failed webhooks.

## WhatsApp operating modes

The application supports a safe manual mode out of the box: it opens a prefilled WhatsApp message, and staff press Send in WhatsApp. The app records that the message was opened and when staff marked it sent.

For production automation, add the WhatsApp Business Cloud variables in `.env.local`. The direct sender records the provider message ID, and the webhook updates the reminder to sent, delivered, read, or failed. The sender is intentionally disabled until the Meta credentials are configured.

## Stack

- Next.js 16 App Router and TypeScript
- React 19
- Tailwind CSS 4
- Supabase Auth, Postgres, SSR, and Row Level Security
- Node.js 20+

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `.env.local` from `.env.example` and add the Supabase project URL and publishable key.

3. Run the SQL migrations in the Supabase SQL Editor, in order:

   - `supabase/migrations/202612140001_add_schools_and_students.sql`
   - `supabase/migrations/202612140002_students_monthly_fees.sql`
   - `supabase/migrations/202612140003_fee_reminders.sql`
   - `supabase/migrations/202612140004_commercial_readiness.sql`

4. Start the development server:

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

## Environment variables

Required:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

Optional WhatsApp Business Cloud production mode:

```env
WHATSAPP_ACCESS_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_API_VERSION=v22.0
WHATSAPP_APP_SECRET=
WHATSAPP_WEBHOOK_VERIFY_TOKEN=
SUPABASE_SERVICE_ROLE_KEY=
```

Never commit `.env.local`, Supabase secret keys, service-role keys, Meta access tokens, or production credentials. The repository ignores `.env*` files by default while keeping `.env.example` available.

## Production deployment

This is a standard Next.js deployment and can be deployed to Vercel, another Node.js host, or a container platform. Follow [DEPLOYMENT.md](DEPLOYMENT.md) for the production checklist, environment variables, Supabase configuration, and WhatsApp webhook URL.

## Quality checks

```bash
npm run lint
npx tsc --noEmit
npm run build
```

GitHub Actions runs these checks on every push and pull request to `main`.

## Security model

Every staff-facing query is scoped through the authenticated staff member's school. Database policies enforce the same boundary in Supabase, so the frontend is not the security boundary. Student and payment writes are restricted to administrators and accountants in both server actions and RLS. The WhatsApp webhook uses the server-only Supabase service role and validates Meta's `X-Hub-Signature-256` header.

## Project structure

```text
src/app/                 Pages, reports, receipts, server actions, and API routes
src/components/          Reusable client UI such as the print control
src/lib/                 Auth, Supabase clients, fees, phone, and WhatsApp helpers
supabase/migrations/     Schema, RLS policies, roles, and delivery fields
```

## Pitch material

See [PITCH.md](PITCH.md) for a principal-facing value proposition, five-minute demo path, pilot offer, and honest product boundaries.
