import { NextResponse } from "next/server";
import { brand } from "@/lib/brand";
import { isHosted } from "@/lib/runtime/hosted";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ ok: true, name: brand.name, hosted: isHosted() });
}
