# School Fee Manager

School Fee Manager is a focused fee-collection workspace for private schools. It gives staff one place to manage students, record monthly payments, find unpaid balances, and follow up with parents through WhatsApp.

## What it includes

- Staff authentication with Supabase Auth.
- School-level data isolation through `school_id` and Supabase Row Level Security.
- Student registration with duplicate detection using normalized parent phone, name, and class.
- Monthly fee collection with paid, partial, and unpaid states.
- Fee summaries for collected, outstanding, and follow-up amounts.
- Student search by name, class, or parent phone number.
- Unpaid-student workspace with WhatsApp reminder links.
- Bulk reminder queue with reminder history and a seven-day duplicate guard.
- Explicit reminder states: WhatsApp opened and manually marked sent.

The current WhatsApp workflow opens a prefilled message and requires staff to press Send in WhatsApp. It does not claim delivery or read status. Automatic sending and delivery webhooks can be added later with the WhatsApp Business Cloud API.

## Stack

- Next.js 16 with the App Router and TypeScript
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

4. Start the development server:

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

## Environment variables

Only the public Supabase URL and publishable key are required by the application:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

Never commit `.env.local`, Supabase secret keys, service-role keys, or production credentials. The repository ignores `.env*` files by default.

## Quality checks

```bash
npm run lint
npx tsc --noEmit
npm run build
```

## Project structure

```text
src/app/                 App Router pages and server actions
src/lib/                 Supabase clients, fee utilities, and phone normalization
supabase/migrations/     Database schema, RLS policies, and indexes
```

## Security model

Every staff-facing query is scoped through the authenticated staff member's school. Database policies enforce the same boundary in Supabase, so the frontend is not the security boundary. Payment and reminder mutations run through authenticated server actions.

## Roadmap

- Month selector and historical fee reports.
- Printable receipts and exportable collection reports.
- WhatsApp Business Cloud API integration with sent, delivered, read, and failed webhooks.
- Role-based permissions for administrators, accountants, and teachers.
