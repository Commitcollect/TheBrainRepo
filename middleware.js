import { NextResponse } from "next/server";

// Cognito tokens are stored in browser localStorage by Amplify, which is
// inaccessible from the Edge runtime. Auth protection is handled client-side
// in each protected page component via getUser() + router redirect.
export function middleware(request) {
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
