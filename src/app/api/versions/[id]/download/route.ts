import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { downloadSnapshot } from "@/lib/versions/snapshot";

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
      .select("snapshot_storage_key, files(file_name)")
      .eq("id", id)
      .single();

    if (error || !version || !version.snapshot_storage_key) {
      return NextResponse.json(
        { success: false, error: "Snapshot not found" },
        { status: 404 }
      );
    }

    const content = await downloadSnapshot(version.snapshot_storage_key);
    const files = version.files as unknown as { file_name: string } | null;
    const fileName = files?.file_name || "snapshot";

    return new NextResponse(new Uint8Array(content), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${fileName}"`,
      },
    });
  } catch (err) {
    console.error("Download snapshot error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to download snapshot" },
      { status: 500 }
    );
  }
}
