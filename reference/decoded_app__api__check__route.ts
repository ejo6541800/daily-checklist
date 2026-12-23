import { NextResponse } from "next/server";
import { setTaskCheck } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      date?: string;
      taskId?: string;
      checked?: boolean;
    };

    if (!body.date || !body.taskId || typeof body.checked !== "boolean") {
      return NextResponse.json({ error: "缺少打卡資料" }, { status: 400 });
    }

    return NextResponse.json(setTaskCheck(body.date, body.taskId, body.checked));
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "無法儲存打卡" }, { status: 400 });
  }
}
