import { configureCognito } from "./cognito";
import {
  signUp,
  signIn,
  signOut as cognitoSignOut,
  getCurrentUser,
} from "aws-amplify/auth";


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
  return { data: null, error: null };
}

export async function updateProfile(userId, updates) {
  return { data: null, error: null };
}

export async function getTokenBalance(userId) {
  return { balance: 0, error: null };
}

export async function depositTokens(userId, amount) {
  return { newBalance: 0, error: null };
}

export async function spendTokens(userId, amount, bookingId) {
  return { newBalance: 0, error: null };
}

export async function getTransactions(userId) {
  return { data: [], error: null };
}

export async function createBooking(userId, bookingData) {
  return { data: null, error: null };
}

export async function getBookings(userId) {
  return { data: [], error: null };
}
