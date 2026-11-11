export async function getNewsBrief(
    playerNames: string[],
    transactions: string,
    week: number
  ): Promise<string> {
    const today = new Date().toDateString();
  
    const prompt = `Today is ${today}. You are a fantasy football research assistant. Use web search to find REAL NFL news from the last 7 to 10 days about the players below, plus any major league-wide news.
  
  PLAYERS TO CHECK (these are rostered in a dynasty league):
  ${playerNames.join(", ")}
  
  RECENT LEAGUE TRANSACTIONS (for context):
  ${transactions || "none"}
  
  Write a brief of at most 500 words as bullet points. Each bullet looks like:
  - PLAYER (NFL team) [INJURY / TRADE / ROLE / NEWS]: what happened, with the date if known
  
  Cover: injuries and return timelines, trades or signings, depth chart or role changes, coaching or scheme changes, and any big stories around these players (breakouts, benchings, suspensions, contract news). Prioritize the most significant players first.
  
  RULES:
  - Only include things you actually found in search results. If you find nothing for a player, skip that player.
  - Do not guess or fill in from memory. Wrong news is worse than no news.
  - No intro or outro, just the bullets.`;
  
    try {
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": process.env.ANTHROPIC_API_KEY!,
          "anthropic-version": "2023-06-01"
        },
        body: JSON.stringify({
          model: "claude-sonnet-5-5",
          max_tokens: 16000,
          thinking: { type: "adaptive" },
          output_config: { effort: "low" },
          tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 8 }],
          messages: [{ role: "user", content: prompt }]
        })
      });
  
      const data = await response.json();
  
      if (data.error) {
        console.log("News brief API error:", JSON.stringify(data.error));
        return "";
      }
  
      const text = (data.content || [])
        .filter((b: any) => b.type === "text")
        .map((b: any) => b.text)
        .join("\n")
        .trim();
  
      if (!text) {
        console.log("News brief had no text. stop_reason:", data.stop_reason);
      }
      return text;
    } catch (e) {
      console.log("News brief failed:", e);
      return "";
    }
  }