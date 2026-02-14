import { NextRequest, NextResponse } from "next/server";
import { downloadFile } from "@/lib/dropbox/client";

export async function GET(request: NextRequest) {
  try {
    const userId = request.headers.get("x-user-id");
    if (!userId) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const path = request.nextUrl.searchParams.get("path");
    if (!path) {
      return NextResponse.json(
        { success: false, error: "path parameter required" },
        { status: 400 }
      );
    }

    const { content, metadata } = await downloadFile(userId, path);

    // For text-based files, return as text. For binary, return base64.
    const textExtensions = [
      ".txt", ".md", ".csv", ".json", ".xml", ".html", ".css",
      ".js", ".ts", ".py", ".rb", ".java", ".c", ".cpp", ".h",
      ".yml", ".yaml", ".toml", ".ini", ".cfg", ".log", ".sh",
    ];

    const ext = path.substring(path.lastIndexOf(".")).toLowerCase();
    const isText = textExtensions.includes(ext);

    return NextResponse.json({
      success: true,
      data: {
        content: isText ? content.toString("utf-8") : content.toString("base64"),
        encoding: isText ? "utf-8" : "base64",
        metadata,
      },
    });
  } catch (err) {
    console.error("File content error:", err);
    const message = err instanceof Error ? err.message : "Failed to get file content";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
