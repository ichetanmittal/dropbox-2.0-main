import { createServerClient } from "@/lib/supabase/server";
import { uploadFile } from "@/lib/dropbox/client";
import { downloadSnapshot, uploadSnapshot } from "./snapshot";

interface RevertResult {
  newVersionId: string;
  revertedToVersionId: string;
}

/**
 * Revert a file to a previous version:
 * 1. Download the target version's snapshot from Storage
 * 2. Snapshot the CURRENT file first (so revert is also reversible)
 * 3. Upload the old snapshot content to Dropbox (overwrite)
 * 4. Create a new version row with action_type='revert'
 */
export async function revertToVersion(
  userId: string,
  targetVersionId: string
): Promise<RevertResult> {
  const supabase = createServerClient();

  // Get the target version
  const { data: targetVersion, error: tvError } = await supabase
    .from("versions")
    .select("*, files(*)")
    .eq("id", targetVersionId)
    .single();

  if (tvError || !targetVersion) {
    throw new Error("Target version not found");
  }

  if (!targetVersion.snapshot_storage_key) {
    throw new Error("Target version has no snapshot to revert to");
  }

  const fileId = targetVersion.file_id;
  const dropboxPath = targetVersion.files.dropbox_path;

  // Download the old snapshot
  const oldContent = await downloadSnapshot(targetVersion.snapshot_storage_key);

  // Get current version count for numbering
  const { count } = await supabase
    .from("versions")
    .select("*", { count: "exact", head: true })
    .eq("file_id", fileId);

  const newVersionNumber = (count || 0) + 1;
  const newVersionId = crypto.randomUUID();

  // Snapshot current file before reverting (so revert is reversible)
  let currentSnapshotKey: string | null = null;
  try {
    const { downloadFile: dlFile } = await import("@/lib/dropbox/client");
    const { content: currentContent, metadata } = await dlFile(userId, dropboxPath);
    currentSnapshotKey = await uploadSnapshot(
      userId,
      fileId,
      newVersionId,
      currentContent
    );
  } catch {
    // If current file doesn't exist, skip snapshot
  }

  // Upload old content to Dropbox (overwrite current)
  const uploadResult = await uploadFile(userId, dropboxPath, oldContent);

  // Create revert version row
  const { error: insertError } = await supabase
    .from("versions")
    .insert({
      id: newVersionId,
      file_id: fileId,
      user_id: userId,
      version_number: newVersionNumber,
      snapshot_storage_key: currentSnapshotKey,
      snapshot_size_bytes: currentSnapshotKey ? oldContent.length : null,
      dropbox_rev_after: uploadResult.rev || null,
      action_type: "revert",
      change_summary: `Reverted to version #${targetVersion.version_number}`,
      actor: "user",
      approval_state: "pending",
    });

  if (insertError) {
    throw new Error(`Revert version insert failed: ${insertError.message}`);
  }

  // Update file record
  await supabase
    .from("files")
    .update({
      latest_dropbox_rev: uploadResult.rev || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", fileId);

  return {
    newVersionId,
    revertedToVersionId: targetVersionId,
  };
}
