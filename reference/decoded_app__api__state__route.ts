import { NextResponse } from "next/server";
import { readState } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(readState());
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "無法讀取打卡紀錄" }, { status: 500 });
  }
}
