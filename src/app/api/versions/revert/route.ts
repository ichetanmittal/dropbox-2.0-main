import { NextRequest, NextResponse } from "next/server";
import { revertToVersion } from "@/lib/versions/revert";

export async function POST(request: NextRequest) {
  try {
    const userId = request.headers.get("x-user-id");
    if (!userId) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const { version_id } = await request.json();

    if (!version_id) {
      return NextResponse.json(
        { success: false, error: "version_id required" },
        { status: 400 }
      );
    }

    const result = await revertToVersion(userId, version_id);

    return NextResponse.json({ success: true, data: result });
  } catch (err) {
    console.error("Revert error:", err);
    const message = err instanceof Error ? err.message : "Revert failed";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
