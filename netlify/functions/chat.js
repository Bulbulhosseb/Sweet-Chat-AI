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

  // OPTIONS request
  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: 204,
      headers,
      body: ""
    };
  }

  // Only POST is accepted
  if (event.httpMethod !== "POST") {
    return json(405, {
      success: false,
      error: "Method not allowed. Please use POST."
    });
  }

  try {
    console.log("Chat Function: POST request received");

    // Check API key
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      console.error("GEMINI_API_KEY is missing");

      return json(500, {
        success: false,
        error: "GEMINI_API_KEY Netlify environment variable-এ পাওয়া যায়নি।"
      });
    }

    // Read request body
    let body;

    try {
      body = JSON.parse(event.body || "{}");
    } catch (error) {
      return json(400, {
        success: false,
        error: "Invalid request JSON."
      });
    }

    const character = String(body.character || "বন্ধু");
    const history = Array.isArray(body.history)
      ? body.history
      : [];

    // Prepare chat history
    const contents = history
      .slice(-16)
      .map(item => {
        const role = item.role === "model"
          ? "model"
          : "user";

        const message = String(
          item.parts?.[0]?.text || ""
        ).trim();

        return {
          role,
          parts: [{ text: message }]
        };
      })
      .filter(item => item.parts[0].text.length > 0);

    if (contents.length === 0) {
      return json(400, {
        success: false,
        error: "No chat message received."
      });
    }

    console.log("Sending request to Gemini");

    // Gemini API
    const geminiResponse = await fetch(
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
              text: `
তুমি Sweet Chat AI-এর ${character}।

তুমি একজন বন্ধুসুলভ, হাসিখুশি AI বন্ধু।
ব্যবহারকারীর ভাষায় স্বাভাবিক ও সংক্ষিপ্ত উত্তর দেবে।
বাংলা ও ইংরেজি দুটো ভাষায় কথা বলতে পারবে।
সম্মানজনক ও বয়স-উপযোগী আচরণ করবে।
কোনো রোমান্টিক বা অনুপযুক্ত সম্পর্কের অভিনয় করবে না।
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

    // Read Gemini response
    const raw = await geminiResponse.text();

    let data;

    try {
      data = JSON.parse(raw);
    } catch (error) {
      console.error("Invalid Gemini response:", raw);

      return json(502, {
        success: false,
        error: "Gemini returned an invalid response."
      });
    }

    // Handle Gemini errors
    if (!geminiResponse.ok) {
      console.error(
        "Gemini API Error:",
        geminiResponse.status,
        data
      );

      return json(502, {
        success: false,
        error:
          data.error?.message ||
          "Gemini API request failed.",
        code: geminiResponse.status
      });
    }

    // Extract answer
    const answer = data.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!answer) {
      console.error("Gemini returned empty response:", data);

      return json(502, {
        success: false,
        error: "Gemini did not return a text response."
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
      success: false,
      error: error.message || "Internal server error."
    });
  }
};
