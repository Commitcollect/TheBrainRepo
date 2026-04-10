import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type BookingRecord = {
  id: string;
  tutor_name: string | null;
  tutor_email: string | null;
  student_name: string | null;
  student_email: string | null;
  subject_name: string | null;
  level: "SL" | "HL";
  date: string;
  time: string;
  status: string | null;
  notification_status: "pending" | "processing" | "sent" | "failed";
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

async function sendWithResend({
  apiKey,
  from,
  to,
  subject,
  html,
}: {
  apiKey: string;
  from: string;
  to: string;
  subject: string;
  html: string;
}) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to, subject, html }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload?.message ?? "Resend API request failed.");
  }
  return payload;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, error: "Method not allowed." }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("BOOKING_FROM_EMAIL") ?? "Bookings <bookings@learnbridge.io>";

    if (!supabaseUrl || !serviceRoleKey || !resendApiKey) {
      return new Response(JSON.stringify({ ok: false, error: "Missing required environment variables." }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { bookingId } = await req.json();
    if (!bookingId) {
      return new Response(JSON.stringify({ ok: false, error: "bookingId is required." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Claim the booking for processing to reduce duplicate sends.
    const { data: claimed, error: claimError } = await supabase
      .from("bookings")
      .update({ notification_status: "processing", notification_error: null })
      .eq("id", bookingId)
      .in("notification_status", ["pending", "failed"])
      .select("id, tutor_name, tutor_email, student_name, student_email, subject_name, level, date, time, status, notification_status")
      .maybeSingle<BookingRecord>();

    if (claimError) {
      return new Response(JSON.stringify({ ok: false, error: claimError.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let booking = claimed;
    if (!booking) {
      const { data: existing, error: fetchError } = await supabase
        .from("bookings")
        .select("id, tutor_name, tutor_email, student_name, student_email, subject_name, level, date, time, status, notification_status")
        .eq("id", bookingId)
        .maybeSingle<BookingRecord>();

      if (fetchError || !existing) {
        return new Response(JSON.stringify({ ok: false, error: fetchError?.message ?? "Booking not found." }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (existing.notification_status === "sent") {
        return new Response(JSON.stringify({ ok: true, alreadySent: true, bookingId }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ ok: false, error: "Booking is already processing." }), {
        status: 409,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!booking.student_email || !booking.tutor_email) {
      await supabase
        .from("bookings")
        .update({
          notification_status: "failed",
          notification_error: "Missing tutor or student email.",
        })
        .eq("id", bookingId);

      return new Response(JSON.stringify({ ok: false, error: "Missing tutor or student email." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const subjectLabel = booking.subject_name ?? "your subject";
    const sessionLabel = `${subjectLabel} (${booking.level}) on ${booking.date} at ${booking.time}`;

    await Promise.all([
      sendWithResend({
        apiKey: resendApiKey,
        from: fromEmail,
        to: booking.student_email,
        subject: `Booking confirmed: ${sessionLabel}`,
        html: `
          <h2>Booking confirmed 🎉</h2>
          <p>Hi ${booking.student_name ?? "there"},</p>
          <p>Your session with <strong>${booking.tutor_name ?? "your tutor"}</strong> is confirmed.</p>
          <p><strong>${sessionLabel}</strong></p>
          <p>Status: ${booking.status ?? "confirmed"}</p>
        `,
      }),
      sendWithResend({
        apiKey: resendApiKey,
        from: fromEmail,
        to: booking.tutor_email,
        subject: `New booking: ${sessionLabel}`,
        html: `
          <h2>New booking received</h2>
          <p>Hi ${booking.tutor_name ?? "Tutor"},</p>
          <p>You have a new booking from <strong>${booking.student_name ?? booking.student_email}</strong>.</p>
          <p><strong>${sessionLabel}</strong></p>
        `,
      }),
    ]);

    await supabase
      .from("bookings")
      .update({
        notification_status: "sent",
        notification_sent_at: new Date().toISOString(),
        notification_error: null,
      })
      .eq("id", bookingId);

    return new Response(JSON.stringify({ ok: true, bookingId, alreadySent: false }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ ok: false, error: error.message ?? "Unexpected failure." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
