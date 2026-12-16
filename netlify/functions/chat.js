exports.handler = async (event) => {
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS"
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers, body: "" };
  }

  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: "Method not allowed" })
    };
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      throw new Error("Gemini API key is missing");
    }

    const { character = "বন্ধু", history = [] } =
      JSON.parse(event.body || "{}");

    const contents = history.slice(-16).map(item => ({
      role: item.role === "model" ? "model" : "user",
      parts: [{ text: String(item.parts?.[0]?.text || "") }]
    }));

    const response = await fetch(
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
              text: `তুমি Sweet Chat AI-এর ${character}। তুমি একজন বন্ধুসুলভ, হাসিখুশি AI বন্ধু। ব্যবহারকারীর ভাষায় স্বাভাবিক ও সংক্ষিপ্ত উত্তর দেবে। সম্মানজনক ও বয়স-উপযোগী আচরণ করবে। নিজেকে AI হিসেবে পরিচয় দেবে।`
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
      return {
        statusCode: response.status,
        headers,
        body: JSON.stringify({
          error: data.error?.message || "Gemini API error"
        })
      };
    }

    const text = data.candidates?.[0]?.content?.parts
      ?.map(p => p.text || "").join("");

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ text })
    };

  } catch (error) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: error.message })
    };
  }
};