// supabase/functions/sync-football-stats/index.ts
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const RAPIDAPI_KEY = Deno.env.get("RAPIDAPI_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);

serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  if (!RAPIDAPI_KEY || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return new Response("Missing secrets", { status: 500 });
  }

  try {
    const { fixtureIds } = await req.json();
    
    if (!fixtureIds || !Array.isArray(fixtureIds) || fixtureIds.length === 0 || fixtureIds.length > 20) {
      return new Response("Invalid fixtureIds (1-20 IDs)", { status: 400 });
    }

    const ids = fixtureIds.join("-");
    const url = `https://api-football-v1.p.rapidapi.com/v3/fixtures?ids=${ids}&lineups=true&players=true&statistics=true`;

    const response = await fetch(url, {
      headers: {
        "X-RapidAPI-Key": RAPIDAPI_KEY,
        "X-RapidAPI-Host": "api-football-v1.p.rapidapi.com",
      },
    });

    const data = await response.json();

    return new Response(JSON.stringify({
      httpStatus: response.status,
      contentType: response.headers.get("content-type"),
      apiResponse: data
    }), {
      status: 200,
      headers: {
        "Content-Type": "application/json"
      }
    });
    
    let fixturesProcessed = 0;
    let playersProcessed = 0;
    let statsRowsUpserted = 0;

    for (const fixture of fixtures) {
      // 1. Upsert Competition
      const { data: comp, error: compErr } = await supabase.from('football_competitions').upsert({
        external_api_id: fixture.league.id.toString(),
        name: fixture.league.name
      }, { onConflict: 'external_api_id' }).select('id').single();
      if (compErr) throw compErr;

      // 2. Upsert Teams (Home/Away)
      const teams = [fixture.teams.home, fixture.teams.away];
      const teamMap: Record<number, string> = {};
      for (const team of teams) {
        const { data: dbTeam, error: teamErr } = await supabase.from('football_teams').upsert({
          external_api_id: team.id.toString(),
          competition_id: comp.id,
          name: team.name
        }, { onConflict: 'external_api_id' }).select('id').single();
        if (teamErr) throw teamErr;
        teamMap[team.id] = dbTeam.id;
      }

      // 3. Upsert Match
      const { data: match, error: matchErr } = await supabase.from('football_matches').upsert({
        external_api_id: fixture.fixture.id.toString(),
        competition_id: comp.id,
        home_team_id: teamMap[fixture.teams.home.id],
        away_team_id: teamMap[fixture.teams.away.id],
        match_date: fixture.fixture.date,
        status: fixture.fixture.status.long
      }, { onConflict: 'external_api_id' }).select('id').single();
      if (matchErr) throw matchErr;

      fixturesProcessed++;

      // 4. Upsert Players & Stats
      for (const team of fixture.players) {
        for (const playerObj of team.players) {
          const { data: player, error: playerErr } = await supabase.from('football_players').upsert({
            external_api_id: playerObj.player.id.toString(),
            team_id: teamMap[team.team.id],
            name: playerObj.player.name
          }, { onConflict: 'external_api_id' }).select('id').single();
          if (playerErr) throw playerErr;
          playersProcessed++;

          // Stats Mapping
          const stats = playerObj.statistics[0];
          if (stats) {
            const tackles = stats.tackles.total || 0;
            const interceptions = stats.tackles.interceptions || 0;
            const blocks = stats.tackles.blocks || 0;
            const clearances = stats.tackles.clearances || 0;
            const defensiveActions = tackles + interceptions + blocks + clearances;

            await supabase.from('football_match_stats').upsert({
              match_id: match.id,
              player_id: player.id,
              minutes_played: stats.games.minutes || 0,
              goals: stats.goals.total || 0,
              assists: stats.goals.assists || 0,
              clean_sheet: (stats.games.minutes || 0) >= 60 && (stats.goals.conceded || 0) === 0,
              saves: stats.goals.saves || 0,
              penalty_saves: stats.penalty.saved || 0,
              penalty_misses: stats.penalty.missed || 0,
              yellow_cards: stats.cards.yellow || 0,
              red_cards: stats.cards.red || 0,
              own_goals: stats.goals.owngoals || 0,
              defensive_actions: defensiveActions,
              // Provider Limitation: Recoveries unsupported by API-Football
              recoveries: 0, 
              conceded_goals: stats.goals.conceded || 0,
              raw_api_data: playerObj
            }, { onConflict: 'match_id,player_id' });
            statsRowsUpserted++;
          }
        }
      }
    }

    console.log(`Sync complete: ${fixturesProcessed} fixtures, ${playersProcessed} players, ${statsRowsUpserted} stats rows processed.`);
    
    return new Response(JSON.stringify({ status: "success", fixturesProcessed, playersProcessed, statsRowsUpserted }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error syncing football stats:", error);
    return new Response("Internal Server Error", { status: 500 });
  }
});
