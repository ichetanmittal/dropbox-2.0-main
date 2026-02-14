import Anthropic from "@anthropic-ai/sdk";
import { DROPBOX_TOOLS } from "./tools";
import { listFiles, downloadFile } from "@/lib/dropbox/client";
import { atomicWrite } from "@/lib/versions/write";
import { revertToVersion } from "@/lib/versions/revert";
import { createServerClient } from "@/lib/supabase/server";

const SYSTEM_PROMPT = `You are an AI assistant for Dropbox 2.0, an AI-native file management system.

You can help users manage their Dropbox files by:
- Listing files and folders
- Reading file contents
- Editing files (which automatically creates version snapshots)
- Checking version history
- Reverting files to previous versions

IMPORTANT RULES:
1. Every file edit automatically creates a snapshot of the previous version before applying changes.
2. Always provide a clear change_summary when editing files so users understand what changed.
3. When editing, you must provide the COMPLETE new file content, not just the changes.
4. Be helpful and explain what you're doing as you work.
5. If a user asks you to undo or revert a change, use get_version_history first to find the right version, then use revert_file.

You have access to the user's Dropbox files. Be careful and accurate when editing.`;

interface AgentMessage {
  role: "user" | "assistant";
  content: string;
  toolUse?: { name: string; result: string }[];
}

interface AgentResponse {
  message: string;
  toolsUsed: { name: string; summary: string }[];
}

export async function runAgent(
  userId: string,
  chatSessionId: string,
  userMessage: string,
  conversationHistory: { role: "user" | "assistant"; content: string }[]
): Promise<AgentResponse> {
  const client = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY,
  });

  const messages: Anthropic.MessageParam[] = [
    ...conversationHistory.map((msg) => ({
      role: msg.role as "user" | "assistant",
      content: msg.content,
    })),
    { role: "user", content: userMessage },
  ];

  const toolsUsed: { name: string; summary: string }[] = [];
  let finalResponse = "";

  // Agentic loop — keep going until Claude stops calling tools
  let iteration = 0;
  const MAX_ITERATIONS = 10;

  while (iteration < MAX_ITERATIONS) {
    iteration++;

    const response = await client.messages.create({
      model: "claude-sonnet-4-5-20250929",
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      tools: DROPBOX_TOOLS,
      messages,
    });

    // Collect text and tool_use blocks
    const textParts: string[] = [];
    const toolCalls: Anthropic.ToolUseBlock[] = [];

    for (const block of response.content) {
      if (block.type === "text") {
        textParts.push(block.text);
      } else if (block.type === "tool_use") {
        toolCalls.push(block);
      }
    }

    // If no tool calls, we're done
    if (toolCalls.length === 0) {
      finalResponse = textParts.join("\n");
      break;
    }

    // Add assistant message with tool calls to conversation
    messages.push({ role: "assistant", content: response.content });

    // Execute each tool call
    const toolResults: Anthropic.ToolResultBlockParam[] = [];

    for (const toolCall of toolCalls) {
      const result = await executeTool(
        toolCall.name,
        toolCall.input as Record<string, string>,
        userId,
        chatSessionId
      );

      toolsUsed.push({
        name: toolCall.name,
        summary: getToolSummary(toolCall.name, toolCall.input as Record<string, string>),
      });

      toolResults.push({
        type: "tool_result",
        tool_use_id: toolCall.id,
        content: typeof result === "string" ? result : JSON.stringify(result),
      });
    }

    // Add tool results to conversation
    messages.push({ role: "user", content: toolResults });

    // If Claude also returned text with tool calls, save it
    if (textParts.length > 0) {
      finalResponse = textParts.join("\n");
    }

    // If stop reason was "end_turn", break (Claude might have text + tool_use but be done)
    if (response.stop_reason === "end_turn") {
      break;
    }
  }

  // If we exited the loop without final text, get one more response
  if (!finalResponse) {
    const lastResponse = await client.messages.create({
      model: "claude-sonnet-4-5-20250929",
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      tools: DROPBOX_TOOLS,
      messages,
    });

    for (const block of lastResponse.content) {
      if (block.type === "text") {
        finalResponse += block.text;
      }
    }
  }

  return {
    message: finalResponse || "Done!",
    toolsUsed,
  };
}

async function executeTool(
  name: string,
  input: Record<string, string>,
  userId: string,
  chatSessionId: string
): Promise<unknown> {
  try {
    switch (name) {
      case "list_files": {
        const files = await listFiles(userId, input.path || "");
        return files.map((f) => ({
          name: f.name,
          type: f.tag,
          path: f.path_display,
          size: f.size,
          modified: f.server_modified,
        }));
      }

      case "read_file": {
        const { content } = await downloadFile(userId, input.path);
        const text = content.toString("utf-8");
        // Truncate very large files
        if (text.length > 50000) {
          return text.substring(0, 50000) + "\n\n[... truncated, file too large to show completely]";
        }
        return text;
      }

      case "edit_file": {
        const result = await atomicWrite({
          userId,
          dropboxPath: input.path,
          newContent: Buffer.from(input.content, "utf-8"),
          changeSummary: input.change_summary || "AI edit",
          actor: "ai_agent",
          actionType: "ai_edit",
          chatSessionId,
          aiReasoning: input.change_summary,
        });
        return {
          success: true,
          message: `File edited successfully. Version ${result.versionId} created with snapshot.`,
          versionId: result.versionId,
          fileId: result.fileId,
        };
      }

      case "get_version_history": {
        const supabase = createServerClient();
        const { data: file } = await supabase
          .from("files")
          .select("id")
          .eq("user_id", userId)
          .eq("dropbox_path", input.path)
          .single();

        if (!file) return { versions: [], message: "No version history for this file" };

        const { data: versions } = await supabase
          .from("versions")
          .select("id, version_number, action_type, change_summary, actor, ai_reasoning, created_at, approval_state")
          .eq("file_id", file.id)
          .order("created_at", { ascending: false })
          .limit(20);

        return versions || [];
      }

      case "revert_file": {
        const result = await revertToVersion(userId, input.version_id);
        return {
          success: true,
          message: `File reverted successfully. New version created.`,
          ...result,
        };
      }

      default:
        return { error: `Unknown tool: ${name}` };
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Tool execution failed";
    return { error: message };
  }
}

function getToolSummary(name: string, input: Record<string, string>): string {
  switch (name) {
    case "list_files":
      return `Listed files in ${input.path || "/"}`;
    case "read_file":
      return `Read ${input.path}`;
    case "edit_file":
      return `Edited ${input.path}: ${input.change_summary || ""}`;
    case "get_version_history":
      return `Checked history of ${input.path}`;
    case "revert_file":
      return `Reverted to version ${input.version_id?.substring(0, 8)}...`;
    default:
      return name;
  }
}
