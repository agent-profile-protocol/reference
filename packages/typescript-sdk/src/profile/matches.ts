/**
 * `matches` — selects which connection(s) a profile document applies to.
 *
 * Source of truth: spec/01-matching.md
 *
 * A document's `matches` is EITHER a single matcher block OR a list of blocks.
 * Within a block every present field must match (AND); across a list a
 * connection matches if it satisfies ANY block (OR). An omitted field is a
 * wildcard. `name` is literal equality; `version` is an npm SemVer range;
 * `type` defaults to `mcp`.
 *
 * This SDK fronts exactly ONE upstream per wrapped connection. The profile
 * may still carry many documents; we evaluate each document's `matches`
 * against the connection's identity and keep the ones that bind. Documents
 * with no `matches` bind unconditionally.
 */

import { satisfies, valid, validRange } from "semver";
import { z } from "zod";

/** A single matcher block. Every present field must match (AND). */
export const MatcherBlockSchema = z.object({
  /** Connection name as advertised by the host. Literal equality; no globbing. */
  name: z.string().optional(),
  /** Transport type; defaults to `mcp` (the only v1 value). */
  type: z.string().optional(),
  /** npm SemVer range matched against the connection's reported version. */
  version: z.string().optional(),
});
export type MatcherBlock = z.infer<typeof MatcherBlockSchema>;

/** `matches:` is a single block or a list of blocks (OR across the list). */
export const MatchesSchema = z
  .union([MatcherBlockSchema, z.array(MatcherBlockSchema)])
  .optional();
export type Matches = z.infer<typeof MatchesSchema>;

/** The identity of the connection a wrapped upstream presents. */
export interface ConnectionIdentity {
  /** From the upstream's `serverInfo.name` (or a `name` override). */
  name?: string;
  type: string; // defaults to "mcp"
  /**
   * From the upstream's `serverInfo.version` (or a `version` override). An
   * opaque, server-defined string — NOT required to be SemVer. It is tested
   * against a profile's `matches.version` SemVer *range*; a non-SemVer value
   * only matches the `*` / omitted form.
   */
  version?: string;
}

function blockMatches(block: MatcherBlock, conn: ConnectionIdentity): boolean {
  // name — literal equality. A block that names a connection only matches that name.
  if (block.name !== undefined && block.name !== conn.name) return false;

  // type — defaults to "mcp" on both sides.
  const wantType = block.type ?? "mcp";
  if (wantType !== conn.type) return false;

  // version — SemVer range. "*" / omitted is any (incl. unversioned connections).
  if (block.version !== undefined && block.version !== "*") {
    // A connection with no reported version only matches the wildcard form.
    if (!conn.version) return false;
    const range = validRange(block.version);
    if (range === null) {
      throw new Error(`Invalid SemVer range in matches.version: "${block.version}"`);
    }
    // Tolerate connections reporting a loose version (e.g. "0.1").
    const coerced = valid(conn.version) ?? valid(`${conn.version}.0`) ?? valid(`${conn.version}.0.0`);
    if (!coerced || !satisfies(coerced, range, { includePrerelease: true })) return false;
  }

  return true;
}

/**
 * True when a document's `matches` binds to `conn`. An omitted `matches`
 * (undefined) binds unconditionally — the document applies to every connection.
 */
export function matchesConnection(matches: Matches, conn: ConnectionIdentity): boolean {
  if (matches === undefined) return true;
  const blocks = Array.isArray(matches) ? matches : [matches];
  if (blocks.length === 0) return true;
  return blocks.some((b) => blockMatches(b, conn));
}
