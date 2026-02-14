import { NextRequest, NextResponse } from "next/server";
import { atomicWrite } from "@/lib/versions/write";

export async function POST(request: NextRequest) {
  try {
    const userId = request.headers.get("x-user-id");
    if (!userId) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const {
      path,
      content,
      change_summary,
      actor = "user",
      action_type = "user_edit",
      chat_session_id,
      ai_reasoning,
      related_file_ids,
    } = body;

    if (!path || !content) {
      return NextResponse.json(
        { success: false, error: "path and content are required" },
        { status: 400 }
      );
    }

    const newContent = Buffer.from(content, "utf-8");

    const result = await atomicWrite({
      userId,
      dropboxPath: path,
      newContent,
      changeSummary: change_summary || "File updated",
      actor,
      actionType: action_type,
      chatSessionId: chat_session_id,
      aiReasoning: ai_reasoning,
      relatedFileIds: related_file_ids,
    });

    return NextResponse.json({ success: true, data: result });
  } catch (err) {
    console.error("Write error:", err);
    const message = err instanceof Error ? err.message : "Write failed";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
