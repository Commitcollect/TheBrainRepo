import { configureCognito } from "./cognito";
import {
  signUp,
  signIn,
  signOut as cognitoSignOut,
  getCurrentUser,
} from "aws-amplify/auth";
import { createClient } from "./supabase";

export async function signUpWithEmail(email, password, fullName) {
  try {
    configureCognito();

    const data = await signUp({
      username: email,
      password,
      options: {
        userAttributes: {
          email,
          name: fullName,
        },
      },
    });

    return { data, error: null };
  } catch (error) {
    return { data: null, error };
  }
}

export async function signInWithEmail(email, password) {
  try {
    configureCognito();

    const data = await signIn({
      username: email,
      password,
    });

    return { data, error: null };
  } catch (error) {
    return { data: null, error };
  }
}

export async function signInWithGoogle() {
  return {
    data: null,
    error: { message: "Google sign-in is not configured in Cognito yet." },
  };
}

export async function signOut() {
  try {
    configureCognito();
    await cognitoSignOut();
    return { error: null };
  } catch (error) {
    return { error };
  }
}

export async function getUser() {
  try {
    configureCognito();
    const user = await getCurrentUser();
    return user;
  } catch {
    return null;
  }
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
