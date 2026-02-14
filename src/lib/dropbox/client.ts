import { createServerClient } from "@/lib/supabase/server";
import { refreshAccessToken } from "./auth";
import { dropboxFetch } from "./fetch";

interface DropboxEntry {
  ".tag": "file" | "folder" | "deleted";
  id: string;
  name: string;
  path_lower: string;
  path_display: string;
  size?: number;
  rev?: string;
  server_modified?: string;
  client_modified?: string;
}

// Get a valid access token for a user, refreshing if needed
async function getValidToken(userId: string): Promise<string> {
  const supabase = createServerClient();

  const { data: user, error } = await supabase
    .from("users")
    .select(
      "dropbox_access_token, dropbox_refresh_token, dropbox_token_expires_at"
    )
    .eq("id", userId)
    .single();

  if (error || !user) {
    throw new Error("User not found");
  }

  if (!user.dropbox_access_token || !user.dropbox_refresh_token) {
    throw new Error("User not connected to Dropbox");
  }

  // Check if token is expired (with 5 min buffer)
  const expiresAt = new Date(user.dropbox_token_expires_at || 0);
  const now = new Date();
  const bufferMs = 5 * 60 * 1000;

  if (expiresAt.getTime() - bufferMs > now.getTime()) {
    return user.dropbox_access_token;
  }

  // Token expired — refresh it
  const refreshed = await refreshAccessToken(user.dropbox_refresh_token);

  const newExpiresAt = new Date(
    Date.now() + refreshed.expires_in * 1000
  ).toISOString();

  await supabase
    .from("users")
    .update({
      dropbox_access_token: refreshed.access_token,
      dropbox_token_expires_at: newExpiresAt,
    })
    .eq("id", userId);

  return refreshed.access_token;
}

// List files and folders in a Dropbox path
export async function listFiles(userId: string, path: string = "") {
  const token = await getValidToken(userId);

  const response = await dropboxFetch(
    "https://api.dropboxapi.com/2/files/list_folder",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        path: path || "",
        include_media_info: false,
        include_deleted: false,
        include_has_explicit_shared_members: false,
      }),
    }
  );

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Dropbox list_folder failed: ${err}`);
  }

  const data = await response.json();

  return (data.entries as DropboxEntry[]).map((entry) => ({
    tag: entry[".tag"],
    id: entry.id,
    name: entry.name,
    path_lower: entry.path_lower,
    path_display: entry.path_display,
    size: entry.size,
    rev: entry.rev,
    server_modified: entry.server_modified,
    client_modified: entry.client_modified,
  }));
}

// Download a file's content from Dropbox
export async function downloadFile(
  userId: string,
  path: string
): Promise<{ content: Buffer; metadata: DropboxEntry }> {
  const token = await getValidToken(userId);

  const response = await dropboxFetch(
    "https://content.dropboxapi.com/2/files/download",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Dropbox-API-Arg": JSON.stringify({ path }),
      },
    }
  );

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Dropbox download failed: ${err}`);
  }

  const metadataHeader = response.headers.get("dropbox-api-result");
  const metadata = metadataHeader ? JSON.parse(metadataHeader) : {};

  const arrayBuffer = await response.arrayBuffer();
  const content = Buffer.from(arrayBuffer);

  return { content, metadata };
}

// Upload / overwrite a file on Dropbox
export async function uploadFile(
  userId: string,
  path: string,
  content: Buffer
): Promise<DropboxEntry> {
  const token = await getValidToken(userId);

  const response = await dropboxFetch(
    "https://content.dropboxapi.com/2/files/upload",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/octet-stream",
        "Dropbox-API-Arg": JSON.stringify({
          path,
          mode: "overwrite",
          autorename: false,
          mute: false,
        }),
      },
      body: new Uint8Array(content),
    }
  );

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Dropbox upload failed: ${err}`);
  }

  return response.json();
}

// Get metadata for a file
export async function getFileMetadata(
  userId: string,
  path: string
): Promise<DropboxEntry> {
  const token = await getValidToken(userId);

  const response = await dropboxFetch(
    "https://api.dropboxapi.com/2/files/get_metadata",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        path,
        include_media_info: false,
      }),
    }
  );

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Dropbox get_metadata failed: ${err}`);
  }

  return response.json();
}
