import { createClient } from "@supabase/supabase-js";
import { generateTeamBlurbs } from "./generateBlurbs";
import { generateMatchupRecaps } from "./generateRecaps";
import { saveWeeklyStats, getHotColdPlayers } from "./hotCold";
import { getClaudeRosterScores } from "./scoreRosters";
import { getNewsBrief } from "./newsBrief";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const LEAGUE_ID = "1330820695583625216";
const CURRENT_WEEK = 12;
const IS_OFFSEASON = false;

const MANAGER_NICKNAMES: Record<string, string> = {
  "chrishorton10": "Commish",
  "BCregg": "Cregg",
  "ScubaSteve0709": "Scuba Steve",
  "kmyers": "Kyle",
  "Sher2Lose": "Sherlock",
  "Broth22": "Brothers",
  "shazman123": "Shaz",
  "ctracewell": "Tracewell",
  "GrimaceHugeSack": "Grimace",
  "Bdug14": "Dlugos",
  "SamHuman12": "Sam",
  "Gillilig": "Gill"
};

async function safeJson(url: string) {
  try {
    const res = await fetch(url, { cache: "no-store" });
    return await res.json();
  } catch (e) {
    return [];
  }
}

async function getLeagueData() {
  const [rosters, users, matchups, nextMatchups, tx1, tx2] = await Promise.all([
    safeJson(`https://api.sleeper.app/v1/league/${LEAGUE_ID}/rosters`),
    safeJson(`https://api.sleeper.app/v1/league/${LEAGUE_ID}/users`),
    safeJson(`https://api.sleeper.app/v1/league/${LEAGUE_ID}/matchups/${CURRENT_WEEK}`),
    safeJson(`https://api.sleeper.app/v1/league/${LEAGUE_ID}/matchups/${CURRENT_WEEK + 1}`),
    safeJson(`https://api.sleeper.app/v1/league/${LEAGUE_ID}/transactions/${CURRENT_WEEK - 1}`),
    safeJson(`https://api.sleeper.app/v1/league/${LEAGUE_ID}/transactions/${CURRENT_WEEK}`)
  ]);

  const transactions = [
    ...(Array.isArray(tx1) ? tx1 : []),
    ...(Array.isArray(tx2) ? tx2 : [])
  ];

  return { rosters, users, matchups, nextMatchups, transactions };
}

export default async function Home() {
  const { rosters, users, matchups, nextMatchups, transactions } = await getLeagueData();

  const userMap: Record<string, any> = {};
  users.forEach((user: any) => {
    userMap[user.user_id] = {
      name: user.metadata?.team_name || user.display_name,
      username: user.display_name,
      avatar: user.avatar
    };
  });

  let allPlayers: Record<string, any> = {};
  let weekProjections: Record<string, any> = {};
  let weekStats: Record<string, any> = {};

  try {
    const [playersRes, projectionsRes, statsRes] = await Promise.all([
      fetch("https://api.sleeper.app/v1/players/nfl", { cache: "no-store" }),
      fetch(`https://api.sleeper.app/v1/projections/nfl/regular/2026/${CURRENT_WEEK}`, { cache: "no-store" }),
      IS_OFFSEASON ? Promise.resolve(null) : fetch(`https://api.sleeper.app/v1/stats/nfl/regular/2026/${CURRENT_WEEK}`, { cache: "no-store" })
    ]);
    allPlayers = await playersRes.json();
    weekProjections = await projectionsRes.json();
    if (statsRes) weekStats = await statsRes.json();
  } catch (e) {
    console.log("Could not fetch player data", e);
  }

  const nick = (username: string) => MANAGER_NICKNAMES[username] || username;

  // roster_id -> nickname, used for transactions and matchups
  const rosterNickById: Record<number, string> = {};
  rosters.forEach((roster: any) => {
    const u = userMap[roster.owner_id];
    if (u) rosterNickById[roster.roster_id] = nick(u.username);
  });

  // Each roster's matchup entry for the week: who actually started and what everyone scored
  const matchupByRoster: Record<number, any> = {};
  matchups.forEach((m: any) => {
    matchupByRoster[m.roster_id] = m;
  });

  const rosterInjuries: Record<string, any[]> = {};
  const rosterPlayers: Record<string, string[]> = {};
  const rosterScores: Record<string, number> = {};
  const rosterTeamData: any[] = [];
  const teamActualPts: Record<string, number> = {};
  const notableNames = new Set<string>();

  rosters.forEach((roster: any) => {
    const user = userMap[roster.owner_id];
    if (!user) return;

    const myMatchup = matchupByRoster[roster.roster_id];
    const weekStarterList: string[] = (myMatchup?.starters || roster.starters || []) as string[];
    const weekStarterIds = new Set<string>(weekStarterList);
    const weekPoints: Record<string, number> = myMatchup?.players_points || {};

    const getActual = (id: string) => {
      if (weekPoints[id] !== undefined) return weekPoints[id] as number;
      return weekStats[id]?.pts_ppr as number | undefined;
    };

    const actualStarters = weekStarterList.map((id: string) => {
      const player = allPlayers[id];
      const pts = weekProjections[id]?.pts_ppr || 0;
      const actual = getActual(id);
      if (!player) return { player_id: id, full_name: id, position: "DST", pts_ppr: pts, actual_pts: actual };
      return { ...player, player_id: id, pts_ppr: pts, actual_pts: actual };
    });

    const projectedPts = actualStarters.reduce((sum: number, p: any) => sum + (p.pts_ppr || 0), 0);
    const actualPts = actualStarters.reduce((sum: number, p: any) => sum + (p.actual_pts || 0), 0);
    teamActualPts[user.username] = actualPts;

    const taxiIds = new Set((roster.taxi || []) as string[]);
    const reserveIds = new Set((roster.reserve || []) as string[]);

    const eligible = (roster.players || [])
      .filter((id: string) => !taxiIds.has(id) && !reserveIds.has(id))
      .map((id: string) => {
        const player = allPlayers[id];
        return {
          ...player,
          player_id: id,
          pts_ppr: weekProjections[id]?.pts_ppr || 0,
          actual_pts: getActual(id)
        };
      })
      .filter((p: any) => p && p.full_name && ["QB", "RB", "WR", "TE"].includes(p.position));

    const startersSorted = eligible
      .filter((p: any) => weekStarterIds.has(p.player_id))
      .sort((a: any, b: any) => (b.actual_pts || 0) - (a.actual_pts || 0));
    const othersSorted = eligible
      .filter((p: any) => !weekStarterIds.has(p.player_id))
      .sort((a: any, b: any) => b.pts_ppr - a.pts_ppr)
      .slice(0, 8);

    // IR players were previously dropped entirely. Include them and tag them.
    const irPlayers = (roster.reserve || [])
      .map((id: string) => ({ ...allPlayers[id], player_id: id }))
      .filter((p: any) => p && p.full_name && ["QB", "RB", "WR", "TE"].includes(p.position));

    const benchScore = othersSorted.reduce((sum: number, p: any) => sum + (p.pts_ppr || 0), 0);
    const lineupScore = (projectedPts * 0.75) + (benchScore * 0.25);
    rosterScores[user.username] = lineupScore;

    const injuryDetail = (p: any) => {
      const note = [p.injury_body_part, p.injury_notes].filter(Boolean).join(" - ");
      return note ? ` (${note})` : "";
    };

    const formatPlayerForBlurb = (p: any, started: boolean) => {
      const status = started ? "started this week" : "did not start this week";
      const proj = p.pts_ppr > 0 ? ` | projected ${p.pts_ppr.toFixed(1)}` : "";
      const actual = p.actual_pts !== undefined ? ` | scored ${p.actual_pts.toFixed(1)}` : "";
      const injury = p.injury_status && ["Out", "IR", "Doubtful", "Questionable"].includes(p.injury_status)
        ? ` | CURRENT injury status: ${p.injury_status}${injuryDetail(p)}`
        : "";
      return `${p.full_name} (${p.position}, ${p.team || "FA"}) | ${status}${proj}${actual}${injury}`;
    };

    const formatIR = (p: any) =>
      `${p.full_name} (${p.position}, ${p.team || "FA"}) | ON INJURED RESERVE (out)${injuryDetail(p)}`;

    rosterPlayers[user.username] = [
      ...startersSorted.map((p: any) => formatPlayerForBlurb(p, true)),
      ...othersSorted.map((p: any) => formatPlayerForBlurb(p, false)),
      ...irPlayers.map((p: any) => formatIR(p))
    ];

    [...startersSorted, ...othersSorted.slice(0, 4), ...irPlayers].forEach((p: any) => {
      if (p.full_name) notableNames.add(`${p.full_name} (${p.team || "FA"})`);
    });

    const injured = (roster.players || [])
      .filter((id: string) => !taxiIds.has(id) && !reserveIds.has(id))
      .map((id: string) => allPlayers[id])
      .filter((p: any) => p && p.injury_status && ["Out", "IR", "Doubtful", "Questionable"].includes(p.injury_status))
      .map((p: any) => `${p.full_name} (${p.injury_status}${injuryDetail(p)})`);
    if (injured.length > 0) rosterInjuries[user.username] = injured;

    rosterTeamData.push({
      username: user.username,
      teamName: user.name || user.username,
      nickname: nick(user.username),
      starters: startersSorted.map((p: any) => formatPlayerForBlurb(p, true)),
      bench: othersSorted.map((p: any) => formatPlayerForBlurb(p, false)),
      projectedPts,
      actualPts
    });
  });

  let claudeScores: Record<string, number> = {};
  try {
    const { data: cachedScores } = await supabase
      .from("roster_scores_cache")
      .select("*")
      .eq("week", CURRENT_WEEK)
      .eq("is_offseason", IS_OFFSEASON)
      .limit(1);

    if (cachedScores && cachedScores.length > 0) {
      claudeScores = JSON.parse(cachedScores[0].scores);
    } else {
      const scores = await getClaudeRosterScores(rosterTeamData);
      rosterTeamData.forEach((team, index) => {
        claudeScores[team.username] = scores[index] || 5;
      });
      await supabase.from("roster_scores_cache").insert([{
        week: CURRENT_WEEK,
        is_offseason: IS_OFFSEASON,
        scores: JSON.stringify(claudeScores)
      }]);
    }
  } catch (e) {
    console.log("Could not get Claude scores", e);
  }

  const rankings = rosters
    .map((roster: any) => {
      const user = userMap[roster.owner_id];
      const username = user?.username || "Unknown";
      const wins = roster.settings.wins || 0;
      const losses = roster.settings.losses || 0;
      const points = (roster.settings.fpts || 0) + ((roster.settings.fpts_decimal || 0) / 100);
      const rosterScore = rosterScores[username] || 0;
      const claudeScore = claudeScores[username] || 5;
      const actualPts = teamActualPts[username] || 0;

      const championBonus = username === "Broth22" ? 15 : 0;
      const finalScore = IS_OFFSEASON
        ? (rosterScore * 0.7) + (claudeScore * 10 * 0.3)
        : (points * 0.15) + (wins * 20 * 0.55) + (rosterScore * 0.2) + (claudeScore * 10 * 0.1) + championBonus;

      return {
        teamName: user?.name || "Unknown",
        username,
        avatar: user?.avatar,
        wins,
        losses,
        points,
        powerScore: finalScore,
        actualPts
      };
    })
    .sort((a: any, b: any) => b.powerScore - a.powerScore);

  // Last week's ranks (read first so blurbs can talk about movement)
  let lastWeekRanks: Record<string, number> = {};
  if (!IS_OFFSEASON) {
    const { data: lastWeekData } = await supabase
      .from("ranking_history")
      .select("*")
      .eq("week", CURRENT_WEEK - 1);

    if (lastWeekData) {
      lastWeekData.forEach((r: any) => {
        lastWeekRanks[r.username] = r.rank;
      });
    }

    const { data: thisWeekExists } = await supabase
      .from("ranking_history")
      .select("id")
      .eq("week", CURRENT_WEEK)
      .limit(1);

    if (!thisWeekExists || thisWeekExists.length === 0) {
      const rows = rankings.map((team: any, index: number) => ({
        week: CURRENT_WEEK,
        username: team.username,
        rank: index + 1
      }));
      await supabase.from("ranking_history").insert(rows);
    }
  }

  // Next week's opponents
  const nextOppByUser: Record<string, string> = {};
  const nextByMatchup: Record<string, any[]> = {};
  (Array.isArray(nextMatchups) ? nextMatchups : []).forEach((m: any) => {
    if (m.matchup_id === null || m.matchup_id === undefined) return;
    if (!nextByMatchup[m.matchup_id]) nextByMatchup[m.matchup_id] = [];
    nextByMatchup[m.matchup_id].push(m);
  });
  Object.values(nextByMatchup).forEach((pair: any[]) => {
    if (pair.length !== 2) return;
    const rA = rosters.find((r: any) => r.roster_id === pair[0].roster_id);
    const rB = rosters.find((r: any) => r.roster_id === pair[1].roster_id);
    const uA = userMap[rA?.owner_id];
    const uB = userMap[rB?.owner_id];
    if (!uA || !uB) return;
    nextOppByUser[uA.username] = `${nick(uB.username)} (${rB.settings.wins || 0}-${rB.settings.losses || 0})`;
    nextOppByUser[uB.username] = `${nick(uA.username)} (${rA.settings.wins || 0}-${rA.settings.losses || 0})`;
  });

  const rankingsWithContext = rankings.map((t: any, index: number) => {
    const prev = lastWeekRanks[t.username];
    const movementText = !prev
      ? "no prior ranking"
      : prev > index + 1
        ? `up ${prev - (index + 1)} spots (was #${prev})`
        : prev < index + 1
          ? `down ${(index + 1) - prev} spots (was #${prev})`
          : `unchanged at #${prev}`;
    return { ...t, movementText, nextOpp: nextOppByUser[t.username] || "unknown" };
  });

  const standingsText = [...rankings]
    .sort((a: any, b: any) => (b.wins - a.wins) || (b.points - a.points))
    .map((t: any, i: number) => `${i + 1}. ${nick(t.username)} ${t.wins}-${t.losses} (${t.points.toFixed(1)} pts)`)
    .join("\n");

  // Format league transactions (trades, waivers, drops)
  const playerName = (id: string) => allPlayers[id]?.full_name || id;
  const transactionLines: string[] = [];
  transactions
    .filter((t: any) => t.status === "complete")
    .sort((a: any, b: any) => (b.created || 0) - (a.created || 0))
    .slice(0, 30)
    .forEach((t: any) => {
      const date = t.created ? new Date(t.created).toLocaleDateString() : "";
      if (t.type === "trade") {
        const gets: Record<number, string[]> = {};
        Object.entries(t.adds || {}).forEach(([pid, rid]: any) => {
          if (!gets[rid]) gets[rid] = [];
          gets[rid].push(playerName(pid));
        });
        (t.draft_picks || []).forEach((pk: any) => {
          const rid = pk.owner_id;
          if (!gets[rid]) gets[rid] = [];
          gets[rid].push(`${pk.season} round ${pk.round} pick`);
        });
        const parts = Object.entries(gets).map(
          ([rid, items]) => `${rosterNickById[Number(rid)] || "someone"} got ${items.join(", ")}`
        );
        if (parts.length > 0) transactionLines.push(`TRADE (${date}): ${parts.join(" | ")}`);
      } else {
        const adds = Object.keys(t.adds || {});
        const drops = Object.keys(t.drops || {});
        const rid = (t.roster_ids || [])[0];
        const who = rosterNickById[rid] || "someone";
        if (adds.length > 0) {
          transactionLines.push(`${who} ${t.type === "waiver" ? "claimed" : "added"} ${adds.map(playerName).join(", ")} (${date})${drops.length > 0 ? `, dropped ${drops.map(playerName).join(", ")}` : ""}`);
        } else if (drops.length > 0) {
          transactionLines.push(`${who} dropped ${drops.map(playerName).join(", ")} (${date})`);
        }
      }
    });
  const transactionsText = transactionLines.join("\n");

  // Past blurbs (last 3 weeks), weekly notes
  let lastWeekBlurbs: string[] = [];
  try {
    const { data: recentBlurbData } = await supabase
      .from("blurbs_cache")
      .select("blurbs, week")
      .eq("is_offseason", false)
      .in("week", [CURRENT_WEEK - 1, CURRENT_WEEK - 2, CURRENT_WEEK - 3])
      .order("week", { ascending: false });
    if (recentBlurbData && recentBlurbData.length > 0) {
      recentBlurbData.forEach((row: any) => {
        const parsed = JSON.parse(row.blurbs);
        lastWeekBlurbs = [...lastWeekBlurbs, ...parsed];
      });
    }
  } catch (e) {
    console.log("Could not fetch recent blurbs", e);
  }

  let weeklyNotes = "";
  try {
    const { data: notesData } = await supabase
      .from("weekly_notes")
      .select("notes")
      .eq("week", CURRENT_WEEK)
      .limit(1);
    if (notesData && notesData.length > 0) {
      weeklyNotes = notesData[0].notes;
    }
  } catch (e) {
    console.log("Could not fetch weekly notes", e);
  }

  let blurbs: string[] = [];
  const { data: cachedBlurbs } = await supabase
    .from("blurbs_cache")
    .select("*")
    .eq("week", CURRENT_WEEK)
    .eq("is_offseason", IS_OFFSEASON)
    .order("created_at", { ascending: false })
    .limit(1);

  if (cachedBlurbs && cachedBlurbs.length > 0) {
    blurbs = JSON.parse(cachedBlurbs[0].blurbs);
  } else {
    // News brief: researched once per week and saved so you can read or edit it in Supabase
    let newsBrief = "";
    try {
      const { data: briefData } = await supabase
        .from("news_briefs")
        .select("brief")
        .eq("week", CURRENT_WEEK)
        .limit(1);
      if (briefData && briefData.length > 0) {
        newsBrief = briefData[0].brief;
      } else {
        newsBrief = await getNewsBrief(Array.from(notableNames), transactionsText, CURRENT_WEEK);
        if (newsBrief) {
          await supabase.from("news_briefs").insert([{ week: CURRENT_WEEK, brief: newsBrief }]);
        }
      }
    } catch (e) {
      console.log("News brief step failed", e);
    }

    blurbs = await generateTeamBlurbs(
      rankingsWithContext,
      IS_OFFSEASON,
      CURRENT_WEEK,
      rosterInjuries,
      rosterPlayers,
      weeklyNotes,
      lastWeekBlurbs,
      { newsBrief, transactions: transactionsText, standings: standingsText }
    );
    const allFailed = blurbs.every((b: string) => b === "Blurb unavailable.");
    if (!allFailed) {
      await supabase.from("blurbs_cache").insert([{
        week: CURRENT_WEEK,
        is_offseason: IS_OFFSEASON,
        blurbs: JSON.stringify(blurbs)
      }]);
    }
  }

  const matchupMap: Record<string, any[]> = {};
  matchups.forEach((m: any) => {
    if (!matchupMap[m.matchup_id]) matchupMap[m.matchup_id] = [];
    matchupMap[m.matchup_id].push(m);
  });

  const games = Object.values(matchupMap).map((pair: any[]) => {
    const rosterA = rosters.find((r: any) => r.roster_id === pair[0]?.roster_id);
    const rosterB = rosters.find((r: any) => r.roster_id === pair[1]?.roster_id);
    const userA = userMap[rosterA?.owner_id];
    const userB = userMap[rosterB?.owner_id];
    const ptsA = pair[0]?.points || 0;
    const ptsB = pair[1]?.points || 0;

    const getTopPerformers = (matchupEntry: any) => {
      if (!matchupEntry?.players_points) return [];
      const starterSet = new Set<string>(matchupEntry.starters || []);
      return Object.entries(matchupEntry.players_points)
        .filter(([id]: any) => starterSet.has(id))
        .map(([id, pts]: any) => {
          const player = allPlayers[id];
          return { name: player?.full_name || id, pts: pts as number };
        })
        .filter(p => p.pts > 0)
        .sort((a, b) => b.pts - a.pts)
        .slice(0, 4)
        .map(p => `${p.name} (${p.pts.toFixed(1)})`);
    };

    const winnerEntry = ptsA > ptsB ? pair[0] : pair[1];
    const loserEntry = ptsA > ptsB ? pair[1] : pair[0];

    return {
      matchup_id: pair[0]?.matchup_id,
      teamA: userA?.name || "Unknown",
      teamB: userB?.name || "Unknown",
      managerA: userA?.username || "Unknown",
      managerB: userB?.username || "Unknown",
      avatarA: userA?.avatar,
      avatarB: userB?.avatar,
      ptsA,
      ptsB,
      winnerPlayers: getTopPerformers(winnerEntry),
      loserPlayers: getTopPerformers(loserEntry),
    };
  });

  let recaps: string[] = [];
  if (!IS_OFFSEASON) {
    const { data: cachedRecaps } = await supabase
      .from("matchup_recaps")
      .select("*")
      .eq("week", CURRENT_WEEK)
      .order("matchup_id", { ascending: true });

    if (cachedRecaps && cachedRecaps.length === games.length) {
      recaps = cachedRecaps.map((r: any) => r.recap);
    } else {
      recaps = await generateMatchupRecaps(games, CURRENT_WEEK);
      await Promise.all(
        recaps.map((recap: string, i: number) =>
          supabase.from("matchup_recaps").insert([{
            week: CURRENT_WEEK,
            matchup_id: games[i].matchup_id,
            recap
          }])
        )
      );
    }
  }

  let hotColdData = { hot: [] as any[], cold: [] as any[] };
  if (!IS_OFFSEASON && CURRENT_WEEK >= 3) {
    try {
      await saveWeeklyStats(supabase, CURRENT_WEEK, matchups, allPlayers, weekStats);
      hotColdData = await getHotColdPlayers(supabase, CURRENT_WEEK);
    } catch (e) {
      console.log("Could not fetch week stats", e);
    }
  }

  return (
    <div className="min-h-screen bg-[#080808] text-white" style={{fontFamily: "'Inter', system-ui, sans-serif"}}>

      <nav className="border-b border-white/[0.06] px-4 py-4 sticky top-0 bg-[#080808]/95 backdrop-blur-md z-10">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-emerald-500 text-black font-black text-xs tracking-tight">
              CDL
            </div>
            <div className="flex flex-col">
              <span className="text-white font-semibold text-sm tracking-tight leading-none">Chiraq Dynasty</span>
              <span className="text-white/30 text-[10px] tracking-widest uppercase leading-none mt-0.5">League</span>
            </div>
          </div>
          <span className="text-[10px] text-white/20 tracking-widest uppercase">2026–27</span>
        </div>
      </nav>

      <div className="border-b border-white/[0.06] px-4 py-8">
        <div className="max-w-4xl mx-auto">
          <p className="text-[10px] tracking-widest uppercase text-emerald-500/70 mb-2">
            {IS_OFFSEASON ? "Offseason Edition" : `Week ${CURRENT_WEEK} Recap`}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-white">League Hub</h1>
          <p className="text-white/40 text-sm mt-1">
            {IS_OFFSEASON ? "Season hasn't started yet." : `Everything you need to know from week ${CURRENT_WEEK}.`}
          </p>
        </div>
      </div>

      <main className="max-w-4xl mx-auto px-4 py-8 flex flex-col gap-12">

        <section>
          <div className="mb-6">
            <h2 className="text-3xl font-bold tracking-tight text-white">
              {IS_OFFSEASON ? "Preseason Power Rankings" : `Week ${CURRENT_WEEK} Power Rankings`}
            </h2>
            <p className="text-white/30 text-sm mt-1">
              {IS_OFFSEASON ? "2026-27 Season Preview" : `Updated after week ${CURRENT_WEEK} results`}
            </p>
          </div>
          <div className="rounded-2xl border border-white/[0.06] overflow-hidden">
            {rankings.map((team: any, index: number) => (
              <div
                key={index}
                className={`flex flex-col px-4 py-5 border-b border-white/[0.06] last:border-0 ${index === 0 ? 'bg-emerald-950/20' : ''}`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <span className="text-xl w-8 text-center font-bold">
                      {index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : <span className="text-white text-base font-bold">#{index + 1}</span>}
                    </span>
                    {team.avatar ? (
                      <img
                        src={`https://sleepercdn.com/avatars/thumbs/${team.avatar}`}
                        alt={team.username}
                        className="w-10 h-10 rounded-full object-cover ring-1 ring-white/20"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-white/10" />
                    )}
                    <div>
                      <p className="text-base font-semibold text-white leading-tight">{team.teamName}</p>
                      <p className="text-xs text-white/40 leading-tight mt-0.5">
                        @{team.username} · {team.wins}–{team.losses}
                        {!IS_OFFSEASON && team.points > 0 && ` · ${team.points.toFixed(1)} pts`}
                      </p>
                    </div>
                  </div>
                  {!IS_OFFSEASON && lastWeekRanks[team.username] && (
                    <span className={`text-sm font-mono ${
                      lastWeekRanks[team.username] > index + 1 ? 'text-emerald-400' :
                      lastWeekRanks[team.username] < index + 1 ? 'text-red-400' : 'text-white/20'
                    }`}>
                      {lastWeekRanks[team.username] > index + 1 ? `↑${lastWeekRanks[team.username] - (index + 1)}` :
                       lastWeekRanks[team.username] < index + 1 ? `↓${(index + 1) - lastWeekRanks[team.username]}` : '—'}
                    </span>
                  )}
                </div>
                {blurbs[index] && (
                  <p className="text-sm text-white/70 leading-relaxed">{blurbs[index]}</p>
                )}
              </div>
            ))}
          </div>
        </section>

        <section>
          <div className="mb-4">
            <h2 className="text-2xl font-bold tracking-tight text-white">
              {IS_OFFSEASON ? "Matchups" : `Week ${CURRENT_WEEK} Matchups`}
            </h2>
          </div>
          {IS_OFFSEASON ? (
            <div className="rounded-2xl border border-white/[0.06] px-5 py-8 text-center">
              <p className="text-white/30 text-sm">Matchup recaps will appear here after week 1.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {games.map((game: any, index: number) => (
                <div key={index} className="border border-white/[0.06] rounded-xl px-4 py-4">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      {game.avatarA ? (
                        <img src={`https://sleepercdn.com/avatars/thumbs/${game.avatarA}`} className="w-7 h-7 rounded-full flex-shrink-0" />
                      ) : (
                        <div className="w-7 h-7 rounded-full bg-white/10 flex-shrink-0" />
                      )}
                      <span className="text-sm font-medium text-white/80 truncate">{game.teamA}</span>
                      <span className={`text-base font-bold ml-auto ${game.ptsA > game.ptsB ? 'text-emerald-400' : 'text-white/50'}`}>
                        {game.ptsA.toFixed(2)}
                      </span>
                    </div>
                    <span className="text-xs text-white/20 font-mono px-2">vs</span>
                    <div className="flex items-center gap-2 flex-1 min-w-0 justify-end">
                      <span className={`text-base font-bold mr-auto ${game.ptsB > game.ptsA ? 'text-emerald-400' : 'text-white/50'}`}>
                        {game.ptsB.toFixed(2)}
                      </span>
                      <span className="text-sm font-medium text-white/80 truncate text-right">{game.teamB}</span>
                      {game.avatarB ? (
                        <img src={`https://sleepercdn.com/avatars/thumbs/${game.avatarB}`} className="w-7 h-7 rounded-full flex-shrink-0" />
                      ) : (
                        <div className="w-7 h-7 rounded-full bg-white/10 flex-shrink-0" />
                      )}
                    </div>
                  </div>
                  {recaps[index] && (
                    <p className="text-sm text-white/50 italic border-t border-white/[0.04] pt-3">
                      {recaps[index]}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section>
          <div className="mb-4">
            <h2 className="text-2xl font-bold tracking-tight text-white">Risers & Fallers</h2>
          </div>
          {IS_OFFSEASON || Object.keys(lastWeekRanks).length === 0 ? (
            <div className="rounded-2xl border border-white/[0.06] px-5 py-8 text-center">
              <p className="text-white/30 text-sm">Rankings movement will appear here after week 2.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div className="border border-white/[0.06] rounded-xl px-4 py-4">
                <p className="text-xs text-emerald-400/70 uppercase tracking-widest mb-3">Rising</p>
                <div className="flex flex-col gap-2">
                  {rankings
                    .map((team: any, index: number) => ({ ...team, currentRank: index + 1, movement: (lastWeekRanks[team.username] || 99) - (index + 1) }))
                    .filter((t: any) => t.movement > 0)
                    .sort((a: any, b: any) => b.movement - a.movement)
                    .slice(0, 3)
                    .map((t: any) => (
                      <div key={t.username} className="flex items-center justify-between">
                        <span className="text-sm text-white/70">{t.teamName}</span>
                        <span className="text-sm text-emerald-400 font-mono">↑{t.movement}</span>
                      </div>
                    ))}
                </div>
              </div>
              <div className="border border-white/[0.06] rounded-xl px-4 py-4">
                <p className="text-xs text-red-400/70 uppercase tracking-widest mb-3">Falling</p>
                <div className="flex flex-col gap-2">
                  {rankings
                    .map((team: any, index: number) => ({ ...team, currentRank: index + 1, movement: (lastWeekRanks[team.username] || 99) - (index + 1) }))
                    .filter((t: any) => t.movement < 0)
                    .sort((a: any, b: any) => a.movement - b.movement)
                    .slice(0, 3)
                    .map((t: any) => (
                      <div key={t.username} className="flex items-center justify-between">
                        <span className="text-sm text-white/70">{t.teamName}</span>
                        <span className="text-sm text-red-400 font-mono">↓{Math.abs(t.movement)}</span>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}
        </section>

        <section>
          <div className="mb-4">
            <h2 className="text-2xl font-bold tracking-tight text-white">Hot & Cold</h2>
          </div>
          {IS_OFFSEASON || CURRENT_WEEK < 3 ? (
            <div className="rounded-2xl border border-white/[0.06] px-5 py-8 text-center">
              <p className="text-white/30 text-sm">Hot & Cold players will appear here after week 3.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div className="border border-white/[0.06] rounded-xl px-4 py-4">
                <p className="text-xs text-emerald-400/70 uppercase tracking-widest mb-3">🔥 Hot</p>
                <div className="flex flex-col gap-3">
                  {hotColdData.hot.map((p: any, i: number) => (
                    <div key={i} className="flex items-center justify-between">
                      <div>
                        <p className="text-sm text-white/80 font-medium">{p.name}</p>
                        <p className="text-xs text-white/30">{p.position} · {p.avgActual.toFixed(1)} avg</p>
                      </div>
                      <span className="text-sm text-emerald-400 font-mono">+{p.avgDiff.toFixed(1)}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="border border-white/[0.06] rounded-xl px-4 py-4">
                <p className="text-xs text-red-400/70 uppercase tracking-widest mb-3">🥶 Cold</p>
                <div className="flex flex-col gap-3">
                  {hotColdData.cold.map((p: any, i: number) => (
                    <div key={i} className="flex items-center justify-between">
                      <div>
                        <p className="text-sm text-white/80 font-medium">{p.name}</p>
                        <p className="text-xs text-white/30">{p.position} · {p.avgActual.toFixed(1)} avg</p>
                      </div>
                      <span className="text-sm text-red-400 font-mono">{p.avgDiff.toFixed(1)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>

      </main>

      <footer className="border-t border-white/[0.04] px-4 py-6 mt-4">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex items-center justify-center w-5 h-5 rounded bg-emerald-500 text-black font-black text-[8px]">CDL</div>
            <span className="text-xs text-white/20">Chiraq Dynasty League</span>
          </div>
          <span className="text-xs text-white/15">Powered by Sleeper</span>
        </div>
      </footer>

    </div>
  );
}