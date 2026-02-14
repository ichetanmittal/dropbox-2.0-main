import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const userId = request.headers.get("x-user-id");
    if (!userId) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const { id } = await params;
    const supabase = createServerClient();

    const { data: version, error } = await supabase
      .from("versions")
      .select("*, files(*)")
      .eq("id", id)
      .single();

    if (error || !version) {
      return NextResponse.json(
        { success: false, error: "Version not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, data: version });
  } catch (err) {
    console.error("Get version error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to get version" },
      { status: 500 }
    );
  }
}
