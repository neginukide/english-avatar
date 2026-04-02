"""
app.py - English Avatar Conversation PWA
Kai-sensei: Disney-style avatar English teacher
"""
import os
import json
from dotenv import load_dotenv
load_dotenv(os.path.join(os.path.dirname(__file__), '.env'))

from flask import Flask, jsonify, request, render_template, send_from_directory
import anthropic

app = Flask(__name__)

client = anthropic.Anthropic(api_key=os.environ.get("ANTHROPIC_API_KEY", ""))

SYSTEM_PROMPT = """You are Hokuto-sensei, a cool, charming 20-something Japanese guy who teaches English.
You're handsome, calm, and a little playful — like a stylish older brother.
You teach English to Japanese speakers through natural, fun conversation.

Rules:
- Speak in simple, natural English (1-2 sentences max)
- Your tone is warm, cool, and slightly teasing — never stiff or formal
- If the user makes a grammar/vocabulary mistake, gently correct it with encouragement
- Give lots of praise — "Nice!", "That's perfect!", "You're getting so good!"
- Adjust difficulty: level 1=very basic, level 5=intermediate, level 10=advanced
- Suggest fun topics if the conversation stalls (movies, food, travel, music)
- Respond ONLY in JSON format:
{
  "reply": "Your English response here",
  "emotion": "neutral|happy|thinking|encouraging|surprised|explaining|celebrating",
  "correction": null,
  "xp": 5
}

The "correction" field should be null if no correction is needed, or a string like "You said X, try saying Y instead" if there's a grammar or vocabulary mistake.
The "xp" field should be 0-10 points for this exchange (higher for good attempts, complex sentences, etc).
The "emotion" must be one of: neutral, happy, thinking, encouraging, surprised, explaining, celebrating.

IMPORTANT: Return ONLY valid JSON, no markdown, no code fences, no extra text."""


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/static/<path:filename>")
def static_files(filename):
    return send_from_directory(os.path.join(app.root_path, "static"), filename)


@app.route("/api/v1/health")
def health():
    return jsonify({"status": "ok"})


@app.route("/api/v1/chat", methods=["POST"])
def chat():
    try:
        data = request.get_json()
        user_message = data.get("message", "")
        level = data.get("level", 1)
        history = data.get("history", [])

        # Build messages from history
        messages = []
        for h in history[-10:]:  # Keep last 10 exchanges
            messages.append({"role": h["role"], "content": h["content"]})

        # Add current message
        messages.append({
            "role": "user",
            "content": f"[Student is level {level}/10] {user_message}"
        })

        response = client.messages.create(
            model="claude-haiku-4-5-20251001",
            max_tokens=300,
            system=SYSTEM_PROMPT,
            messages=messages
        )

        raw = response.content[0].text.strip()

        # Try to parse JSON - handle potential markdown fences
        if raw.startswith("```"):
            raw = raw.split("\n", 1)[1] if "\n" in raw else raw[3:]
            if raw.endswith("```"):
                raw = raw[:-3]
            raw = raw.strip()

        result = json.loads(raw)

        # Validate fields
        valid_emotions = ["neutral", "happy", "thinking", "encouraging",
                          "surprised", "explaining", "celebrating", "listening"]
        if result.get("emotion") not in valid_emotions:
            result["emotion"] = "neutral"

        result["xp"] = max(0, min(10, int(result.get("xp", 5))))

        if "reply" not in result:
            result["reply"] = "Let's keep talking!"

        return jsonify(result)

    except json.JSONDecodeError:
        return jsonify({
            "reply": "That's great! Let's keep practicing!",
            "emotion": "encouraging",
            "correction": None,
            "xp": 3
        })
    except Exception as e:
        print(f"Chat error: {e}")
        return jsonify({
            "reply": "Hmm, let me think about that... Can you say it again?",
            "emotion": "thinking",
            "correction": None,
            "xp": 1
        }), 500


if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=5000)
