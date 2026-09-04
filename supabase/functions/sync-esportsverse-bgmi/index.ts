import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json" },
});

const errText = (e: unknown) => {
  if (e instanceof Error) return e.message;
  try { return JSON.stringify(e); } catch (_) { return String(e); }
};

async function authorized(req: Request) {
  const supplied = req.headers.get("x-cron-token") ?? "";
  if (!supplied) return false;
  const { data, error } = await supabase
    .from("internal_service_tokens")
    .select("token")
    .eq("name", "sync-esportsverse-bgmi")
    .maybeSingle();
  return !error && !!data?.token && supplied === data.token;
}

function assertAllowedUrl(value: unknown): URL {
  const url = new URL(String(value ?? ""));
  if (url.protocol !== "https:") throw new Error("Only HTTPS source URLs are allowed.");
  if (!["esportsverse.live", "www.esportsverse.live"].includes(url.hostname)) {
    throw new Error("Only esportsverse.live URLs are allowed.");
  }
  if (!url.pathname.startsWith("/tournaments/bgmi/")) {
    throw new Error("Source must be a BGMI tournament page.");
  }
  return url;
}

function extractBalancedArray(html: string, marker: string): string {
  const markerPos = html.indexOf(marker);
  if (markerPos < 0) throw new Error(`${marker} marker not found in source page.`);
  const start = html.indexOf("[", markerPos);
  if (start < 0) throw new Error(`${marker} array start not found.`);

  let depth = 0;
  for (let i = start; i < html.length; i++) {
    if (html[i] === "[") depth++;
    else if (html[i] === "]") {
      depth--;
      if (depth === 0) return html.slice(start, i + 1);
    }
  }
  throw new Error(`${marker} array end not found.`);
}

function parseEmbeddedArray(raw: string): any[] {
  const attempts = [
    raw,
    raw.replace(/\\+\"/g, '"'),
    raw.replace(/\\+\"/g, '"').replace(/\\\\/g, "\\"),
  ];
  let lastError = "";
  for (const candidate of attempts) {
    try {
      const parsed = JSON.parse(candidate);
      if (Array.isArray(parsed)) return parsed;
    } catch (e) {
      lastError = errText(e);
    }
  }
  throw new Error(`Unable to parse embedded player stats JSON: ${lastError}`);
}

function nullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(String(value).replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : null;
}

function survivalToSeconds(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const text = String(value).trim();
  if (/^\d+(?::\d{1,2}){1,2}$/.test(text)) {
    const parts = text.split(":").map(Number);
    if (parts.some((n) => !Number.isFinite(n))) return null;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  const n = Number(text);
  return Number.isFinite(n) ? Math.round(n * 60) : null;
}

function normalizeKeyPart(value: unknown) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function normalizePlayer(row: any) {
  const extra = row?.extra_data && typeof row.extra_data === "object" ? row.extra_data : {};
  const playerName = String(row?.player_name ?? row?.ign ?? "").trim();
  if (!playerName) return null;

  const teamName = row?.team_name == null ? null : String(row.team_name).trim() || null;
  const sourcePlayerKey = String(
    row?.player_id ?? row?.player_slug ?? `${normalizeKeyPart(teamName)}:${normalizeKeyPart(playerName)}`,
  );

  return {
    source_player_key: sourcePlayerKey,
    player_name: playerName,
    team_name: teamName,
    finishes: nullableNumber(extra.finishes ?? (row?.finishes !== 0 ? row?.finishes : null)),
    assists: null,
    damage: nullableNumber(extra.damage ?? (row?.damage !== 0 ? row?.damage : null)),
    knocks: nullableNumber(extra.knocks ?? row?.knocks),
    survival_seconds: survivalToSeconds(extra.avg_survival ?? row?.survival_time),
    placement: null,
    is_mvp: null,
    raw_stats: {
      provider_player_id: row?.player_id ?? null,
      provider_team_id: row?.team_id ?? null,
      player_slug: row?.player_slug ?? null,
      stats_type: row?.stats_type ?? null,
      extra_data: extra,
      top_level: {
        finishes: row?.finishes ?? null,
        damage: row?.damage ?? null,
        knocks: row?.knocks ?? null,
        survival_time: row?.survival_time ?? null,
        rating: row?.rating ?? null,
        points: row?.points ?? null,
      },
    },
  };
}

function completeness(row: any) {
  return ["finishes", "damage", "knocks", "survival_seconds"].reduce(
    (n, key) => n + (row[key] !== null && row[key] !== undefined ? 1 : 0),
    0,
  );
}

function dedupePlayers(rows: any[]) {
  const byKey = new Map<string, any>();
  for (const row of rows) {
    const previous = byKey.get(row.source_player_key);
    if (!previous) {
      byKey.set(row.source_player_key, {
        ...row,
        raw_stats: { ...row.raw_stats, duplicate_variants: [] },
      });
      continue;
    }

    const winner = completeness(row) > completeness(previous) ? row : previous;
    const loser = winner === row ? previous : row;
    byKey.set(row.source_player_key, {
      ...winner,
      raw_stats: {
        ...winner.raw_stats,
        duplicate_variants: [
          ...(previous.raw_stats?.duplicate_variants ?? []),
          loser.raw_stats,
        ],
      },
    });
  }
  return [...byKey.values()];
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method Not Allowed" }, 405);
  if (!(await authorized(req))) return json({ error: "Unauthorized" }, 401);

  try {
    const body = await req.json();
    const sourceUrl = assertAllowedUrl(body?.url);
    const scopeType = String(body?.scopeType ?? "").toUpperCase();
    if (!["MAP", "MATCH", "DAY", "STAGE", "TOURNAMENT"].includes(scopeType)) {
      return json({ error: "Invalid scopeType." }, 400);
    }

    const scopeKey = String(body?.scopeKey ?? "").trim();
    const tournamentName = String(body?.tournamentName ?? "").trim();
    if (!scopeKey || !tournamentName) {
      return json({ error: "scopeKey and tournamentName are required." }, 400);
    }

    const response = await fetch(sourceUrl, {
      headers: {
        "User-Agent": "AuctionVerse/1.0 (+server-side esports stats sync)",
        Accept: "text/html,application/xhtml+xml",
      },
    });
    if (!response.ok) throw new Error(`EsportsVerse HTTP ${response.status}`);

    const html = await response.text();
    const providerRows = parseEmbeddedArray(extractBalancedArray(html, "tournamentPlayerStats"));
    const rawNormalized = providerRows.map(normalizePlayer).filter(Boolean) as any[];
    const normalized = dedupePlayers(rawNormalized);
    if (!normalized.length) throw new Error("Player stats array contained no usable players.");

    const payloadHash = await sha256(JSON.stringify(normalized.map((r) => ({
      source_player_key: r.source_player_key,
      player_name: r.player_name,
      team_name: r.team_name,
      finishes: r.finishes,
      damage: r.damage,
      knocks: r.knocks,
      survival_seconds: r.survival_seconds,
    }))));

    const { data: existing, error: existingErr } = await supabase
      .from("esports_import_batches")
      .select("id,status,row_count,fetched_at")
      .eq("provider", "esportsverse")
      .eq("sport", "BGMI")
      .eq("scope_key", scopeKey)
      .eq("payload_hash", payloadHash)
      .maybeSingle();
    if (existingErr) throw existingErr;

    if (existing && existing.status !== "REJECTED") {
      return json({
        status: "success",
        provider: "esportsverse",
        duplicate: true,
        batchId: existing.id,
        rows: existing.row_count,
        batchStatus: existing.status,
      });
    }

    if (existing?.status === "REJECTED") {
      const { error: deleteErr } = await supabase
        .from("esports_import_batches")
        .delete()
        .eq("id", existing.id);
      if (deleteErr) throw deleteErr;
    }

    const { data: batch, error: batchErr } = await supabase
      .from("esports_import_batches")
      .insert({
        sport: "BGMI",
        provider: "esportsverse",
        tournament_name: tournamentName,
        stage_name: body?.stageName ? String(body.stageName) : null,
        day_name: body?.dayName ? String(body.dayName) : null,
        scope_type: scopeType,
        scope_key: scopeKey,
        source_url: sourceUrl.toString(),
        payload_hash: payloadHash,
        status: "RECEIVED",
        row_count: normalized.length,
        metadata: {
          parser: "tournamentPlayerStats-v2",
          provider_rows: providerRows.length,
          deduped_players: normalized.length,
        },
      })
      .select("id")
      .single();
    if (batchErr) throw batchErr;

    const { error: rowsErr } = await supabase
      .from("esports_player_snapshots")
      .insert(normalized.map((row) => ({ import_batch_id: batch.id, ...row })));

    if (rowsErr) {
      await supabase
        .from("esports_import_batches")
        .update({ status: "REJECTED", error_message: rowsErr.message })
        .eq("id", batch.id);
      throw rowsErr;
    }

    const { error: validateErr } = await supabase
      .from("esports_import_batches")
      .update({ status: "VALIDATED" })
      .eq("id", batch.id);
    if (validateErr) throw validateErr;

    return json({
      status: "success",
      provider: "esportsverse",
      duplicate: false,
      batchId: batch.id,
      providerRows: providerRows.length,
      rows: normalized.length,
      scopeType,
      sample: normalized.slice(0, 5).map((r) => ({
        player: r.player_name,
        team: r.team_name,
        finishes: r.finishes,
        damage: r.damage,
        knocks: r.knocks,
        survivalSeconds: r.survival_seconds,
      })),
    });
  } catch (e) {
    console.error(e);
    return json({
      error: "EsportsVerse BGMI sync failed",
      detail: errText(e),
    }, 500);
  }
});
