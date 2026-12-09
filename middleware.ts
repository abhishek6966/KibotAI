import { jwtVerify } from "jose";
import { NextResponse, type NextRequest } from "next/server";
import { authNavigation } from "@/lib/auth-navigation";

const COOKIE = "kibotai_session";

function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value) return null;
  return new TextEncoder().encode(value);
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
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
  const decision = authNavigation({
    pathname,
    search: request.nextUrl.search,
    userId,
    desktop: process.env.KIBOTAI_DESKTOP === "1",
  });
  if (decision.action === "unauthorized") {
    return NextResponse.json({ error: "Sign in to continue.", code: "unauthorized" }, { status: 401 });
  }
  if (decision.action === "redirect") {
    const url = request.nextUrl.clone();
    url.pathname = decision.pathname;
    url.search = "";
    for (const [name, value] of Object.entries(decision.params || {})) {
      url.searchParams.set(name, value);
    }
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon|seed/|.*\\.(?:svg|png|jpg|jpeg|webp|mp4|webm)$).*)"],
};
