import { createServerClient } from "@/lib/supabase/server";
import { downloadFile, uploadFile } from "@/lib/dropbox/client";
import { uploadSnapshot } from "./snapshot";

interface WriteOptions {
  userId: string;
  dropboxPath: string;
  newContent: Buffer;
  changeSummary: string;
  actor: "ai_agent" | "user";
  actionType: "ai_edit" | "user_edit" | "create";
  chatSessionId?: string;
  aiReasoning?: string;
  relatedFileIds?: string[];
}

interface WriteResult {
  fileId: string;
  versionId: string;
  dropboxRevAfter: string;
}

/**
 * Atomic write pipeline:
 * 1. Download current file from Dropbox (if exists)
 * 2. Upload pre-edit snapshot to Supabase Storage
 * 3. Insert version row
 * 4. Upload new content to Dropbox
 * 5. Finalize version row
 */
export async function atomicWrite(opts: WriteOptions): Promise<WriteResult> {
  const supabase = createServerClient();

  // Step 1: Get or create file record
  let fileRecord = await getOrCreateFile(supabase, opts.userId, opts.dropboxPath);

  // Step 2: Get next version number
  const { count } = await supabase
    .from("versions")
    .select("*", { count: "exact", head: true })
    .eq("file_id", fileRecord.id);

  const versionNumber = (count || 0) + 1;

  let snapshotKey: string | null = null;
  let snapshotSize: number | null = null;
  let revBefore: string | null = null;

  // Step 3: Try to download current file from Dropbox (for snapshot)
  let existingContent: Buffer | null = null;

  try {
    const { content: currentContent, metadata } = await downloadFile(
      opts.userId,
      opts.dropboxPath
    );
    existingContent = currentContent;
    revBefore = metadata.rev || null;
  } catch {
    // File doesn't exist on Dropbox yet — that's fine, it's a new file
    existingContent = null;
  }

  const versionId = crypto.randomUUID();

  // Step 4: If file exists, snapshot the CURRENT (pre-edit) version
  if (existingContent) {
    snapshotKey = await uploadSnapshot(
      opts.userId,
      fileRecord.id,
      versionId,
      existingContent
    );
    snapshotSize = existingContent.length;
  }

  // Step 5: Insert version row
  const { data: version, error: versionError } = await supabase
    .from("versions")
    .insert({
      id: versionId,
      file_id: fileRecord.id,
      user_id: opts.userId,
      version_number: versionNumber,
      snapshot_storage_key: snapshotKey,
      snapshot_size_bytes: snapshotSize,
      dropbox_rev_before: revBefore,
      action_type: existingContent ? opts.actionType : "create",
      change_summary: opts.changeSummary,
      actor: opts.actor,
      chat_session_id: opts.chatSessionId || null,
      ai_reasoning: opts.aiReasoning || null,
      related_file_ids: opts.relatedFileIds || null,
      approval_state: "pending",
    })
    .select("id")
    .single();

  if (versionError) {
    throw new Error(`Version insert failed: ${versionError.message}`);
  }

  // Step 6: Upload new content to Dropbox
  const uploadResult = await uploadFile(
    opts.userId,
    opts.dropboxPath,
    opts.newContent
  );

  const revAfter = uploadResult.rev || null;

  // Step 7: Update version with final revision
  await supabase
    .from("versions")
    .update({ dropbox_rev_after: revAfter })
    .eq("id", version.id);

  // Step 8: Update file record
  await supabase
    .from("files")
    .update({
      latest_dropbox_rev: revAfter,
      file_size_bytes: opts.newContent.length,
      updated_at: new Date().toISOString(),
    })
    .eq("id", fileRecord.id);

  return {
    fileId: fileRecord.id,
    versionId: version.id,
    dropboxRevAfter: revAfter || "",
  };
}

async function getOrCreateFile(
  supabase: ReturnType<typeof createServerClient>,
  userId: string,
  dropboxPath: string
) {
  // Check if file already tracked
  const { data: existing } = await supabase
    .from("files")
    .select("*")
    .eq("user_id", userId)
    .eq("dropbox_path", dropboxPath)
    .single();

  if (existing) return existing;

  // Create new file record
  const fileName = dropboxPath.split("/").pop() || dropboxPath;
  const ext = fileName.includes(".")
    ? fileName.split(".").pop()?.toLowerCase()
    : null;

  const { data: newFile, error } = await supabase
    .from("files")
    .insert({
      user_id: userId,
      dropbox_path: dropboxPath,
      file_name: fileName,
      file_type: ext,
    })
    .select("*")
    .single();

  if (error) {
    throw new Error(`File record creation failed: ${error.message}`);
  }

  return newFile;
}
