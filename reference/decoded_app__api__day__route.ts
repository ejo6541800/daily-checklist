import { NextResponse } from "next/server";
import { setDayChecks } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      date?: string;
      checked?: boolean;
    };

    if (!body.date || typeof body.checked !== "boolean") {
      return NextResponse.json({ error: "缺少日期資料" }, { status: 400 });
    }

    return NextResponse.json(setDayChecks(body.date, body.checked));
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "無法儲存這天的打卡" }, { status: 400 });
  }
}
