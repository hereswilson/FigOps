export interface AuthHeaders {
  readonly Authorization: string;
}

export interface OAuthTokenProfile {
  readonly accessToken: string;
  readonly expiresAt?: string;
}

export interface AuthHeaderProvider<TProfile> {
  resolveHeaders(profile: TProfile): AuthHeaders;
}
