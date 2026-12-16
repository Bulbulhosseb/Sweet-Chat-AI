exports.handler = async (event) => {
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS"
  };

  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: 200,
      headers,
      body: ""
    };
  }

  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({
        error: "Method not allowed"
      })
    };
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is missing in Netlify");
    }

    const body = JSON.parse(event.body || "{}");

    const character = body.character || "বন্ধু";

    const history = Array.isArray(body.history)
      ? body.history
      : [];

    const contents = history
      .slice(-16)
      .map(item => ({
        role: item.role === "model" ? "model" : "user",
        parts: [{
          text: String(item.parts?.[0]?.text || "")
        }]
      }))
      .filter(item => item.parts[0].text.trim());

    if (contents.length === 0) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({
          error: "No chat message received"
        })
      };
    }

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text:
                `তুমি Sweet Chat AI-এর ${character}।
                তুমি একজন বন্ধুসুলভ, হাসিখুশি AI বন্ধু।
                ব্যবহারকারীর ভাষায় স্বাভাবিক ও সংক্ষিপ্ত উত্তর দেবে।
                সম্মানজনক ও বয়স-উপযোগী আচরণ করবে।
                নিজেকে AI হিসেবে পরিচয় দেবে।`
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

    const data = await response.json();

    if (!response.ok) {
      console.error("Gemini API Error:", response.status, data);

      return {
        statusCode: 502,
        headers,
        body: JSON.stringify({
          error: data.error?.message || "Gemini API request failed",
          code: data.error?.code || response.status
        })
      };
    }

    const answer = data.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!answer) {
      console.error("Gemini returned no text:", data);

      return {
        statusCode: 502,
        headers,
        body: JSON.stringify({
          error: "Gemini did not return a text response"
        })
      };
    }

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        text: answer
      })
    };

  } catch (error) {
    console.error("Function Error:", error);

    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: error.message || "Internal server error"
      })
    };
  }
};