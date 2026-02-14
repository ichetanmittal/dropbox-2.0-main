import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { runAgent } from "@/lib/ai/agent";

export async function POST(request: NextRequest) {
  try {
    const userId = request.headers.get("x-user-id");
    if (!userId) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const { session_id, message } = await request.json();

    if (!session_id || !message) {
      return NextResponse.json(
        { success: false, error: "session_id and message required" },
        { status: 400 }
      );
    }

    const supabase = createServerClient();

    // Save user message
    await supabase.from("chat_messages").insert({
      session_id,
      role: "user",
      content: message,
    });

    // Get conversation history for context
    const { data: history } = await supabase
      .from("chat_messages")
      .select("role, content")
      .eq("session_id", session_id)
      .order("created_at", { ascending: true })
      .limit(30);

    // Build conversation (exclude the message we just inserted — it's the current one)
    const previousMessages = (history || []).slice(0, -1).map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    }));

    // Run the AI agent
    const response = await runAgent(
      userId,
      session_id,
      message,
      previousMessages
    );

    // Save assistant response
    await supabase.from("chat_messages").insert({
      session_id,
      role: "assistant",
      content: response.message,
      tool_calls: response.toolsUsed.length > 0 ? response.toolsUsed : null,
    });

    // Update session message count and title if first message
    const { data: session } = await supabase
      .from("chat_sessions")
      .select("message_count, title")
      .eq("id", session_id)
      .single();

    const updates: Record<string, unknown> = {
      message_count: (session?.message_count || 0) + 2,
    };

    // Auto-title from first message
    if (session?.title === "New Chat") {
      updates.title = message.length > 50
        ? message.substring(0, 50) + "..."
        : message;
    }

    await supabase
      .from("chat_sessions")
      .update(updates)
      .eq("id", session_id);

    return NextResponse.json({
      success: true,
      data: {
        message: response.message,
        tools_used: response.toolsUsed,
      },
    });
  } catch (err) {
    console.error("Chat send error:", err);
    const message = err instanceof Error ? err.message : "Chat failed";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
