from dotenv import load_dotenv
import os

load_dotenv()
from google import genai

key = os.getenv('GEMINI_API_KEY')
client = genai.Client(api_key=key)

for model_name in ['gemini-3.8-flash', 'gemini-3.5-flash-lite']:
    try:
        res = client.models.generate_content(
            model=model_name,
            contents="Say 'OK' in one word.",
        )
        print(f"Model {model_name}: SUCCESS -> {res.text.strip()}")
    except Exception as e:
        print(f"Model {model_name}: FAILED -> {e}")

