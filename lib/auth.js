import { getSession, getStudentProfile, requireApiBase } from "./api";

function redirectToApi(path) {
  if (typeof window === "undefined") {
    return;
  }

  window.location.href = `${requireApiBase()}${path}`;
}

export async function signInWithEmail() {
  redirectToApi("/auth/login");
  return { data: null, error: null };
}

export async function signUpWithEmail() {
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

    return {
      id: session.userId,
      userId: session.userId,
      email: session.email ?? "",
      user_metadata: {
        email: session.email ?? "",
      },
    };
  } catch {
    return null;
  }
}

export async function getProfile(userId) {
  if (!userId) {
    return { data: null, error: null };
  }

  const profile = await getStudentProfile();

  return {
    data: {
      id: userId,
      email: profile?.email ?? "",
      school: profile?.school ?? "",
      yearLevel: profile?.yearLevel ?? "",
      isComplete: profile?.isComplete ?? false,
    },
    error: null,
  };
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
