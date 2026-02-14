import { NextRequest, NextResponse } from "next/server";
import { listFiles } from "@/lib/dropbox/client";

export async function GET(request: NextRequest) {
  try {
    const userId = request.headers.get("x-user-id");
    if (!userId) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const path = request.nextUrl.searchParams.get("path") || "";

    const files = await listFiles(userId, path);

    return NextResponse.json({ success: true, data: files });
  } catch (err) {
    console.error("List files error:", err);
    const message = err instanceof Error ? err.message : "Failed to list files";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
