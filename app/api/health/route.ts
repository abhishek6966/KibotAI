import { NextResponse } from "next/server";
import { brand } from "@/lib/brand";

export function GET() {
  return NextResponse.json({ ok: true, name: brand.name });
}
