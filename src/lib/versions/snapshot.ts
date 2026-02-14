import { createServerClient } from "@/lib/supabase/server";

const BUCKET = "snapshots";

/**
 * Upload a file snapshot to Supabase Storage.
 * Key pattern: {user_id}/{file_id}/{version_id}.bin
 */
export async function uploadSnapshot(
  userId: string,
  fileId: string,
  versionId: string,
  content: Buffer
): Promise<string> {
  const supabase = createServerClient();
  const key = `${userId}/${fileId}/${versionId}.bin`;

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(key, new Uint8Array(content), {
      contentType: "application/octet-stream",
      upsert: false,
    });

  if (error) {
    throw new Error(`Snapshot upload failed: ${error.message}`);
  }

  return key;
}

/**
 * Download a snapshot from Supabase Storage.
 */
export async function downloadSnapshot(
  storageKey: string
): Promise<Buffer> {
  const supabase = createServerClient();

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .download(storageKey);

  if (error || !data) {
    throw new Error(`Snapshot download failed: ${error?.message}`);
  }

  const arrayBuffer = await data.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

/**
 * Delete a snapshot from Supabase Storage.
 */
export async function deleteSnapshot(storageKey: string): Promise<void> {
  const supabase = createServerClient();

  const { error } = await supabase.storage
    .from(BUCKET)
    .remove([storageKey]);

  if (error) {
    throw new Error(`Snapshot delete failed: ${error.message}`);
  }
}
