import { configureCognito } from "./cognito";
import {
  confirmSignUp,
  fetchUserAttributes,
  getCurrentUser,
  resendSignUpCode,
  signIn,
  signOut as cognitoSignOut,
  signUp,
} from "aws-amplify/auth";

const PROFILE_PREFIX = "learnbridge:profile:";
const TRANSACTIONS_PREFIX = "learnbridge:transactions:";
const BOOKINGS_PREFIX = "learnbridge:bookings:";

function hasStorage() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function normalizeEmail(email) {
  return email.trim().toLowerCase();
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
    email: user.email ?? user.username ?? "",
    full_name: user.fullName ?? user.user_metadata?.full_name ?? "",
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

function normalizeAuthError(error) {
  const code = error?.name || error?.code || "AuthError";
  const message = error?.message || "Something went wrong. Please try again.";

  if (code === "UserNotConfirmedException") {
    return {
      code,
      message:
        "Your email is not confirmed yet. Enter the confirmation code to finish signing in.",
    };
  }

  if (code === "NotAuthorizedException") {
    return {
      code,
      message: "Incorrect email or password.",
    };
  }

  if (code === "UserNotFoundException") {
    return {
      code,
      message: "No account was found for that email.",
    };
  }

  if (code === "UsernameExistsException") {
    return {
      code,
      message: "An account with this email already exists.",
    };
  }

  if (code === "CodeMismatchException") {
    return {
      code,
      message: "That confirmation code is invalid.",
    };
  }

  if (code === "ExpiredCodeException") {
    return {
      code,
      message: "That confirmation code has expired. Request a new one and try again.",
    };
  }

  if (code === "LimitExceededException") {
    return {
      code,
      message: "Too many attempts. Please wait a moment and try again.",
    };
  }

  if (code === "InvalidPasswordException") {
    return {
      code,
      message: "Password does not meet Cognito requirements.",
    };
  }

  if (code === "AuthTokenConfigException" || code === "AuthUserPoolException") {
    return {
      code,
      message:
        "Cognito configuration is incomplete. Check the NEXT_PUBLIC_COGNITO_* environment variables.",
    };
  }

  if (
    message.includes("USER_PASSWORD_AUTH flow not enabled") ||
    message.includes("USER_SRP_AUTH flow not enabled")
  ) {
    return {
      code: "AuthFlowNotEnabled",
      message:
        "This Cognito app client is missing a password sign-in flow. Enable USER_PASSWORD_AUTH or USER_SRP_AUTH in Cognito.",
    };
  }

  return {
    code,
    message,
  };
}

function isFlowNotEnabledError(error) {
  const message = error?.message ?? "";

  return (
    message.includes("USER_PASSWORD_AUTH flow not enabled") ||
    message.includes("USER_SRP_AUTH flow not enabled")
  );
}

async function buildNormalizedUser(existingUser) {
  configureCognito();

  const baseUser = existingUser ?? (await getCurrentUser());
  let attributes = {};

  try {
    attributes = await fetchUserAttributes();
  } catch {
    attributes = {};
  }

  const email = attributes.email ?? baseUser.signInDetails?.loginId ?? baseUser.username ?? "";
  const fullName =
    attributes.name ??
    [attributes.given_name, attributes.family_name].filter(Boolean).join(" ").trim();

  return {
    ...baseUser,
    id: baseUser.userId,
    userId: baseUser.userId,
    email,
    fullName,
    user_metadata: {
      full_name: fullName,
      email,
    },
  };
}

async function syncUserProfile(user) {
  if (!user?.id) {
    return null;
  }

  const nextProfile = ensureProfileShape(readJson(profileKey(user.id), null), user);
  writeJson(profileKey(user.id), nextProfile);
  return nextProfile;
}

export async function signUpWithEmail(email, password, fullName) {
  if (password.length < 8) {
    return {
      data: null,
      error: {
        code: "InvalidPassword",
        message: "Password must be at least 8 characters.",
      },
    };
  }

  try {
    configureCognito();

    const normalizedEmail = normalizeEmail(email);
    const trimmedName = fullName.trim();
    const data = await signUp({
      username: normalizedEmail,
      password,
      options: {
        userAttributes: {
          email: normalizedEmail,
          ...(trimmedName ? { name: trimmedName } : {}),
        },
      },
    });

    return { data, error: null };
  } catch (error) {
    return { data: null, error: normalizeAuthError(error) };
  }
}

export async function signInWithEmail(email, password) {
  try {
    configureCognito();

    const normalizedEmail = normalizeEmail(email);
    let lastFlowError = null;

    for (const authFlowType of ["USER_PASSWORD_AUTH", "USER_SRP_AUTH"]) {
      try {
        const data = await signIn({
          username: normalizedEmail,
          password,
          options: { authFlowType },
        });

        if (data?.isSignedIn) {
          const user = await buildNormalizedUser();
          await syncUserProfile(user);
        }

        return { data, error: null };
      } catch (error) {
        if (isFlowNotEnabledError(error)) {
          lastFlowError = error;
          continue;
        }

        return { data: null, error: normalizeAuthError(error) };
      }
    }

    return { data: null, error: normalizeAuthError(lastFlowError) };
  } catch (error) {
    return { data: null, error: normalizeAuthError(error) };
  }
}

export async function signInWithGoogle() {
  return {
    data: null,
    error: {
      code: "OAuthNotConfigured",
      message: "Google sign-in is not configured in Cognito yet.",
    },
  };
}

export async function signOut() {
  try {
    configureCognito();
    await cognitoSignOut();
    return { error: null };
  } catch (error) {
    return { error: normalizeAuthError(error) };
  }
}

export async function getUser() {
  try {
    const user = await buildNormalizedUser();
    await syncUserProfile(user);
    return user;
  } catch {
    return null;
  }
}

export async function confirmSignUpCode(email, code) {
  try {
    configureCognito();
    const data = await confirmSignUp({
      username: normalizeEmail(email),
      confirmationCode: code.trim(),
    });
    return { data, error: null };
  } catch (error) {
    return { data: null, error: normalizeAuthError(error) };
  }
}

export async function resendConfirmationCode(email) {
  try {
    configureCognito();
    await resendSignUpCode({ username: normalizeEmail(email) });
    return { error: null };
  } catch (error) {
    return { error: normalizeAuthError(error) };
  }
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
