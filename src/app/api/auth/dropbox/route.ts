import { NextResponse } from "next/server";
import { getDropboxAuthUrl } from "@/lib/dropbox/auth";
import crypto from "crypto";

export async function GET() {
  // Generate a random state parameter to prevent CSRF
  const state = crypto.randomBytes(16).toString("hex");

  const authUrl = getDropboxAuthUrl(state);

  // Return the URL and state — frontend will redirect and store state
  return NextResponse.json({
    success: true,
    data: { url: authUrl, state },
  });
}
