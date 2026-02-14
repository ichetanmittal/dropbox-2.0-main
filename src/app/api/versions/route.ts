import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  try {
    const userId = request.headers.get("x-user-id");
    if (!userId) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const fileId = request.nextUrl.searchParams.get("file_id");
    const dropboxPath = request.nextUrl.searchParams.get("path");

    if (!fileId && !dropboxPath) {
      return NextResponse.json(
        { success: false, error: "file_id or path required" },
        { status: 400 }
      );
    }

    const supabase = createServerClient();

    // If path provided, look up file_id first
    let resolvedFileId = fileId;
    if (!resolvedFileId && dropboxPath) {
      const { data: file } = await supabase
        .from("files")
        .select("id")
        .eq("user_id", userId)
        .eq("dropbox_path", dropboxPath)
        .single();

      if (!file) {
        return NextResponse.json({
          success: true,
          data: [], // No versions yet
        });
      }
      resolvedFileId = file.id;
    }

    const { data: versions, error } = await supabase
      .from("versions")
      .select("*")
      .eq("file_id", resolvedFileId)
      .order("created_at", { ascending: false });

    if (error) {
      throw new Error(error.message);
    }

    return NextResponse.json({ success: true, data: versions });
  } catch (err) {
    console.error("List versions error:", err);
    const message = err instanceof Error ? err.message : "Failed to list versions";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
