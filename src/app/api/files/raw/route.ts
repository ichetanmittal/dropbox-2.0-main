import { NextRequest, NextResponse } from "next/server";
import { downloadFile } from "@/lib/dropbox/client";

// Returns raw file bytes with correct content-type (for iframe/img embedding)
export async function GET(request: NextRequest) {
  try {
    const userId = request.nextUrl.searchParams.get("user_id");
    if (!userId) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const path = request.nextUrl.searchParams.get("path");
    if (!path) {
      return NextResponse.json({ error: "path required" }, { status: 400 });
    }

    const { content } = await downloadFile(userId, path);

    const ext = path.substring(path.lastIndexOf(".")).toLowerCase();
    const mimeMap: Record<string, string> = {
      ".pdf": "application/pdf",
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".gif": "image/gif",
      ".svg": "image/svg+xml",
      ".webp": "image/webp",
      ".txt": "text/plain",
      ".md": "text/plain",
      ".csv": "text/csv",
      ".json": "application/json",
      ".html": "text/html",
      ".css": "text/css",
      ".js": "text/javascript",
      ".ts": "text/plain",
      ".py": "text/plain",
      ".xml": "text/xml",
      ".mp4": "video/mp4",
      ".mp3": "audio/mpeg",
    };

    const contentType = mimeMap[ext] || "application/octet-stream";

    return new NextResponse(new Uint8Array(content), {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `inline; filename="${path.split("/").pop()}"`,
      },
    });
  } catch (err) {
    console.error("Raw file error:", err);
    return NextResponse.json({ error: "Failed to fetch file" }, { status: 500 });
  }
}
