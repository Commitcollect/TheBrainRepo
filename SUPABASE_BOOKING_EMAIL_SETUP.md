# Supabase Booking + Email Setup

This repo now uses **Option A**:
- Frontend calls a secure Next.js API route (`/api/bookings`)
- API route inserts into `public.bookings`
- API route then calls a Supabase Edge Function (`send-booking-emails`) with the new booking id

## Why Option A (chosen)
- **Safer for this repo now:** keeps all sensitive orchestration server-side in one place.
- **Simpler rollout:** no database webhook/triggers to configure in dashboard initially.
- **Clear frontend result:** API can return a clean success/failure payload to UI.

### Tradeoff vs Option B (webhook)
- Option B (DB webhook on insert) is more decoupled and automatic.
- But it adds infra complexity and harder debugging during initial integration.

---

## 1) Apply schema updates

Run `supabase-schema.sql` in Supabase SQL editor.  
It now includes booking fields for email delivery + idempotency status:
- `tutor_email`, `student_email`, `student_name`, `subject_name`
- `timezone`, `duration_minutes` (for calendar invites)
- `notification_status`, `notification_sent_at`, `notification_error`
- `email_request_id` (unique index)

---

## 2) Set secrets/environment variables

### In Supabase Edge Function secrets
Set these in Supabase:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `RESEND_API_KEY`
- `BOOKING_FROM_EMAIL` (optional; default is `Bookings <bookings@learnbridge.io>`)

### In your app runtime (Vercel / local server)
Set:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server-side only; never expose to client)

---

## 3) Deploy the Edge Function

From your project root (Supabase CLI installed and linked):

```bash
supabase functions deploy send-booking-emails
```

---

## 4) Flow summary

1. User clicks book in tutor profile.
2. Frontend calls `POST /api/bookings`.
3. Server route verifies auth user, inserts row into `public.bookings`.
4. Server route calls edge function with `{ bookingId }`.
5. Edge function sends:
   - confirmation email to student
   - new booking email to tutor
   - `.ics` calendar invite attachment to both recipients
6. Edge function updates `notification_status` (`sent`/`failed`) on the booking row.

---

## 5) Idempotency behavior

The function tries to avoid duplicate sends by:
- claiming the booking via `notification_status` transition (`pending/failed` -> `processing`)
- returning `alreadySent: true` if row is already `sent`

This keeps retries safer and avoids most duplicate emails.
