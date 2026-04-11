import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { getTutorBySlug, getSubjectBySlug } from "@/lib/data";

export async function POST(request) {
  try {
    const body = await request.json();
    const { tutorSlug, subjectSlug, level, date, time, tokensSpent, timezone, durationMinutes } = body ?? {};

    if (!tutorSlug || !subjectSlug || !level || !date || !time || !tokensSpent) {
      return NextResponse.json({ ok: false, error: "Missing required booking fields." }, { status: 400 });
    }

    const tutor = getTutorBySlug(tutorSlug);
    const subject = getSubjectBySlug(subjectSlug);
    if (!tutor || !subject) {
      return NextResponse.json({ ok: false, error: "Invalid tutor or subject." }, { status: 400 });
    }

    const supabase = createServerSupabaseClient();
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData?.user) {
      return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
    }

    const user = authData.user;
    const studentEmail = user.email ?? null;
    const studentName = user.user_metadata?.full_name ?? null;
    const emailRequestId = crypto.randomUUID();
    const bookingTimezone = typeof timezone === "string" && timezone.trim() ? timezone.trim() : "UTC";
    const bookingDurationMinutes =
      Number.isFinite(Number(durationMinutes)) && Number(durationMinutes) > 0 ? Number(durationMinutes) : 60;

    const { data: booking, error: insertError } = await supabase
      .from("bookings")
      .insert({
        user_id: user.id,
        tutor_id: tutor.id,
        tutor_name: tutor.name,
        tutor_email: tutor.email ?? null,
        student_email: studentEmail,
        student_name: studentName,
        subject_id: subject.id,
        subject_name: subject.title,
        level,
        date,
        time,
        timezone: bookingTimezone,
        duration_minutes: bookingDurationMinutes,
        tokens_spent: tokensSpent,
        status: "confirmed",
        notification_status: "pending",
        email_request_id: emailRequestId,
      })
      .select("id, notification_status")
      .single();

    if (insertError || !booking) {
      return NextResponse.json({ ok: false, error: insertError?.message ?? "Failed to create booking." }, { status: 500 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json(
        {
          ok: false,
          error: "Server missing Supabase URL or service role key for email notification.",
          bookingId: booking.id,
        },
        { status: 500 }
      );
    }

    const fnResponse = await fetch(`${supabaseUrl}/functions/v1/send-booking-emails`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${serviceRoleKey}`,
        apikey: serviceRoleKey,
      },
      body: JSON.stringify({ bookingId: booking.id }),
    });

    const fnPayload = await fnResponse.json().catch(() => ({}));
    if (!fnResponse.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: fnPayload?.error ?? "Booking created, but email notification failed.",
          bookingId: booking.id,
          email: fnPayload,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true, bookingId: booking.id, email: fnPayload });
  } catch (error) {
    return NextResponse.json({ ok: false, error: error.message ?? "Unexpected error." }, { status: 500 });
  }
}
