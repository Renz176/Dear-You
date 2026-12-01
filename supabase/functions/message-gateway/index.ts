import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured.");
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const categories = new Set([
  "Confession", "Crush Confession", "Appreciation", "Compliment",
  "Friendship", "Questions", "Greetings", "Random Thoughts",
]);
const noteColors = new Set(["rose", "lilac", "peach", "sage", "sky", "cream"]);
const noteFonts = new Set(["classic", "handwritten", "typewriter"]);
const noteAlignments = new Set(["left", "center", "right"]);
const noteDecorations = new Set([
  "none", "heart", "flower", "sparkle", "butterfly", "envelope", "star",
  "moon", "sun", "cloud", "leaf", "tulip", "ribbon",
]);
const reasons = new Set([
  "Harassment or bullying", "Threat or harmful content", "Personal information", "Other",
]);
const hugCategories = new Set([
  "A Little Comfort", "You Are Loved", "Keep Going", "You're Enough",
  "A Gentle Reminder", "For Your Heavy Days", "A Little Hope", "Just Because",
]);
const hugPapers = new Set(["classic", "pink", "lavender", "cream", "sticky", "grid", "lined", "floral", "minimal", "parchment"]);
const hugFonts = new Set(["handwritten", "serif", "rounded", "sans"]);
const hugDecorations = new Set(["♡", "✦", "❀", "🦋", "✿", "none"]);

function response(body: Record<string, unknown>, status: number, origin: string) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Vary": "Origin",
    },
  });
}

async function hash(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function limitRequest(
  fingerprint: string,
  action: "submit" | "report",
  requestHash: string | null,
  maximum: number,
) {
  const { data, error } = await supabase.rpc("register_abuse_event", {
    p_fingerprint: fingerprint,
    p_event_type: action,
    p_content_hash: requestHash,
    p_maximum: maximum,
  });
  if (error) throw error;
  if (data === "rate_limited") return "Rate limit reached. Please try again later.";
  if (data === "duplicate") return "This looks like a duplicate. Please wait before sending it again.";
  if (data !== "accepted") throw new Error("Abuse protection returned an unexpected result.");
  return null;
}

Deno.serve(async (request) => {
  const allowedOrigin = Deno.env.get("ALLOWED_ORIGIN") || "*";
  const requestOrigin = request.headers.get("origin") || "";
  const corsOrigin = allowedOrigin === "*" || requestOrigin === allowedOrigin ? (allowedOrigin === "*" ? "*" : allowedOrigin) : "";
  if (!corsOrigin) return response({ error: "Origin is not allowed." }, 403, allowedOrigin === "*" ? "*" : allowedOrigin);
  if (request.method === "OPTIONS") return new Response("ok", {
    headers: {
      "Access-Control-Allow-Origin": corsOrigin,
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Vary": "Origin",
    },
  });
  if (request.method !== "POST") return response({ error: "Method not allowed." }, 405, corsOrigin);

  try {
    const payload = await request.json();
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return response({ error: "A JSON object is required." }, 400, corsOrigin);
    }
    const ipAddress = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
      || request.headers.get("x-real-ip")
      || "unknown";
    const fingerprint = await hash(ipAddress);

    if (payload.action === "submit") {
      const message = typeof payload.message === "string" ? payload.message.trim() : "";
      const category = payload.category;
      const noteColor = payload.noteColor ?? "rose";
      const noteFont = payload.noteFont ?? "classic";
      const noteAlignment = payload.noteAlignment ?? "left";
      const noteDecoration = payload.noteDecoration ?? "none";
      if (message.length < 2 || message.length > 500 || !categories.has(category)
        || !noteColors.has(noteColor) || !noteFonts.has(noteFont) || !noteAlignments.has(noteAlignment)
        || !noteDecorations.has(noteDecoration)) {
        return response({ error: "Enter a message and choose valid note appearance options." }, 400, corsOrigin);
      }
      if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(message)) {
        return response({ error: "The message contains unsupported characters." }, 400, corsOrigin);
      }
      if (/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(message)
        || /(?:\+?\d[\s().-]*){8,}/.test(message)) {
        return response({ error: "Please remove email addresses or phone numbers before sending." }, 400, corsOrigin);
      }

      const contentHash = await hash(`${category}\n${message.toLocaleLowerCase()}`);
      const limitError = await limitRequest(fingerprint, "submit", contentHash, 4);
      if (limitError) return response({ error: limitError }, 429, corsOrigin);

      const { error } = await supabase.from("messages").insert({
        message,
        category,
        note_color: noteColor,
        note_font: noteFont,
        note_alignment: noteAlignment,
        note_decoration: noteDecoration,
        status: "pending",
      });
      if (error) throw error;
      return response({ success: true }, 201, corsOrigin);
    }

    if (payload.action === "submit-letter") {
      const title = typeof payload.title === "string" ? payload.title.trim() : "";
      const content = typeof payload.content === "string" ? payload.content.trim() : "";
      const category = typeof payload.category === "string" ? payload.category : "";
      const paperStyle = typeof payload.paperStyle === "string" ? payload.paperStyle : "";
      const fontStyle = typeof payload.fontStyle === "string" ? payload.fontStyle : "";
      const signature = typeof payload.signature === "string" ? payload.signature.trim() : "";
      const decoration = payload.decoration && typeof payload.decoration === "object" && !Array.isArray(payload.decoration) ? payload.decoration : {};
      const greeting = typeof decoration.greeting === "string" ? decoration.greeting.trim() : "";
      const symbol = typeof decoration.symbol === "string" ? decoration.symbol : "none";
      const alignment = typeof decoration.alignment === "string" ? decoration.alignment : "left";
      const fontSize = typeof decoration.font_size === "string" ? decoration.font_size : "medium";
      if (title.length < 1 || title.length > 90 || content.length < 20 || content.length > 2500
        || signature.length > 80 || greeting.length > 80 || !hugCategories.has(category)
        || !hugPapers.has(paperStyle) || !hugFonts.has(fontStyle) || !hugDecorations.has(symbol)
        || !["left", "center", "right"].includes(alignment) || !["small", "medium", "large"].includes(fontSize)) {
        return response({ error: "Check the letter text and choose valid design options." }, 400, corsOrigin);
      }
      const textToCheck = `${title}\n${content}\n${signature}`;
      if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(textToCheck)) {
        return response({ error: "The letter contains unsupported characters." }, 400, corsOrigin);
      }
      if (/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(textToCheck)
        || /(?:\+?\d[\s().-]*){8,}/.test(textToCheck)) {
        return response({ error: "Please remove email addresses or phone numbers before sending." }, 400, corsOrigin);
      }
      const contentHash = await hash(`letter:${category}\n${title.toLocaleLowerCase()}\n${content.toLocaleLowerCase()}`);
      const limitError = await limitRequest(fingerprint, "submit", contentHash, 4);
      if (limitError) return response({ error: limitError }, 429, corsOrigin);
      const { error } = await supabase.from("letter_hugs").insert({
        title, content, category, paper_style: paperStyle, font_style: fontStyle,
        decoration: { greeting, symbol, alignment, font_size: fontSize }, signature, status: "pending",
      });
      if (error) throw error;
      return response({ success: true }, 201, corsOrigin);
    }

    if (payload.action === "report") {
      const messageId = typeof payload.messageId === "string" ? payload.messageId : "";
      const reason = typeof payload.reason === "string" ? payload.reason : "";
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(messageId)
        || !reasons.has(reason)) {
        return response({ error: "Choose a valid message and report reason." }, 400, corsOrigin);
      }
      const reportHash = await hash(`${messageId}:${reason}`);
      const limitError = await limitRequest(fingerprint, "report", reportHash, 8);
      if (limitError) return response({ error: limitError }, 429, corsOrigin);
      const { error } = await supabase.rpc("record_message_report", {
        p_message_id: messageId,
        p_reason: reason,
      });
      if (error) {
        if (error.message.includes("not available")) {
          return response({ error: "This message is no longer available for reporting." }, 404, corsOrigin);
        }
        throw error;
      }
      return response({ success: true }, 201, corsOrigin);
    }

    return response({ error: "Unsupported action." }, 400, corsOrigin);
  } catch (error) {
    console.error("Message gateway request failed:", error);
    return response({ error: "The request could not be completed. Please try again later." }, 500, corsOrigin);
  }
});
