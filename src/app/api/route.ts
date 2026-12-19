import { NextResponse } from "next/server";

/** فحص حيوية للمراقبة وbalancers — بلا معلومات داخلية */
export async function GET() {
  return NextResponse.json({ ok: true, service: "tahfiz-platform" });
}