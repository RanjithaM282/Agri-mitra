"""AI Assistant Endpoints for Agri Mitra.

Provides complete multimodal conversational farming intelligence:
- Thread creation, listing, searching, renaming, deletion.
- Multi-turn conversation persistence (AIMessage) with farm context grounding.
- Multimodal photo analysis (JPEG, PNG, WebP) with persistent image storage.
- Real-time IoT sensor telemetry & weather integration with provenance tagging.
- On-device Random Forest ML model integration for crop recommendation queries.
- Action execution (Save Calendar Task, Record Crop Observation, Save Advice).
- 360° Holistic Farm Health Diagnostic ("Analyze My Farm").
- Educational illustration generation with persistent local storage.
"""

from __future__ import annotations

import base64
import json
import os
import uuid
from datetime import date, datetime, timedelta, timezone
from io import BytesIO
from typing import Any, Dict, List, Optional

from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required
from PIL import Image, UnidentifiedImageError

from ..extensions import db
from ..models import (
    AIConversation,
    AIConversationThread,
    AIMessage,
    AISavedAdvice,
    CalendarActivity,
    CropCycle,
    Farm,
    FieldCropProgress,
)
from services.farm_assistant_service import (
    analyze_full_farm,
    chat_with_gemini,
    get_farm_context_bundle,
    handle_generate_illustration,
)
from services.gemini_service import analyze_crop_image as legacy_analyze_image
from services.gemini_service import ask_ai as legacy_ask_ai
from services.gemini_service import create_illustration as legacy_create_illustration

ai_bp = Blueprint('ai', __name__)

MAX_IMAGE_BYTES = 8 * 1024 * 1024
SUPPORTED_IMAGE_TYPES = {
    'image/jpeg': 'JPEG',
    'image/png': 'PNG',
    'image/webp': 'WEBP',
}


def _current_user_id() -> int:
    return int(get_jwt_identity())


def _validate_image_upload(upload) -> tuple[Optional[bytes], Optional[str], Optional[Any]]:
    if upload is None or upload.filename == '':
        return None, None, (jsonify(error='Please choose an image to analyze.'), 400)
    mime_type = upload.mimetype
    if mime_type not in SUPPORTED_IMAGE_TYPES:
        return None, None, (jsonify(error='Use a JPEG, PNG, or WebP crop photo.'), 400)
    image_bytes = upload.stream.read(MAX_IMAGE_BYTES + 1)
    if len(image_bytes) > MAX_IMAGE_BYTES:
        return None, None, (jsonify(error='Image must be 8 MB or smaller.'), 413)
    try:
        with Image.open(BytesIO(image_bytes)) as img:
            if img.format != SUPPORTED_IMAGE_TYPES[mime_type]:
                return None, None, (jsonify(error='Image content does not match its file extension.'), 400)
            if img.width * img.height > 20_000_000:
                return None, None, (jsonify(error='Image dimensions are too large to process.'), 413)
            img.verify()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        return None, None, (jsonify(error='The uploaded file is corrupt or not a valid image.'), 400)
    return image_bytes, mime_type, None


def _save_uploaded_image(image_bytes: bytes, mime_type: str) -> str:
    """Save user uploaded image to persistent static directory and return its URL."""
    backend_root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    target_dir = os.path.join(backend_root, 'static', 'crop_images')
    os.makedirs(target_dir, exist_ok=True)
    ext = 'jpg' if mime_type == 'image/jpeg' else ('png' if mime_type == 'image/png' else 'webp')
    filename = f"user_upload_{uuid.uuid4().hex[:12]}.{ext}"
    target_path = os.path.join(target_dir, filename)
    with open(target_path, 'wb') as f:
        f.write(image_bytes)
    return f"/static/crop_images/{filename}"


# =====================================================================
# 1. CONVERSATION THREAD MANAGEMENT
# =====================================================================

@ai_bp.get('/threads')
@jwt_required()
def list_threads():
    """List conversation threads for the authenticated farmer with search support."""
    user_id = _current_user_id()
    query = str(request.args.get('q', '')).strip().lower()

    threads_query = AIConversationThread.query.filter_by(user_id=user_id)
    if query:
        threads_query = threads_query.filter(AIConversationThread.title.ilike(f"%{query}%"))

    threads = threads_query.order_by(
        AIConversationThread.pinned.desc(),
        AIConversationThread.updated_at.desc()
    ).all()

    return jsonify([t.to_dict() for t in threads])


@ai_bp.post('/threads')
@jwt_required()
def create_thread():
    """Create a new conversational thread."""
    user_id = _current_user_id()
    data = request.get_json(silent=True) or {}
    farm_id = data.get('farm_id')
    title = str(data.get('title') or 'New Consultation').strip()[:200]

    thread = AIConversationThread(
        user_id=user_id,
        farm_id=int(farm_id) if farm_id else None,
        title=title,
    )
    db.session.add(thread)
    db.session.commit()
    return jsonify(thread.to_dict()), 201


@ai_bp.get('/threads/<int:thread_id>')
@jwt_required()
def get_thread(thread_id: int):
    """Retrieve full message history for a specific thread."""
    user_id = _current_user_id()
    thread = AIConversationThread.query.filter_by(id=thread_id, user_id=user_id).first()
    if not thread:
        return jsonify(error='Thread not found or unauthorized.'), 404

    messages = [m.to_dict() for m in thread.messages]
    return jsonify({
        'thread': thread.to_dict(),
        'messages': messages,
    })


@ai_bp.patch('/threads/<int:thread_id>')
@jwt_required()
def update_thread(thread_id: int):
    """Rename or pin/unpin a thread."""
    user_id = _current_user_id()
    thread = AIConversationThread.query.filter_by(id=thread_id, user_id=user_id).first()
    if not thread:
        return jsonify(error='Thread not found or unauthorized.'), 404

    data = request.get_json(silent=True) or {}
    if 'title' in data:
        new_title = str(data['title']).strip()[:200]
        if new_title:
            thread.title = new_title
    if 'pinned' in data:
        thread.pinned = bool(data['pinned'])
    if 'farm_id' in data:
        fid = data['farm_id']
        thread.farm_id = int(fid) if fid else None

    db.session.commit()
    return jsonify(thread.to_dict())


@ai_bp.delete('/threads/<int:thread_id>')
@jwt_required()
def delete_thread(thread_id: int):
    """Delete a conversation thread and its associated message history."""
    user_id = _current_user_id()
    thread = AIConversationThread.query.filter_by(id=thread_id, user_id=user_id).first()
    if not thread:
        return jsonify(error='Thread not found or unauthorized.'), 404

    db.session.delete(thread)
    db.session.commit()
    return jsonify(success=True, message='Conversation deleted.')


# =====================================================================
# 2. MULTIMODAL CHAT CONVERSATION
# =====================================================================

@ai_bp.post('/chat')
@jwt_required()
def chat():
    """Send a question (optionally with an attached image) and receive Agri Mitra Agent advice."""
    user_id = _current_user_id()

    # Supports both multipart/form-data and application/json
    image_bytes = None
    mime_type = None
    image_public_url = None

    if request.content_type and 'multipart/form-data' in request.content_type:
        raw_msg = str(request.form.get('message', '')).strip()
        farm_id = request.form.get('farm_id')
        thread_id = request.form.get('thread_id')
        language = str(request.form.get('language') or 'en')[:20]

        upload = request.files.get('image')
        if upload and upload.filename:
            image_bytes, mime_type, err = _validate_image_upload(upload)
            if err:
                return err
            if image_bytes is not None and mime_type is not None:
                image_public_url = _save_uploaded_image(image_bytes, mime_type)
    else:
        data = request.get_json(silent=True) or {}
        raw_msg = str(data.get('message', '')).strip()
        farm_id = data.get('farm_id')
        thread_id = data.get('thread_id')
        language = str(data.get('language') or 'en')[:20]

    if not raw_msg and not image_bytes:
        return jsonify(error='Please provide a message or an image to analyze.'), 400

    display_user_msg = raw_msg or 'Please inspect this crop photograph and provide practical observations.'

    # Find or create thread
    target_thread = None
    if thread_id:
        try:
            target_thread = AIConversationThread.query.filter_by(id=int(thread_id), user_id=user_id).first()
        except (ValueError, TypeError):
            pass

    if not target_thread:
        # Generate initial title from prompt
        initial_title = display_user_msg[:48]
        if len(display_user_msg) > 48:
            initial_title += '...'
        target_thread = AIConversationThread(
            user_id=user_id,
            farm_id=int(farm_id) if farm_id else None,
            title=initial_title,
        )
        db.session.add(target_thread)
        db.session.flush()

    # Retrieve thread history (last 8 messages)
    prior_messages = AIMessage.query.filter_by(thread_id=target_thread.id).order_by(AIMessage.created_at.asc()).all()
    history_turns = []
    for i in range(0, len(prior_messages) - 1, 2):
        u_msg = prior_messages[i]
        a_msg = prior_messages[i + 1] if (i + 1) < len(prior_messages) else None
        if u_msg.role == 'user' and a_msg and a_msg.role == 'assistant':
            history_turns.append({'q': u_msg.content, 'a': a_msg.content})

    # Retrieve rich farm context bundle
    farm_ctx = get_farm_context_bundle(user_id, int(farm_id) if farm_id else target_thread.farm_id)

    # Save User message
    user_ai_msg = AIMessage(
        thread_id=target_thread.id,
        user_id=user_id,
        role='user',
        content=display_user_msg,
        image_url=image_public_url,
        language=language,
    )
    db.session.add(user_ai_msg)

    # Execute Gemini Multimodal Reasoning
    gemini_result = chat_with_gemini(
        user_message=display_user_msg,
        history=history_turns,
        farm_context=farm_ctx,
        language=language,
        image_bytes=image_bytes,
        image_mime_type=mime_type,
    )

    # Save Assistant message
    meta_payload = {
        'quick_summary': gemini_result.get('quick_summary', ''),
        'evidence_used': gemini_result.get('evidence_used', []),
        'provenance': gemini_result.get('provenance', 'Agri Mitra Agent Agronomy'),
        'recommended_actions': gemini_result.get('recommended_actions', []),
        'suggested_followups': gemini_result.get('suggested_followups', []),
        'illustration_prompt': gemini_result.get('illustration_prompt'),
        'provider': gemini_result.get('provider', 'gemini'),
        'is_live': gemini_result.get('is_live', True),
        'fallback_reason': gemini_result.get('fallback_reason'),
    }

    assistant_ai_msg = AIMessage(
        thread_id=target_thread.id,
        user_id=user_id,
        role='assistant',
        content=gemini_result['answer'],
        meta_json=json.dumps(meta_payload),
        language=language,
    )
    db.session.add(assistant_ai_msg)

    # Also log to legacy AIConversation for backward compatibility
    legacy_log = AIConversation(
        user_id=user_id,
        farm_id=(farm_ctx.get('farm') or {}).get('id'),
        user_message=display_user_msg,
        ai_response=gemini_result['answer'],
        language=language,
    )
    db.session.add(legacy_log)

    target_thread.updated_at = datetime.now(timezone.utc)
    db.session.commit()

    return jsonify({
        'thread_id': target_thread.id,
        'user_message': user_ai_msg.to_dict(),
        'assistant_message': assistant_ai_msg.to_dict(),
    })


# =====================================================================
# 3. LEGACY ASK ROUTE (MAINTAINED FOR BACKWARD COMPATIBILITY)
# =====================================================================

@ai_bp.post('/ask')
@jwt_required()
def ask():
    """Legacy endpoint delegating to the unified chat system."""
    data = request.get_json(silent=True) or {}
    message = str(data.get('message', '')).strip()
    if not message:
        return jsonify(error='message is required'), 400

    user_id = _current_user_id()
    farm_id = data.get('farm_id')
    language = str(data.get('language') or 'en')[:20]

    farm_ctx = get_farm_context_bundle(user_id, int(farm_id) if farm_id else None)
    result = chat_with_gemini(
        user_message=message,
        history=[],
        farm_context=farm_ctx,
        language=language,
    )

    conversation = AIConversation(
        user_id=user_id,
        farm_id=(farm_ctx.get('farm') or {}).get('id'),
        user_message=message,
        ai_response=result['answer'],
        language=language,
    )
    db.session.add(conversation)
    db.session.commit()

    return jsonify(
        answer=result['answer'],
        provider=result['provider'],
        fallback_reason=result['fallback_reason'],
        conversation_id=conversation.id,
    )


# =====================================================================
# 4. CROP IMAGE ANALYSIS
# =====================================================================

@ai_bp.post('/analyze-image')
@jwt_required()
def analyze_image():
    """Multimodal photo examination with persistent URL and structured diagnostic checks."""
    user_id = _current_user_id()
    image_bytes, mime_type, error = _validate_image_upload(request.files.get('image'))
    if error or image_bytes is None or mime_type is None:
        return error or (jsonify(error='Valid image file required.'), 400)

    farm_id = request.form.get('farm_id')
    description = str(request.form.get('description') or '').strip()[:600]
    language = str(request.form.get('language') or 'en')[:20]

    # Save uploaded image file
    saved_url = _save_uploaded_image(image_bytes, mime_type)

    farm_ctx = get_farm_context_bundle(user_id, int(farm_id) if farm_id else None)
    prompt_text = description or 'Please inspect this crop photograph, identify visible symptoms and suggest safe checks.'

    gemini_result = chat_with_gemini(
        user_message=prompt_text,
        history=[],
        farm_context=farm_ctx,
        language=language,
        image_bytes=image_bytes,
        image_mime_type=mime_type,
    )

    # Call legacy analyze image for structured observation fields
    try:
        legacy_res = legacy_analyze_image(
            image_bytes,
            mime_type,
            description,
            farm_ctx.get('text_summary'),
            language,
        )
    except Exception:
        legacy_res = {
            'possible_issue': 'Observation generated',
            'observation': gemini_result['quick_summary'] or gemini_result['answer'][:200],
            'observations': gemini_result.get('evidence_used', []),
            'checks': ['Inspect leaf undersides', 'Ensure soil is neither waterlogged nor dry', 'Consult local KVK before chemical treatment'],
            'ai_notice': 'Visual photo observation, not a confirmed laboratory diagnosis.',
            'provider': gemini_result['provider'],
            'fallback_reason': gemini_result.get('fallback_reason'),
        }

    legacy_res['image_url'] = saved_url
    legacy_res['markdown_answer'] = gemini_result['answer']
    legacy_res['recommended_actions'] = [
        {
            'title': 'Record Crop Observation in Crop Monitor',
            'description': 'Save this photo and notes to your active Crop Cycle progress log.',
            'action_type': 'save_crop_observation',
            'payload': {
                'symptoms': legacy_res.get('possible_issue', 'Leaf inspection'),
                'plant_condition': 'Needs Attention',
                'field_notes': description or 'Photo analyzed via Agri Mitra AI Assistant.',
                'image_url': saved_url,
            }
        }
    ]

    return jsonify(legacy_res)


# =====================================================================
# 5. EDUCATIONAL ILLUSTRATION GENERATION
# =====================================================================

@ai_bp.post('/generate-image')
@jwt_required()
def generate_illustration_endpoint():
    """Generate educational visual farming diagram with persistent URL."""
    data = request.get_json(silent=True) or {}
    prompt = str(data.get('prompt') or '').strip()
    if not prompt:
        return jsonify(error='prompt is required'), 400
    if len(prompt) > 2000:
        return jsonify(error='Prompt must be 2,000 characters or fewer.'), 413

    result = handle_generate_illustration(prompt)
    return jsonify(result)


# =====================================================================
# 6. 360° "ANALYZE MY FARM" ACTION
# =====================================================================

@ai_bp.post('/analyze-farm')
@jwt_required()
def analyze_farm_action():
    """Execute complete 360° farm health diagnosis across all active farm records."""
    user_id = _current_user_id()
    data = request.get_json(silent=True) or {}
    farm_id = data.get('farm_id')
    language = str(data.get('language') or 'en')[:20]

    farm_ctx = get_farm_context_bundle(user_id, int(farm_id) if farm_id else None)
    if not farm_ctx.get('has_farm'):
        return jsonify(error='Please select a valid farm for analysis.'), 400

    report = analyze_full_farm(farm_ctx, language)
    return jsonify(report)


# =====================================================================
# 7. ACTION EXECUTION (CALENDAR, OBSERVATION, ADVICE)
# =====================================================================

@ai_bp.post('/execute-action')
@jwt_required()
def execute_action():
    """Confirm and execute an action proposed by the AI Assistant."""
    user_id = _current_user_id()
    data = request.get_json(silent=True) or {}
    action_type = data.get('action_type')
    payload = data.get('payload') or {}
    farm_id = data.get('farm_id')

    if not action_type:
        return jsonify(error='action_type is required'), 400

    target_farm = None
    if farm_id:
        try:
            target_farm = Farm.query.filter_by(id=int(farm_id), user_id=user_id).first()
        except (ValueError, TypeError):
            pass
    if not target_farm:
        target_farm = Farm.query.filter_by(user_id=user_id, is_active=True).first() or Farm.query.filter_by(user_id=user_id).first()

    # 1. Add Calendar Task
    if action_type == 'add_calendar_task':
        if not target_farm:
            return jsonify(error='Please select or add a farm before scheduling activities.'), 400

        title = str(payload.get('title') or 'Scheduled Farm Activity').strip()[:150]
        act_type = str(payload.get('activity_type') or 'general').strip()[:50]
        act_date_str = str(payload.get('activity_date') or date.today().strftime('%Y-%m-%d'))[:10]
        try:
            act_date = datetime.strptime(act_date_str, '%Y-%m-%d').date()
        except ValueError:
            act_date = date.today() + timedelta(days=1)

        task = CalendarActivity(
            farm_id=target_farm.id,
            title=title,
            activity_type=act_type,
            activity_date=act_date,
            description=str(payload.get('description') or 'Scheduled via Agri Mitra AI Assistant')[:500],
            status='pending',
        )
        db.session.add(task)
        db.session.commit()
        return jsonify({
            'success': True,
            'message': f"Added '{title}' to your farming calendar for {act_date.strftime('%B %d, %Y')}.",
            'task_id': task.id,
        })

    # 2. Save Crop Observation
    elif action_type == 'save_crop_observation':
        if not target_farm:
            return jsonify(error='Please select or add a farm before recording crop observations.'), 400

        target_cycle = None
        if target_farm.crop_cycles:
            target_cycle = next((c for c in target_farm.crop_cycles if c.status not in ('completed', 'cancelled')), target_farm.crop_cycles[0])

        obs = FieldCropProgress(
            farm_id=target_farm.id,
            crop_cycle_id=target_cycle.id if target_cycle else None,
            growth_stage=str(payload.get('growth_stage') or (target_cycle.growth_stage if target_cycle else 'Vegetative'))[:80],
            plant_condition=str(payload.get('plant_condition') or 'Monitored')[:80],
            symptoms=str(payload.get('symptoms') or '')[:3000],
            field_notes=str(payload.get('field_notes') or 'Observation recorded via AI Assistant')[:3000],
            image_url=str(payload.get('image_url') or '')[:500] or None,
            recorded_on=date.today(),
        )
        db.session.add(obs)
        db.session.commit()
        return jsonify({
            'success': True,
            'message': f"Saved crop observation to {target_cycle.crop_name if target_cycle else 'your farm records'}.",
            'observation_id': obs.id,
        })

    # 3. Save Advice
    elif action_type == 'save_advice':
        title = str(payload.get('title') or 'Agronomic Advice').strip()[:200]
        text_content = str(payload.get('advice_text') or '').strip()
        if not text_content:
            return jsonify(error='advice_text is required'), 400

        saved = AISavedAdvice(
            user_id=user_id,
            farm_id=int(farm_id) if farm_id else None,
            title=title,
            advice_text=text_content,
            category=str(payload.get('category') or 'general')[:80],
            crop_name=str(payload.get('crop_name') or '')[:100] or None,
            source=str(payload.get('source') or 'Agri Mitra Agent')[:100],
        )
        db.session.add(saved)
        db.session.commit()
        return jsonify({
            'success': True,
            'message': f"Saved advice '{title}' to your bookmarks.",
            'saved_id': saved.id,
        })

    return jsonify(error=f"Unsupported action type: {action_type}"), 400


# =====================================================================
# 8. SAVED ADVICE BOOKMARKS
# =====================================================================

@ai_bp.get('/saved-advice')
@jwt_required()
def get_saved_advice():
    """Retrieve bookmarked advice for the farmer."""
    user_id = _current_user_id()
    records = AISavedAdvice.query.filter_by(user_id=user_id).order_by(AISavedAdvice.created_at.desc()).all()
    return jsonify([r.to_dict() for r in records])


@ai_bp.delete('/saved-advice/<int:advice_id>')
@jwt_required()
def delete_saved_advice(advice_id: int):
    """Delete a bookmarked advice record."""
    user_id = _current_user_id()
    record = AISavedAdvice.query.filter_by(id=advice_id, user_id=user_id).first()
    if not record:
        return jsonify(error='Record not found or unauthorized.'), 404

    db.session.delete(record)
    db.session.commit()
    return jsonify(success=True, message='Advice removed from bookmarks.')


# =====================================================================
# 9. LIVE FARM CONTEXT PANEL ENDPOINT
# =====================================================================

@ai_bp.get('/farm-context/<int:farm_id>')
@jwt_required()
def get_live_farm_context(farm_id: int):
    """Retrieve live condition cards for the context drawer in the AI assistant."""
    user_id = _current_user_id()
    bundle = get_farm_context_bundle(user_id, farm_id)
    return jsonify(bundle)
