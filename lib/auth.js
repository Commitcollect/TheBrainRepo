import { createClient } from "./supabase";

export async function signUpWithEmail(email, password, fullName) {
  const supabase = createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: `${window.location.origin}/auth/callback`,
    },
  });
  return { data, error };
}

export async function signInWithEmail(email, password) {
  const supabase = createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  return { data, error };
}

export async function signInWithGoogle() {
  const supabase = createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
    },
  });
  return { data, error };
}

export async function signOut() {
  const supabase = createClient();
  const { error } = await supabase.auth.signOut();
  return { error };
}

export async function getUser() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

export async function getProfile(userId) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();
  return { data, error };
}

export async function updateProfile(userId, updates) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("profiles")
    .upsert({ id: userId, ...updates, updated_at: new Date().toISOString() });
  return { data, error };
}

export async function getTokenBalance(userId) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("token_balance")
    .eq("id", userId)
    .single();
  return { balance: data?.token_balance ?? 0, error };
}

export async function depositTokens(userId, amount) {
  const supabase = createClient();
  // Add tokens to balance
  const { data: profile } = await supabase
    .from("profiles")
    .select("token_balance")
    .eq("id", userId)
    .single();

  const newBalance = (profile?.token_balance ?? 0) + amount;

  const { error: updateError } = await supabase
    .from("profiles")
    .update({ token_balance: newBalance })
    .eq("id", userId);

  if (updateError) return { error: updateError };

  // Log the transaction
  const { error: txError } = await supabase.from("transactions").insert({
    user_id: userId,
    type: "deposit",
    amount,
    description: `Deposited ${amount} tokens`,
  });

  return { newBalance, error: txError };
}

export async function spendTokens(userId, amount, bookingId) {
  const supabase = createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("token_balance")
    .eq("id", userId)
    .single();

  const current = profile?.token_balance ?? 0;
  if (current < amount) return { error: { message: "Insufficient tokens" } };

  const newBalance = current - amount;

  const { error: updateError } = await supabase
    .from("profiles")
    .update({ token_balance: newBalance })
    .eq("id", userId);

  if (updateError) return { error: updateError };

  const { error: txError } = await supabase.from("transactions").insert({
    user_id: userId,
    type: "booking",
    amount: -amount,
    description: `Session booked`,
    booking_id: bookingId,
  });

  return { newBalance, error: txError };
}

export async function getTransactions(userId) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("transactions")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(20);
  return { data: data ?? [], error };
}

export async function createBooking(userId, bookingData) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("bookings")
    .insert({ user_id: userId, ...bookingData, status: "confirmed" })
    .select()
    .single();
  return { data, error };
}

export async function getBookings(userId) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("bookings")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  return { data: data ?? [], error };
}
