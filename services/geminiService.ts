
import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.API_KEY || '';
// Only initialize if key exists to avoid crashing immediately on load if missing
const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

const MODEL_FLASH = 'gemini-2.5-flash';

// Circuit breaker to prevent spamming API when quota is hit
let isQuotaExceeded = false;

const LOCAL_TAUNTS = [
    "I hate diets.",
    "Lasagna!",
    "Garf.",
    "Garf!",
    "It's Garfin' time.",
    "No green stuff.",
    "Feed me.",
    "Garf garf.",
    "Get that kale away.",
    "I'm starving.",
    "Is that cheese?",
    "Garf.",
    "Dieting is torture.",
    "More food.",
    "Yuck, broccoli.",
    "Garf...",
    "Nice try, Jon.",
    "Sigh.",
    "Big Garf."
];

const handleApiError = (error: any, fallback: string) => {
    // Check for Resource Exhausted (429) or generic 429 in message
    if (
        error?.status === 429 || 
        error?.code === 429 || 
        (error?.message && error.message.includes('429')) ||
        (error?.message && error.message.includes('quota'))
    ) {
        if (!isQuotaExceeded) {
            console.warn("Gemini API Quota Exceeded. Switching to offline fallback mode.");
            isQuotaExceeded = true;
            // Attempt to reset after 1 minute
            setTimeout(() => isQuotaExceeded = false, 60000);
        }
        return fallback;
    }
    
    // Log other actual errors
    console.error("Gemini API Error:", error);
    return fallback;
};

export const getLocalTaunt = (): string => {
    return LOCAL_TAUNTS[Math.floor(Math.random() * LOCAL_TAUNTS.length)];
};

export const getOpeningCrawl = async (): Promise<string> => {
  const fallback = "Jon has put you on a strict diet. The vegetables are attacking. Eat the lasagna to survive.";
  if (!ai || isQuotaExceeded) return fallback;

  try {
    const response = await ai.models.generateContent({
      model: MODEL_FLASH,
      contents: "Write a short, funny, dramatic opening crawl (max 2 sentences) for a game where Garfield is being forced on a diet and has to fight evil broccoli and raisins while trying to eat lasagna.",
    });
    return response.text || fallback;
  } catch (error) {
    return handleApiError(error, fallback);
  }
};

export const getGarfTaunt = async (): Promise<string> => {
  const fallback = getLocalTaunt();
  if (!ai || isQuotaExceeded) return fallback;

  try {
    const response = await ai.models.generateContent({
      model: MODEL_FLASH,
      contents: "Give me a single, very short (max 4 words) cynical Garfield quote about hating diets, loving lasagna, or hating vegetables.",
    });
    return response.text?.trim() || fallback;
  } catch (error) {
    // Silent fallback for background chatter to prevent console spam
    if ((error as any)?.status === 429 || (error as any)?.code === 429) {
        isQuotaExceeded = true;
    }
    return fallback;
  }
};

export const getUpgradeFlavor = async (upgradeName: string, stat: string): Promise<string> => {
  const fallback = `Improves your ${stat}. Good job.`;
  if (!ai || isQuotaExceeded) return fallback;

  try {
    const response = await ai.models.generateContent({
      model: MODEL_FLASH,
      contents: `Write a funny, sarcastic 1-sentence description for a video game upgrade called "${upgradeName}" that improves ${stat}. Speak as Garfield who is hungry.`,
    });
    return response.text?.trim() || fallback;
  } catch (error) {
    return handleApiError(error, fallback);
  }
};

export const getGameOverMessage = async (killedBy: string, level: number): Promise<string> => {
  const fallback = "I starved to death. Or the broccoli got me.";
  if (!ai || isQuotaExceeded) return fallback;

  try {
    const response = await ai.models.generateContent({
      model: MODEL_FLASH,
      contents: `Garfield died on level ${level} to a ${killedBy} (which is health food). Write a short, funny game over message from his perspective complaining about the diet.`,
    });
    return response.text?.trim() || fallback;
  } catch (error) {
    return handleApiError(error, fallback);
  }
};
