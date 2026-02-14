import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  try {
    const { user_id } = await request.json();

    if (!user_id) {
      return NextResponse.json(
        { success: false, error: "user_id required" },
        { status: 400 }
      );
    }

    // Clear Dropbox tokens from database
    const supabase = createServerClient();
    await supabase
      .from("users")
      .update({
        dropbox_access_token: null,
        dropbox_refresh_token: null,
        dropbox_token_expires_at: null,
      })
      .eq("id", user_id);

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Logout error:", err);
    return NextResponse.json(
      { success: false, error: "Logout failed" },
      { status: 500 }
    );
  }
}
