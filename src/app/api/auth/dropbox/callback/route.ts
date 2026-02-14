import { NextRequest, NextResponse } from "next/server";
import { exchangeCodeForTokens, getDropboxAccount } from "@/lib/dropbox/auth";
import { createServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const error = searchParams.get("error");

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  // User denied access
  if (error) {
    return NextResponse.redirect(`${appUrl}?error=access_denied`);
  }

  if (!code) {
    return NextResponse.redirect(`${appUrl}?error=no_code`);
  }

  try {
    // Exchange authorization code for tokens
    const tokens = await exchangeCodeForTokens(code);

    // Get user's Dropbox account info
    const account = await getDropboxAccount(tokens.access_token);

    const supabase = createServerClient();

    const expiresAt = new Date(
      Date.now() + tokens.expires_in * 1000
    ).toISOString();

    // Upsert user — create if new, update tokens if existing
    const { data: user, error: dbError } = await supabase
      .from("users")
      .upsert(
        {
          email: account.email,
          display_name: account.display_name,
          dropbox_access_token: tokens.access_token,
          dropbox_refresh_token: tokens.refresh_token,
          dropbox_token_expires_at: expiresAt,
        },
        { onConflict: "email" }
      )
      .select("id")
      .single();

    if (dbError) {
      console.error("DB error during user upsert:", dbError);
      return NextResponse.redirect(`${appUrl}?error=db_error`);
    }

    // Redirect back to app with user ID
    // In production, use httpOnly cookies or JWT instead
    return NextResponse.redirect(
      `${appUrl}?user_id=${user.id}&state=${state}`
    );
  } catch (err) {
    console.error("OAuth callback error:", err);
    return NextResponse.redirect(`${appUrl}?error=auth_failed`);
  }
}
