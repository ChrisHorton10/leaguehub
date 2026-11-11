const MANAGER_PERSONAS: Record<string, { nickname: string; context: string }> = {
  "chrishorton10": {
    nickname: "Commish",
    context: "Commissioner. Cowboys die-hard who has been promising a turnaround for 15 years. Loves to gamble."
  },
  "BCregg": {
    nickname: "Cregg",
    context: "Giants, Syracuse, Sabres and Yankees fan. Big hockey and video game guy. Got pushed out as manager of the league softball team's lineup. Loves to gamble. Nicknamed Germany in the league."
  },
  "ScubaSteve0709": {
    nickname: "Scuba Steve",
    context: "Bengals, Saints and Purdue fan. Recently engaged. Has always lived in Cincinnati, away from the group."
  },
  "kmyers": {
    nickname: "Kyle",
    context: "Browns and Nebraska fan. Hungarian and lets people know. Drives a Tesla. Historically a trade pinata. In golf he launches it but it never goes straight and he struggles with the wedge."
  },
  "Sher2Lose": {
    nickname: "Sherlock",
    context: "Bengals fan. Short. Has real money on Bengals outcomes. Deliberately tanking for the number one pick. Nicknamed France in the league."
  },
  "Broth22": {
    nickname: "Brothers",
    context: "Back to back league champion. Softball catcher/DH because of who he is, not his bat. Girlfriend is Gabby."
  },
  "shazman123": {
    nickname: "Shaz",
    context: "Lives in Milwaukee. Packers fan. The group has running jokes about him; only use one if it is genuinely fresh and light."
  },
  "ctracewell": {
    nickname: "Tracewell",
    context: "Browns and Ohio State fan. DJs on the side, lives in NYC. Deliberately tanking. Do not mention his girlfriend."
  },
  "GrimaceHugeSack": {
    nickname: "Grimace",
    context: "Packers and Michigan fan. Recently moved to Milwaukee for a new job."
  },
  "Bdug14": {
    nickname: "Dlugos",
    context: "Browns and Ohio State fan. League villain energy. 13-1 last year, lost in the semis. His brother helps run his team. Nicknamed Russia in the league."
  },
  "SamHuman12": {
    nickname: "Sam",
    context: "Bears fan who roots for every Clemson player in the NFL. Active trader."
  },
  "Gillilig": {
    nickname: "Gill",
    context: "Bears, Ohio State and Duke fan in Chicago, gets called a bandwagoner. Obsessed with Caleb Williams. Into sports cards and Rocket League. In golf the front nine is great and the back nine is a disaster."
  }
};

const ANGLES = [
  "A trade, waiver add, or drop this team made recently (use the TRANSACTIONS list). If none involve this team, use a roster move he should make.",
  "The injury or IR situation and what it does to this roster's outlook. Use injury notes and the news brief.",
  "Next week's matchup: preview it against the named opponent, pick a winner, and talk trash.",
  "Rank movement: why this team moved up, down, or stayed put, and whether the ranking is deserved.",
  "A bold hot take or prediction about one specific player on this roster. Commit to a side.",
  "A sit/start or lineup-management decision: who he got right or wrong, and who should be in his lineup.",
  "Luck: how his record compares to his points scored, and what that says about his schedule.",
  "A head-to-head comparison between this roster and another team ranked near him, using the other manager's nickname.",
  "A buy-low or sell-high recommendation on a specific player, using the news brief when possible.",
  "Where he sits in the playoff or draft-lottery race, using the standings. If he is deliberately tanking, talk about the tank race instead of his performance.",
  "The one player this team lives or dies by, and what happens to the season if that player goes down.",
  "The story of his season so far in one sharp metaphor, then where it goes from here."
];

const BANNED_JOKES = `
These bits are worn out. Do NOT use them in any form:
- Gabby running or picking Brothers' lineup / Brothers not knowing how good his team is / "autopilot"
- Dlugos gym talk, or his brother "consulting"
- Cregg arguing or fighting while drunk
- Shaz boom/bust rhyming joke, TSA jokes
- Caleb Williams one-of-one card losing value
- Tesla autopilot jokes for Kyle
- Sam being pessimistic about Clemson, Klubnik or the Jets
- "Russia doesn't rebuild, Russia reloads"
- "Snake-bitten", "held together with tape/duct tape/hope", "cheat code", "heroic"
- Tracewell DJ playlists / draft party / sets getting more action than the lineup
- Cowboys "turning it around" (only with a brand new angle)
- The template "X performed well while Y and Z sat on the bench" or "this hurts his chance at the number one pick". Never write either sentence shape.
`;

const BANNED_WORDS = `
Do NOT use these words or variations: overperformed, underperformed, busted, bust, performed well, went nuclear, nuclear, supernova, exploded, explosion, carried, "left on the bench", "floor and ceiling" (once in the whole column at most). Never use the same verb to describe performance twice anywhere in the column. Describe big games the way a real columnist would, and vary constantly: "dropped 34 on Sunday", "looked unguardable", "got fed", "ate", "lit up the secondary", "a monster afternoon", "quietly hung a 22-spot". Describe flops the same way: "laid an egg", "disappeared", "got stuffed", "never got going", "was a spectator".
`;

const ROAST_MENU = `
Every blurb needs at least one real jab, and no two blurbs should use the same type of jab. Pick from: record vs points luck, a lineup decision gone wrong, a player's reputation roasted fairly, rank vs record mismatch, cross-team comparisons using other managers' nicknames, an absurd comparison grounded in the roster, mocking a team stuck in no man's land or a tank that keeps accidentally winning. Jabs are one sharp sentence with the punchline at the end. Roast rosters, records, decisions, and luck. Never soften a jab or apologize for it.
`;

export async function generateTeamBlurbs(
  rankings: any[],
  isOffseason: boolean,
  week: number,
  rosterInjuries: any = {},
  rosterPlayers: any = {},
  weeklyNotes: string = "",
  lastWeekBlurbs: string[] = [],
  extra: { newsBrief: string; transactions: string; standings: string } = { newsBrief: "", transactions: "", standings: "" }
) {
  const teamSummaries = rankings.map((team, index) => {
    const persona = MANAGER_PERSONAS[team.username];
    const nickname = persona?.nickname || team.username;
    const context = persona?.context || "";
    const injuries = rosterInjuries[team.username] || [];
    const players = rosterPlayers[team.username] || [];
    const injuryNote = injuries.length > 0 ? `Currently injured (not on IR): ${injuries.join(", ")}` : "No other notable injuries";
    const angle = ANGLES[(index + week) % ANGLES.length];

    return `#${index + 1} ${team.teamName} (${nickname})
EXACT RECORD (copy verbatim, never calculate or guess): ${team.wins}-${team.losses}
Total points this season: ${team.points.toFixed(1)} | Scored this week: ${team.actualPts ? team.actualPts.toFixed(1) : "N/A"}
Ranking movement: ${team.movementText || "n/a"}
Next week's opponent: ${team.nextOpp || "unknown"}
LEAD ANGLE FOR THIS BLURB: ${angle}
Manager background (use sparingly): ${context}
ROSTER (the ONLY players you may mention for this team; starters first sorted by points scored this week, then non-starters, then IR):
${players.slice(0, 20).join("\n")}
${injuryNote}`;
  }).join("\n\n");

  const styleExamples = `
These were written or edited by the league commissioner. Match the voice, not the jokes:

"Dr. Raymond is looking more dangerous than he does on the road after a few drinks. But the best drunk driver on this side of the Mississippi is proving to everyone that not only can he get you to McDonald's at 3am without a scratch, but his team is heading towards a championship run. Josh Allen, Amon-Ra, and Kenneth Walker is the most dangerous offensive trio in the league. Keep drinking those surfsides Cregg, your team trusts you at the wheel."

"Lost his ID after going perfect last week and somehow that was the most stressful part of his week. Henry and Taylor are the most punishing RB room in the league and it is not close, Kittle is quietly becoming the best TE in this format, and Chuba Hubbard giving you a bonus week off the bench is the kind of depth that wins championships in January. The most dangerous boring team in the league."

"The Yankees season is ending and the Sabres season is just getting started, which is a pretty accurate metaphor for what is happening with his fantasy team right now. Allen, Amon-Ra, Walker, and Higgins are a top-four core that nobody in this league wants to see across the matchup. The Sabres are not the horse to bet on this winter but his fantasy team just might be."

"0-4 and just traded away Aaron Jones, his last viable running back, leaving behind what is essentially a roster you would find on a middle school waiver wire. The number one pick is the destination and he is fully committed whether he meant to be or not."
`;

  const prompt = `You are writing the Week ${week} power rankings column for the Chiraq Dynasty League, a 12-team dynasty league of close friends who talk trash constantly. Write like a sharp ESPN or Ringer fantasy columnist who is also the funniest guy in the group chat. The league has complained that the column is repetitive, lacks context, and has no juice. Every blurb must feel like it has a point of view and fresh information in it.

${styleExamples}

${weeklyNotes ? `COMMISSIONER'S NOTES FOR THIS WEEK (highest priority, use the funny ones):\n${weeklyNotes}\n` : ""}
${extra.newsBrief ? `NFL NEWS BRIEF (researched this week from the web; use it for injuries, role changes, and real-world context; do not invent news beyond it):\n${extra.newsBrief}\n` : ""}
${extra.transactions ? `RECENT LEAGUE TRANSACTIONS (trades, waivers, drops; these are real):\n${extra.transactions}\n` : "RECENT LEAGUE TRANSACTIONS: none this week.\n"}
LEAGUE STANDINGS (the only source for any team's record other than its own EXACT RECORD):
${extra.standings}

${lastWeekBlurbs.length > 0 ? `PAST BLURBS (last 3 weeks). Do not reuse any joke, angle, closer, headline player, or phrasing from these. If a player was the headline in a past blurb, only feature him again if something NEW happened:\n${lastWeekBlurbs.join("\n\n")}\n` : ""}
${BANNED_JOKES}
${BANNED_WORDS}
${ROAST_MENU}

HOW TO USE THE LEAD ANGLE:
- Each team has a different LEAD ANGLE. Open with it and build the blurb around it. This is what keeps the column from sounding like one template.
- If the data does not support that angle for this team, switch to the closest angle you can support. Never invent facts to fit one.
- Still name the team's top two or three scorers somewhere in the blurb, even if briefly.

FOOTBALL JUDGMENT RULES:
- One bad week from a proven star is noise. Never suggest an established stud is washed or "not the guy" off one or two weeks.
- Only call a player a real problem if he has struggled across multiple weeks or is a high-expectation guy who keeps flopping. Then say it plainly.
- Credit consistently elite players as the engine of the team.
- A low-projected player scoring a few extra points is not news. Highlight surprise games only when they matter (roughly 15+ from someone not expected to do much, or any 30+ game).
- "started this week" means he was in the lineup that week. "did not start this week" means he sat. Players tagged ON INJURED RESERVE are out and not options to start. Use current injury status for anything about the future.
- Only mention a backup QB if he started or is a real threat to the job.
- Position imbalance is fair game: stacked at one spot and thin at another means trade chip talk.
- Tanking teams (Sherlock, Tracewell) are trying to lose. Never praise them for winning or scoring, and do not repeat the line about points hurting their draft position. If they are mentioned for the tank race, use the standings.
- No season-long declarations off limited data. No jokes about anyone's physique.
- Records: copy the EXACT RECORD or the STANDINGS verbatim, as numerals (2-0, never "two and oh"). Never calculate or guess a record.
- Only use players listed in each team's ROSTER with the NFL teams shown. Use the news brief and transactions for context about them, but do not add players who are not on that roster.

STRUCTURE AND VOICE:
- 5 to 6 sentences, 100 to 130 words per blurb.
- Start each blurb with the manager's nickname, then vary the opening style (a stat, a question, a one-liner, a scene, a jab).
- Include at least one real jab per blurb.
- Personal references: at most one per blurb, only if fresh and funny. A jab from the roster, news, or standings beats a recycled personal bit every time.
- Vary vocabulary hard. No two blurbs should sound like they came from the same template.
- Nickname only, never team names.

TIERS: #1-3 championship level. #4-6 playoff teams with real questions. #7-9 on the bubble. #10-12 tanking or in trouble. Match tone to rank and record.

Return ONLY a valid JSON array of 12 strings, in the same order as the teams below. No markdown, no extra text.

TEAMS:
${teamSummaries}`;

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY!,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      thinking: { type: "adaptive" },
      output_config: { effort: "low" },
      messages: [{ role: "user", content: prompt }]
    })
  });

  const data = await response.json();

  if (data.error) {
    console.log("Claude blurb API error:", JSON.stringify(data.error));
  }

  const textBlock = (data.content || []).find((b: any) => b.type === "text");
  if (!textBlock) {
    console.log("Claude blurb response had no text block. stop_reason:", data.stop_reason, "usage:", JSON.stringify(data.usage));
    return rankings.map(() => "Blurb unavailable.");
  }

  const text = textBlock.text;

  try {
    const clean = text.replace(/```json|```/g, "").trim();
    const parsed = JSON.parse(clean);
    if (Array.isArray(parsed)) {
      return parsed.map((item: any) => {
        if (typeof item === "string") return item;
        if (item.blurb) return item.blurb;
        if (item.text) return item.text;
        return JSON.stringify(item);
      });
    }
    return rankings.map(() => "Blurb unavailable.");
  } catch (e) {
    console.log("Blurb parse error:", e);
    console.log("Raw text received:", text);
    return rankings.map(() => "Blurb unavailable.");
  }
}