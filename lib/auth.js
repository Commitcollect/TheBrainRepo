import { getSession, requireApiBase } from "./api";

const PROFILE_PREFIX = "learnbridge:profile:";
const TRANSACTIONS_PREFIX = "learnbridge:transactions:";
const BOOKINGS_PREFIX = "learnbridge:bookings:";

function hasStorage() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function createId(prefix) {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID()}`;
  }

  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function readJson(key, fallback) {
  if (!hasStorage()) {
    return fallback;
  }

  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  if (!hasStorage()) {
    return;
  }

  window.localStorage.setItem(key, JSON.stringify(value));
}

function profileKey(userId) {
  return `${PROFILE_PREFIX}${userId}`;
}

function transactionsKey(userId) {
  return `${TRANSACTIONS_PREFIX}${userId}`;
}

function bookingsKey(userId) {
  return `${BOOKINGS_PREFIX}${userId}`;
}

function defaultProfile(user = {}) {
  return {
    id: user.id ?? user.userId ?? null,
    email: user.email ?? "",
    full_name: user.fullName ?? "",
    subjects: [],
    token_balance: 0,
    onboarding_complete: false,
  };
}

function ensureProfileShape(profile, user = {}) {
  const defaults = defaultProfile(user);

  return {
    ...defaults,
    ...(profile ?? {}),
    id: profile?.id ?? defaults.id,
    email: profile?.email ?? defaults.email,
    full_name: profile?.full_name ?? defaults.full_name,
    subjects: Array.isArray(profile?.subjects) ? profile.subjects : defaults.subjects,
    token_balance:
      typeof profile?.token_balance === "number"
        ? profile.token_balance
        : defaults.token_balance,
    onboarding_complete:
      typeof profile?.onboarding_complete === "boolean"
        ? profile.onboarding_complete
        : defaults.onboarding_complete,
  };
}

function redirectToApi(path) {
  if (typeof window === "undefined") {
    return;
  }

  window.location.href = `${requireApiBase()}${path}`;
}

async function syncUserProfile(user) {
  if (!user?.id) {
    return null;
  }

  const nextProfile = ensureProfileShape(readJson(profileKey(user.id), null), user);
  writeJson(profileKey(user.id), nextProfile);
  return nextProfile;
}

export async function signUpWithEmail() {
  redirectToApi("/auth/login");
  return { data: null, error: null };
}

export async function signInWithEmail() {
  redirectToApi("/auth/login");
  return { data: null, error: null };
}

export async function signInWithGoogle() {
  redirectToApi("/auth/login");
  return { data: null, error: null };
}

export async function signOut() {
  redirectToApi("/auth/logout");
  return { error: null };
}

export async function getUser() {
  try {
    const session = await getSession();
    if (!session?.userId) {
      return null;
    }

    const user = {
      id: session.userId,
      userId: session.userId,
      email: session.email ?? "",
      fullName: "",
      user_metadata: {
        email: session.email ?? "",
        full_name: "",
      },
    };

    await syncUserProfile(user);
    return user;
  } catch {
    return null;
  }
}

export async function confirmSignUpCode() {
  return {
    data: null,
    error: {
      code: "HostedUiFlow",
      message: "Email confirmation is handled by Cognito Hosted UI.",
    },
  };
}

export async function resendConfirmationCode() {
  return {
    error: {
      code: "HostedUiFlow",
      message: "Email confirmation is handled by Cognito Hosted UI.",
    },
  };
}

export async function getProfile(userId) {
  if (!userId) {
    return { data: null, error: null };
  }

  const currentUser = await getUser();
  const seedUser = currentUser?.id === userId ? currentUser : { id: userId };
  const data = ensureProfileShape(readJson(profileKey(userId), null), seedUser);

  writeJson(profileKey(userId), data);
  return { data, error: null };
}

export async function updateProfile(userId, updates) {
  const { data: currentProfile } = await getProfile(userId);
  const data = {
    ...currentProfile,
    ...updates,
    id: userId,
    updated_at: new Date().toISOString(),
  };

  writeJson(profileKey(userId), data);
  return { data, error: null };
}

export async function getTokenBalance(userId) {
  const { data } = await getProfile(userId);
  return { balance: data?.token_balance ?? 0, error: null };
}

export async function depositTokens(userId, amount) {
  const { data: profile } = await getProfile(userId);
  const newBalance = (profile?.token_balance ?? 0) + amount;

  await updateProfile(userId, { token_balance: newBalance });

  const transaction = {
    id: createId("tx"),
    user_id: userId,
    type: "deposit",
    amount,
    description: `Deposited ${amount} tokens`,
    created_at: new Date().toISOString(),
  };

  const transactions = readJson(transactionsKey(userId), []);
  writeJson(transactionsKey(userId), [transaction, ...transactions]);

  return { newBalance, error: null };
}

export async function spendTokens(userId, amount, bookingId) {
  const { data: profile } = await getProfile(userId);
  const currentBalance = profile?.token_balance ?? 0;

  if (currentBalance < amount) {
    return {
      error: {
        code: "InsufficientTokens",
        message: "Insufficient tokens.",
      },
    };
  }

  const newBalance = currentBalance - amount;
  await updateProfile(userId, { token_balance: newBalance });

  const transaction = {
    id: createId("tx"),
    user_id: userId,
    type: "booking",
    amount: -amount,
    description: "Session booked",
    booking_id: bookingId,
    created_at: new Date().toISOString(),
  };

  const transactions = readJson(transactionsKey(userId), []);
  writeJson(transactionsKey(userId), [transaction, ...transactions]);

  return { newBalance, error: null };
}

export async function getTransactions(userId) {
  const data = readJson(transactionsKey(userId), []);
  return { data, error: null };
}

export async function createBooking(userId, bookingData) {
  const booking = {
    id: createId("booking"),
    user_id: userId,
    status: "confirmed",
    created_at: new Date().toISOString(),
    ...bookingData,
  };

  const bookings = readJson(bookingsKey(userId), []);
  writeJson(bookingsKey(userId), [booking, ...bookings]);

  return { data: booking, error: null };
}

export async function getBookings(userId) {
  const data = readJson(bookingsKey(userId), []);
  return { data, error: null };
}
