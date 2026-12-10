export const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/;

export const normalizeUsername = (value: string | null | undefined) =>
  (value ?? "").trim().toLowerCase();
