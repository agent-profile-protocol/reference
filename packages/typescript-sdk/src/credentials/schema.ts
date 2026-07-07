/**
 * Zod schema for the Agent Profile Protocol `credentials` block.
 *
 * Source of truth: spec/05-credentials.md
 *
 * `credentials:` declares a persistence STRATEGY — where a connection's
 * credential blob lives — not an auth flow. This SDK parses, validates, and
 * logs the strategy (with `{name}` interpolation against the connection name);
 * it does not run OAuth dances or write tokens.
 *
 * Composition rule (enforced in ../profile/loadProfile.ts): at most one
 * `credentials:` block may bind to a given connection across all documents.
 */

import { z } from "zod";

/** `kind: file` — persist as a single file on the host filesystem. */
export const FileCredentialsSchema = z.object({
  kind: z.literal("file"),
  /** Absolute path; `~` expansion and `{name}` interpolation allowed. */
  path: z.string().min(1),
  format: z.enum(["json", "yaml"]).default("json"),
  /** POSIX file permissions; advisory. Default 0600. */
  mode: z.number().int().default(0o600),
});
export type FileCredentials = z.infer<typeof FileCredentialsSchema>;

/** `kind: authz-api` — delegate persistence to a Civic-AuthZ-shaped service. */
export const AuthzApiCredentialsSchema = z.object({
  kind: z.literal("authz-api"),
  baseUrl: z.string().url(),
  /** Identifier sent to AuthZ; defaults to the connection name. */
  serverId: z.string().optional(),
});
export type AuthzApiCredentials = z.infer<typeof AuthzApiCredentialsSchema>;

export const CredentialsSchema = z.discriminatedUnion("kind", [
  FileCredentialsSchema,
  AuthzApiCredentialsSchema,
]);
export type Credentials = z.infer<typeof CredentialsSchema>;

/** Interpolate `{name}` in a file-credentials path against the connection name. */
export function resolveCredentialsPath(path: string, connectionName: string | undefined): string {
  return path.replace(/\{name\}/g, connectionName ?? "default");
}
