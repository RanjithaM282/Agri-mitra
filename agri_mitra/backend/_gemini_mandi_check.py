import os
import time
from pathlib import Path

from dotenv import load_dotenv
from google import genai
from google.genai import types


# ============================================================
# LOAD BACKEND .ENV
# ============================================================

BASE_DIR = Path(__file__).resolve().parent.parent
ENV_FILE = BASE_DIR / ".env"

load_dotenv(ENV_FILE, override=True)


# ============================================================
# GEMINI CONFIGURATION
# ============================================================

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()

PRIMARY_MODEL = os.getenv(
    "GEMINI_MODEL",
    "gemini-2.5-flash"
).strip()


# Models to try if the primary model is unavailable
GEMINI_MODELS = [
    PRIMARY_MODEL,
    "gemini-2.5-flash",
    "gemini-2.0-flash",
    "gemini-2.0-flash-lite",
]

# Remove duplicates and empty values
GEMINI_MODELS = list(dict.fromkeys(
    model for model in GEMINI_MODELS
    if model
))


# ============================================================
# CLIENT
# ============================================================

_client = None

if GEMINI_API_KEY:
    try:
        _client = genai.Client(
            api_key=GEMINI_API_KEY
        )
    except Exception as e:
        print("[Gemini] Client initialization failed:", e)
else:
    print("[Gemini] GEMINI_API_KEY was not found.")
    print("[Gemini] Expected .env:", ENV_FILE)


# ============================================================
# GENERATE
# ============================================================

def generate(prompt, json_mode=False, retries=2):
    """
    Generate a response using Gemini.

    Automatically:
    1. Loads the API key from backend/.env
    2. Tries the configured Gemini model
    3. Falls back to other models
    4. Retries temporary 503/429 errors
    """

    if not GEMINI_API_KEY:
        return None, {
            "ok": False,
            "model": None,
            "error": "GEMINI_API_KEY is missing from backend/.env"
        }

    if _client is None:
        return None, {
            "ok": False,
            "model": None,
            "error": "Gemini client could not be initialized"
        }

    last_error = None

    for model in GEMINI_MODELS:

        for attempt in range(retries + 1):

            try:

                config = None

                if json_mode:
                    config = types.GenerateContentConfig(
                        response_mime_type="application/json"
                    )

                print(
                    f"[Gemini] Trying model: {model} "
                    f"(attempt {attempt + 1})"
                )

                response = _client.models.generate_content(
                    model=model,
                    contents=prompt,
                    config=config
                )

                text = getattr(response, "text", None)

                if text:
                    print(
                        f"[Gemini] SUCCESS using {model}"
                    )

                    return text, {
                        "ok": True,
                        "model": model,
                        "error": None
                    }

                last_error = "Gemini returned an empty response"

            except Exception as exc:

                last_error = str(exc)

                print(
                    f"[Gemini] {model} failed: "
                    f"{type(exc).__name__}: "
                    f"{last_error[:250]}"
                )

                error_text = last_error.lower()

                # Retry temporary errors
                temporary_error = (
                    "503" in error_text
                    or "unavailable" in error_text
                    or "429" in error_text
                    or "rate" in error_text
                    or "resource_exhausted" in error_text
                )

                if temporary_error and attempt < retries:

                    wait_time = 2 ** attempt

                    print(
                        f"[Gemini] Temporary error. "
                        f"Retrying in {wait_time}s..."
                    )

                    time.sleep(wait_time)
                    continue

                # Move to next model
                break

    return None, {
        "ok": False,
        "model": None,
        "error": last_error or "All Gemini models failed"
    }


# ============================================================
# SIMPLE TEST
# ============================================================

if __name__ == "__main__":

    print("\n========== GEMINI CONFIG ==========")
    print("ENV FILE:", ENV_FILE)
    print("ENV EXISTS:", ENV_FILE.exists())
    print("API KEY FOUND:", bool(GEMINI_API_KEY))
    print("PRIMARY MODEL:", PRIMARY_MODEL)
    print("MODELS:", GEMINI_MODELS)
    print("===================================\n")

    reply, meta = generate(
        'Reply with exactly: {"ok":true}',
        json_mode=True
    )

    print("\n========== RESULT ==========")
    print("META:", meta)
    print("REPLY:", reply)
    print("============================\n")