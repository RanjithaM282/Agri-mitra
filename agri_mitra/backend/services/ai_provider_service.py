"""Gemini-only provider calls for Agri Mitra AI features."""

from flask import current_app


def _fallback_reason(error):
    message = str(error or '').lower()
    if 'resource_exhausted' in message or 'quota' in message or '429' in message:
        return 'Agri Mitra Agent request quota is exhausted.'
    if '503' in message or 'unavailable' in message or 'high demand' in message:
        return 'Agri Mitra Agent is temporarily busy.'
    return 'Agri Mitra Agent is unavailable.'


def _gemini_text(prompt, json_mode=False, google_search=False, image=None):
    key = current_app.config.get('GEMINI_API_KEY')
    model = current_app.config.get('GEMINI_MODEL')
    if not key or not model:
        raise RuntimeError('Agri Mitra Agent is not configured.')

    from google import genai
    from google.genai import types

    config_values = {'temperature': 0.1}
    if json_mode:
        config_values['response_mime_type'] = 'application/json'
    if google_search:
        config_values['tools'] = [types.Tool(google_search=types.GoogleSearch())]

    client = genai.Client(api_key=key)
    contents = prompt
    if image:
        contents = [
            prompt,
            types.Part.from_bytes(data=image['data'], mime_type=image['mime_type']),
        ]

    candidate_models = [m for m in [model, 'gemini-3.5-flash-lite', 'gemini-3.8-flash'] if m]
    response = None
    last_err = None
    for m in candidate_models:
        try:
            response = client.models.generate_content(
                model=m,
                contents=contents,
                config=types.GenerateContentConfig(**config_values),
            )
            break
        except Exception as err:
            last_err = err
            continue

    if response is None:
        raise last_err or RuntimeError('Agri Mitra Agent failed to generate response.')

    sources = []
    for candidate in getattr(response, 'candidates', []) or []:
        metadata = getattr(candidate, 'grounding_metadata', None)
        for chunk in getattr(metadata, 'grounding_chunks', []) or []:
            web_source = getattr(chunk, 'web', None)
            uri = getattr(web_source, 'uri', None)
            if uri:
                sources.append(uri)
    return response.text or '', sources


def generate_text(prompt, json_mode=False, google_search=False, image=None):
    """Generate with Gemini; return the error so callers can use safe defaults."""
    try:
        text, sources = _gemini_text(prompt, json_mode, google_search, image)
        if not text.strip():
            raise RuntimeError('Agri Mitra Agent returned an empty response.')
        return {
            'text': text,
            'provider': 'gemini',
            'grounding_sources': sources,
            'fallback_reason': None,
        }
    except Exception as error:
        current_app.logger.warning('Gemini request failed (%s).', type(error).__name__)
        raise RuntimeError(_fallback_reason(error)) from error


def generate_image(prompt):
    """Generate with Gemini, or let the caller provide built-in artwork."""
    key = current_app.config.get('GEMINI_API_KEY')
    if not key:
        raise RuntimeError('Agri Mitra Agent is not configured.')
    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=key)
        response = client.models.generate_content(
            model=current_app.config.get('GEMINI_IMAGE_MODEL') or 'gemini-2.5-flash-image',
            contents=prompt,
            config=types.GenerateContentConfig(response_modalities=['IMAGE']),
        )
        generated = getattr(response, 'generated_image', None)
        image = getattr(getattr(generated, 'image', None), 'image_bytes', None)
        if image:
            return {'data': bytes(image), 'mime_type': 'image/png', 'provider': 'gemini'}
        for part in getattr(response, 'parts', []) or []:
            inline_data = getattr(part, 'inline_data', None)
            image = getattr(inline_data, 'data', None)
            if image:
                mime_type = getattr(inline_data, 'mime_type', None) or 'image/png'
                return {'data': bytes(image), 'mime_type': mime_type, 'provider': 'gemini'}
        raise RuntimeError('Agri Mitra Agent returned no image.')
    except Exception as error:
        current_app.logger.warning('Gemini image generation failed (%s).', type(error).__name__)
        raise RuntimeError(_fallback_reason(error)) from error
