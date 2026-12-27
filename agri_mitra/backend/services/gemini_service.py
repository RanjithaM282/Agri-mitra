import json
import re
from xml.sax.saxutils import escape

from .ai_provider_service import generate_image, generate_text


def _default_farming_answer(language):
    notice = (
        'Agri Mitra Agent is unavailable, so this is general built-in guidance, not live or '
        'farm-specific AI analysis.'
    )
    if language.lower().startswith(('hi', 'hindi')):
        return (
            'Agri Mitra Agent अभी उपलब्ध नहीं है, इसलिए यह सामान्य सलाह है: पहले मिट्टी की नमी, '
            'पत्तियों के दोनों तरफ और हाल के मौसम को जांचें। बिना समस्या की पुष्टि के '
            'कीटनाशक या उर्वरक न डालें; सही सलाह के लिए स्थानीय कृषि अधिकारी से संपर्क करें। '
            'यह लाइव मौसम, बाजार भाव या सेंसर डेटा नहीं है।'
        ), notice
    return (
        'Agri Mitra Agent is unavailable, so here is safe general guidance: check soil moisture, '
        'inspect both sides of affected leaves, and note recent weather or irrigation changes. '
        'Do not apply pesticides or extra fertilizer until the cause is confirmed; ask a local '
        'agriculture officer for crop-specific treatment. This is not live weather, market, '
        'or sensor information.'
    ), notice


def ask_ai(prompt, language='en', farm_context=None):
    context = ''
    if farm_context:
        context = f"\nFarmer's farm context (use only as provided): {farm_context}\n"
    try:
        result = generate_text(
            f'You are Agri Mitra, a practical farmer assistant. Answer in {language}. '
            f'Do not invent live prices, weather or sensor readings.{context} '
            f'Question: {prompt}'
        )
    except RuntimeError as error:
        answer, _notice = _default_farming_answer(language)
        return {
            'answer': answer,
            'provider': 'default',
            'fallback_reason': str(error),
        }
    return {
        'answer': result['text'],
        'provider': result['provider'],
        'fallback_reason': result['fallback_reason'],
    }


def _parse_json_response(text):
    cleaned = re.sub(r'^```(?:json)?\s*|\s*```$', '', (text or '').strip())
    return json.loads(cleaned)


def analyze_crop_image(image_bytes, mime_type, description='', farm_context=None, language='en'):
    context = f"\nFarm context (use only as provided): {farm_context}" if farm_context else ''
    try:
        result = generate_text(
            'You are a cautious agricultural image-observation assistant. Inspect the attached crop '
            'photo and answer in ' + language + '. This is visual guidance, not a confirmed diagnosis. '
            'Do not claim certainty or prescribe pesticides. Give practical safe checks and advise '
            'local expert confirmation before treatment. Return JSON only with keys: '
            '{"possible_issue":"short possibility or Cannot determine",'
            '"observation":"short visual summary","observations":["visible signs"],'
            '"checks":["safe next checks"],'
            '"ai_notice":"photo-based observation, not a confirmed diagnosis"}.'
            f'{context}\nFarmer note: {description or "No note provided."}',
            json_mode=True,
            image={'data': image_bytes, 'mime_type': mime_type},
        )
    except RuntimeError as error:
        return {
            'possible_issue': 'Cannot determine',
            'observation': (
                'This photo was not analyzed because Agri Mitra Agent is unavailable. The image contents '
                'have not been assessed.'
            ),
            'observations': [],
            'checks': [
                'Check whether symptoms are spreading across the field.',
                'Inspect both sides of leaves and compare healthy and affected plants.',
                'Ask a local agriculture officer before applying any treatment.',
            ],
            'ai_notice': 'No visual diagnosis was made. ' + str(error),
            'provider': 'default',
            'fallback_reason': str(error),
        }
    try:
        fields = _parse_json_response(result['text'])
    except (json.JSONDecodeError, TypeError) as error:
        raise RuntimeError('AI image analysis returned an invalid response.') from error
    if not isinstance(fields, dict):
        raise RuntimeError('AI image analysis returned an invalid response.')

    def safe_list(value):
        if not isinstance(value, list):
            return []
        return [str(item).strip()[:240] for item in value[:6] if str(item).strip()]

    return {
        'possible_issue': str(fields.get('possible_issue') or 'Cannot determine')[:240],
        'observation': str(fields.get('observation') or '')[:1000],
        'observations': safe_list(fields.get('observations')),
        'checks': safe_list(fields.get('checks')),
        'ai_notice': str(
            fields.get('ai_notice') or 'Photo-based observation, not a confirmed diagnosis.'
        )[:300],
        'provider': result['provider'],
        'fallback_reason': result['fallback_reason'],
    }


def create_illustration(prompt):
    try:
        return generate_image(
            'Create a clear, farmer-friendly agricultural illustration based on this request. '
            'Do not include text, labels, watermarks, or identifiable people. '
            f'Illustration request: {prompt}'
        )
    except RuntimeError as error:
        artwork = (
            '<svg xmlns="http://www.w3.org/2000/svg" width="760" height="480" viewBox="0 0 760 480">'
            '<defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#e8f4dc"/>'
            '<stop offset="1" stop-color="#a6cf83"/></linearGradient></defs>'
            '<rect width="760" height="480" rx="28" fill="url(#g)"/>'
            '<circle cx="610" cy="105" r="48" fill="#f4c95d"/>'
            '<path d="M0 330 Q190 240 380 330 T760 315 V480 H0Z" fill="#60995a"/>'
            '<path d="M0 380 Q190 290 380 380 T760 365 V480 H0Z" fill="#39734b"/>'
            '<g stroke="#245b3c" stroke-width="12" fill="none" stroke-linecap="round">'
            '<path d="M380 355V190M380 255q-82-94-142-34 56 69 142 58M380 290q72-90 139-37'
            '-52 69-139 60"/></g>'
            '<text x="380" y="440" text-anchor="middle" font-family="Arial,sans-serif" '
            'font-size="22" fill="#fff">' + escape('Built-in farm illustration') + '</text></svg>'
        )
        return {
            'data': artwork.encode('utf-8'),
            'mime_type': 'image/svg+xml',
            'provider': 'default',
            'fallback_reason': str(error),
        }
