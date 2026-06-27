import type { AuthHeaderProvider, AuthHeaders, OAuthTokenProfile } from "../Domain/AuthProvider";

export class OAuthBearerAuthProvider implements AuthHeaderProvider<OAuthTokenProfile> {
  constructor(private readonly now: () => Date = () => new Date()) {}

  resolveHeaders(profile: OAuthTokenProfile): AuthHeaders {
    if (!profile.accessToken.trim()) {
      throw new Error("OAuth access token is required.");
    }

    if (profile.expiresAt && new Date(profile.expiresAt).getTime() <= this.now().getTime()) {
      throw new Error("OAuth token is expired.");
    }

    return {
      Authorization: `Bearer ${profile.accessToken}`
    };
  }
}
