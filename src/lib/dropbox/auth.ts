import { dropboxFetch } from "./fetch";

const DROPBOX_AUTH_URL = "https://www.dropbox.com/oauth2/authorize";
const DROPBOX_TOKEN_URL = "https://api.dropboxapi.com/oauth2/token";

export function getDropboxAuthUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.DROPBOX_CLIENT_ID!,
    redirect_uri: process.env.DROPBOX_REDIRECT_URI!,
    response_type: "code",
    token_access_type: "offline",
    state,
  });

  return `${DROPBOX_AUTH_URL}?${params.toString()}`;
}

export async function exchangeCodeForTokens(code: string) {
  const response = await dropboxFetch(DROPBOX_TOKEN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      code,
      grant_type: "authorization_code",
      client_id: process.env.DROPBOX_CLIENT_ID!,
      client_secret: process.env.DROPBOX_CLIENT_SECRET!,
      redirect_uri: process.env.DROPBOX_REDIRECT_URI!,
    }).toString(),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Dropbox token exchange failed: ${error}`);
  }

  const data = await response.json();

  return {
    access_token: data.access_token as string,
    refresh_token: data.refresh_token as string,
    expires_in: data.expires_in as number,
    account_id: data.account_id as string,
  };
}

export async function refreshAccessToken(refreshToken: string) {
  const response = await dropboxFetch(DROPBOX_TOKEN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: process.env.DROPBOX_CLIENT_ID!,
      client_secret: process.env.DROPBOX_CLIENT_SECRET!,
    }).toString(),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Dropbox token refresh failed: ${error}`);
  }

  const data = await response.json();

  return {
    access_token: data.access_token as string,
    expires_in: data.expires_in as number,
  };
}

export async function getDropboxAccount(accessToken: string) {
  const response = await dropboxFetch(
    "https://api.dropboxapi.com/2/users/get_current_account",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!response.ok) {
    throw new Error("Failed to get Dropbox account info");
  }

  const data = await response.json();

  return {
    account_id: data.account_id as string,
    email: data.email as string,
    display_name: data.name?.display_name as string,
  };
}
