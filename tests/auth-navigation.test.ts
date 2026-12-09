import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { authNavigation } from "@/lib/auth-navigation";

describe("auth navigation", () => {
  it("lets signed-out web users open login and signup, never sending them back to landing", () => {
    expect(authNavigation({ pathname: "/", userId: null, desktop: false })).toEqual({ action: "next" });
    expect(authNavigation({ pathname: "/login", userId: null, desktop: false })).toEqual({ action: "next" });
    expect(authNavigation({ pathname: "/signup", userId: null, desktop: false })).toEqual({ action: "next" });
    expect(authNavigation({ pathname: "/login", userId: null, desktop: false }).action).not.toBe("redirect");
  });

  it("sends signed-in users from login or signup to the workspace, not the landing page", () => {
    expect(authNavigation({ pathname: "/login", userId: "user-1", desktop: false })).toEqual({ action: "redirect", pathname: "/home" });
    expect(authNavigation({ pathname: "/signup", userId: "user-1", desktop: false })).toEqual({ action: "redirect", pathname: "/home" });
    expect(authNavigation({ pathname: "/login", userId: "user-1", desktop: false })).not.toEqual({ action: "redirect", pathname: "/" });
    expect(authNavigation({ pathname: "/", userId: "user-1", desktop: false })).toEqual({ action: "next" });
  });

  it("auto-signs desktop users into the workspace instead of the marketing page", () => {
    expect(authNavigation({ pathname: "/", userId: null, desktop: true })).toEqual({
      action: "redirect",
      pathname: "/api/auth/desktop",
      params: { next: "/home" },
    });
    expect(authNavigation({ pathname: "/login", userId: null, desktop: true })).toEqual({
      action: "redirect",
      pathname: "/api/auth/desktop",
      params: { next: "/home" },
    });
    expect(authNavigation({ pathname: "/signup", userId: null, desktop: true })).toEqual({
      action: "redirect",
      pathname: "/api/auth/desktop",
      params: { next: "/home" },
    });
    expect(authNavigation({ pathname: "/", userId: "owner", desktop: true })).toEqual({ action: "redirect", pathname: "/home" });
    expect(authNavigation({ pathname: "/login", userId: "owner", desktop: true })).toEqual({ action: "redirect", pathname: "/home" });
    expect(authNavigation({ pathname: "/settings", userId: null, desktop: true })).toEqual({
      action: "redirect",
      pathname: "/api/auth/desktop",
      params: { next: "/settings" },
    });
  });

  it("wires landing Login and Start using to real hrefs, and desktop boot opens /home", () => {
    const root = process.cwd();
    const landing = readFileSync(path.join(root, "components/marketing/landing.tsx"), "utf8");
    const page = readFileSync(path.join(root, "app/page.tsx"), "utf8");
    const main = readFileSync(path.join(root, "desktop/electron/main.js"), "utf8");
    expect(landing).toContain("href={loginHref}");
    expect(landing).toContain("href={startHref}");
    expect(landing).toContain('loginHref = "/login"');
    expect(landing).toContain('startHref = "/signup"');
    expect(landing).not.toMatch(/asChild>\s*<Link href="\/login"/);
    expect(page).toContain('loginHref={intoApp ? "/home" : "/login"}');
    expect(page).toContain('startHref={intoApp ? "/home" : "/signup"}');
    expect(main).toMatch(/loadURL\(`\$\{appUrl\}\/home`\)/);
    expect(main).not.toMatch(/loadURL\(appUrl\)/);
  });
});
