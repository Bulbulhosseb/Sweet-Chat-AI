exports.handler = async (event) => {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS"
  };

  const json = (statusCode, data) => ({
    statusCode,
    headers,
    body: JSON.stringify(data)
  });

  // Handle browser preflight
  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: 204,
      headers,
      body: ""
    };
  }

  // Only POST requests
  if (event.httpMethod !== "POST") {
    return json(405, {
      error: "Method not allowed"
    });
  }

  try {
    console.log("Chat Function: POST request received");

    // Read and clean API key
    const rawKey = process.env.GEMINI_API_KEY || "";

    const apiKey = rawKey
      .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, "")
      .trim();

    if (!apiKey) {
      return json(500, {
        error: "GEMINI_API_KEY is missing in Netlify."
      });
    }

    // Parse request
    let body;

    try {
      body = JSON.parse(event.body || "{}");
    } catch {
      return json(400, {
        error: "Invalid JSON request."
      });
    }

    const character = String(body.character || "বন্ধু");

    const history = Array.isArray(body.history)
      ? body.history
      : [];

    const contents = history
      .slice(-16)
      .map(item => {
        const role = item.role === "model"
          ? "model"
          : "user";

        const message = String(
          item.parts?.[0]?.text || ""
        );

        return {
          role,
          parts: [{ text: message }]
        };
      })
      .filter(item => item.parts[0].text.trim());

    if (!contents.length) {
      return json(400, {
        error: "No chat message received."
      });
    }

    console.log("Sending request to Gemini");

    // Gemini API
    const geminiResponse = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: `
তুমি Sweet Chat AI-এর ${character}।
তুমি একজন বন্ধুসুলভ, হাসিখুশি AI বন্ধু।
ব্যবহারকারীর ভাষায় স্বাভাবিক ও সংক্ষিপ্ত উত্তর দেবে।
বাংলা ও ইংরেজি দুটো ভাষায় কথা বলতে পারবে।
সম্মানজনক ও বয়স-উপযোগী আচরণ করবে।
নিজেকে AI হিসেবে পরিচয় দেবে।
`
            }]
          },
          contents,
          generationConfig: {
            temperature: 0.8,
            maxOutputTokens: 500
          }
        })
      }
    );

    const raw = await geminiResponse.text();

    let data;

    try {
      data = JSON.parse(raw);
    } catch {
      console.error("Invalid Gemini response");
      return json(502, {
        error: "Gemini returned invalid JSON."
      });
    }

    if (!geminiResponse.ok) {
      console.error(
        "Gemini API Error:",
        geminiResponse.status,
        data.error?.message
      );

      return json(502, {
        error: data.error?.message ||
          "Gemini API request failed.",
        code: geminiResponse.status
      });
    }

    const answer = data.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!answer) {
      return json(502, {
        error: "Gemini returned an empty answer."
      });
    }

    console.log("Gemini response received successfully");

    return json(200, {
      success: true,
      text: answer
    });

  } catch (error) {
    console.error("Chat Function Error:", error);

    return json(500, {
      error: error.message || "Internal server error."
    });
  }
};
