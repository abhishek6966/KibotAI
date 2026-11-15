import { jwtVerify } from "jose";
import { NextResponse, type NextRequest } from "next/server";

const COOKIE = "kibotai_session";

function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value) return null;
  return new TextEncoder().encode(value);
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const open =
    pathname === "/" ||
    pathname === "/design" ||
    pathname === "/login" ||
    pathname === "/signup" ||
    pathname.startsWith("/s/") ||
    pathname === "/s" ||
    pathname.startsWith("/api/auth/") ||
    pathname === "/api/health";
  const token = request.cookies.get(COOKIE)?.value;
  const key = secret();
  let userId: string | null = null;
  if (token && key) {
    try {
      const { payload } = await jwtVerify(token, key);
      userId = typeof payload.sub === "string" ? payload.sub : null;
    } catch {
      userId = null;
    }
  }
  if (open) {
    if (userId && (pathname === "/login" || pathname === "/signup")) {
      return NextResponse.redirect(new URL("/home", request.url));
    }
    return NextResponse.next();
  }
  if (!userId) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Sign in to continue.", code: "unauthorized" }, { status: 401 });
    }
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon|seed/|.*\\.(?:svg|png|jpg|jpeg|webp|mp4|webm)$).*)"],
};
