"""Crop Monitor endpoints: crop cycles, journey stage plans, checkpoints,
field observations and crop images.

Every private operation verifies that the crop cycle belongs to a farm owned
by the authenticated farmer. A client-supplied user id is never trusted; the
identity always comes from the JWT.
"""

from __future__ import annotations

import json
import os
import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Any, Dict, List, Optional

from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required
from PIL import Image, UnidentifiedImageError

from ..extensions import db
from ..models import (
    CalendarActivity,
    Crop,
    CropCycle,
    CropImage,
    CropStageProgress,
    Expense,
    Farm,
    FieldCropProgress,
    HarvestRecord,
    Sale,
    SensorReading,
)
from .stage_plans import get_stage_plan

crops_bp = Blueprint('crops', __name__)

VALID_STATUSES = {
    'planned',
    'growing',
    'flowering',
    'fruiting',
    'harvesting',
    'completed',
    'harvested',
    'cancelled',
}

TERMINAL_STATUSES = {'completed', 'harvested', 'cancelled'}

MAX_FIELD_LENGTHS = {
    'crop_name': 100,
    'variety': 100,
    'cultivation_method': 80,
    'notes': 5000,
    'growth_stage': 80,
    'plant_condition': 80,
    'symptoms': 3000,
    'soil_notes': 2000,
    'field_notes': 3000,
    'caption': 500,
}

IMAGE_MIME_EXTENSIONS = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
}
MAX_IMAGE_BYTES = 5 * 1024 * 1024


def current_user_id() -> int:
    return int(get_jwt_identity())


def number(value: Any) -> Optional[float]:
    if isinstance(value, Decimal):
        return float(value)
    if value is None:
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def iso_date(value: Any) -> Optional[str]:
    return value.isoformat() if value else None


def iso_datetime(value: Any) -> Optional[str]:
    return value.isoformat() if value else None


def parse_date(value: Any, field: str, errors: Dict[str, str], required: bool = False) -> Optional[date]:
    """Parse an ISO date string. Returns a date or None and records errors."""
    if value in (None, ''):
        if required:
            errors[field] = 'Date is required.'
        return None
    if isinstance(value, date):
        return value
    try:
        return datetime.strptime(str(value).strip(), '%Y-%m-%d').date()
    except (TypeError, ValueError):
        errors[field] = 'Enter a valid date (YYYY-MM-DD).'
        return None


def parse_datetime(value: Any, field: str, errors: Dict[str, str]) -> Optional[datetime]:
    if value in (None, ''):
        return None
    try:
        parsed = datetime.fromisoformat(str(value).strip().replace('Z', '+00:00'))
        if parsed.tzinfo is not None:
            parsed = parsed.replace(tzinfo=None)
        return parsed
    except (TypeError, ValueError):
        errors[field] = 'Enter a valid date and time.'
        return None


def owned_farm(user_id: int, farm_id: Any) -> Optional[Farm]:
    if farm_id is None:
        return None
    try:
        farm_id = int(farm_id)
    except (TypeError, ValueError):
        return None
    return Farm.query.filter_by(id=farm_id, user_id=user_id).first()


def owned_cycle(user_id: int, cycle_id: int) -> Optional[CropCycle]:
    return (
        CropCycle.query.join(Farm, CropCycle.farm_id == Farm.id)
        .filter(CropCycle.id == cycle_id, Farm.user_id == user_id)
        .first()
    )


def crop_display_name(cycle: CropCycle) -> str:
    return cycle.crop_name or (cycle.crop.name if cycle.crop else None) or 'Unknown crop'


def ensure_cycle_stages(cycle: CropCycle) -> List[CropStageProgress]:
    """Initialize or load the stage progress records for a crop cycle."""
    existing_stages = (
        CropStageProgress.query.filter_by(crop_cycle_id=cycle.id)
        .order_by(CropStageProgress.stage_order.asc())
        .all()
    )
    if existing_stages:
        return existing_stages

    # Generate initial stage snapshot from the crop stage plan
    templates = get_stage_plan(crop_display_name(cycle))
    created = []
    for idx, tpl in enumerate(templates):
        # First stage defaults to in_progress if cycle is not terminal
        initial_status = 'in_progress' if (idx == 0 and cycle.status not in TERMINAL_STATUSES) else 'upcoming'
        started_time = datetime.utcnow() if initial_status == 'in_progress' else None

        # Build initial checklist state
        checklists_state = [
            {
                'id': item['id'],
                'label': item['label'],
                'required': bool(item.get('required', True)),
                'help_text': item.get('help_text', ''),
                'completed': False,
                'completed_at': None,
            }
            for item in tpl.get('checklists', [])
        ]

        stage = CropStageProgress(
            crop_cycle_id=cycle.id,
            stage_key=tpl['stage_key'],
            stage_order=tpl.get('stage_order', idx + 1),
            stage_name=tpl['stage_name'],
            description=tpl.get('description', ''),
            status=initial_status,
            started_at=started_time,
            checklists_json=json.dumps(checklists_state),
        )
        db.session.add(stage)
        created.append(stage)

    db.session.commit()
    return created


def parse_checklists(stage: CropStageProgress) -> List[Dict[str, Any]]:
    if not stage.checklists_json:
        return []
    try:
        data = json.loads(stage.checklists_json)
        return data if isinstance(data, list) else []
    except Exception:
        return []


def serialize_stage(stage: CropStageProgress) -> Dict[str, Any]:
    checklists = parse_checklists(stage)
    required_items = [c for c in checklists if c.get('required', True)]
    completed_required = [c for c in required_items if c.get('completed')]
    total_completed = [c for c in checklists if c.get('completed')]

    progress_percent = (
        round((len(completed_required) / len(required_items)) * 100)
        if required_items else (100 if stage.status == 'completed' else 0)
    )

    return {
        'id': stage.id,
        'crop_cycle_id': stage.crop_cycle_id,
        'stage_key': stage.stage_key,
        'stage_order': stage.stage_order,
        'stage_name': stage.stage_name,
        'description': stage.description,
        'status': stage.status,
        'started_at': iso_datetime(stage.started_at),
        'completed_at': iso_datetime(stage.completed_at),
        'checklists': checklists,
        'required_count': len(required_items),
        'required_completed_count': len(completed_required),
        'total_checklists_count': len(checklists),
        'total_completed_count': len(total_completed),
        'progress_percent': progress_percent,
        'observation_notes': stage.observation_notes,
        'plant_condition': stage.plant_condition,
        'soil_condition': stage.soil_condition,
        'seedlings_emerged': stage.seedlings_emerged,
        'created_at': iso_datetime(stage.created_at),
        'updated_at': iso_datetime(stage.updated_at),
    }


def serialize_observation(observation: FieldCropProgress) -> Dict[str, Any]:
    return {
        'id': observation.id,
        'crop_cycle_id': observation.crop_cycle_id,
        'recorded_on': iso_date(observation.recorded_on),
        'recorded_at': iso_datetime(observation.recorded_at or observation.created_at),
        'growth_stage': observation.growth_stage,
        'plant_condition': observation.plant_condition,
        'symptoms': observation.symptoms,
        'soil_notes': observation.soil_notes,
        'field_notes': observation.field_notes,
        'notes': observation.notes,
        'follow_up_date': iso_date(observation.follow_up_date),
        'health_score': number(observation.health_score),
        'soil_moisture': number(observation.soil_moisture),
        'image_url': observation.image_url,
        'created_at': iso_datetime(observation.created_at),
    }


def serialize_image(image: CropImage) -> Dict[str, Any]:
    url = f'/static/crop_images/{image.filename}' if image.filename else (image.image_url or '')
    img_d = image.image_date or (image.created_at.date() if image.created_at else None)
    return {
        'id': image.id,
        'crop_cycle_id': image.crop_cycle_id,
        'filename': image.filename,
        'url': url,
        'caption': image.caption,
        'image_date': iso_date(img_d),
        'created_at': iso_datetime(image.created_at),
    }


def serialize_activity(activity: CalendarActivity) -> Dict[str, Any]:
    return {
        'id': activity.id,
        'title': activity.title,
        'description': activity.description,
        'activity_date': iso_date(activity.activity_date),
        'priority': activity.priority,
        'status': activity.status,
        'crop_cycle_id': activity.crop_cycle_id,
        'completed_at': iso_datetime(activity.completed_at),
    }


def serialize_harvest(harvest: HarvestRecord) -> Dict[str, Any]:
    selling_price = number(harvest.selling_price)
    qty = number(harvest.quantity) or 0.0
    tot_rev = number(harvest.total_revenue)
    if tot_rev is None and selling_price is not None:
        tot_rev = round(selling_price * qty, 2)
    return {
        'id': harvest.id,
        'farm_id': harvest.farm_id,
        'crop_cycle_id': harvest.crop_cycle_id,
        'harvest_date': iso_date(harvest.harvest_date),
        'quantity': qty,
        'quantity_harvested': qty,
        'unit': harvest.unit or 'kg',
        'quality_grade': harvest.quality_grade,
        'losses_quantity': number(harvest.losses_quantity) or 0.0,
        'selling_price': selling_price,
        'total_revenue': tot_rev,
        'buyer_or_mandi': harvest.buyer_or_mandi,
        'notes': harvest.notes,
        'created_at': iso_datetime(harvest.created_at),
    }


def serialize_expense(expense: Expense) -> Dict[str, Any]:
    return {
        'id': expense.id,
        'farm_id': expense.farm_id,
        'crop_cycle_id': expense.crop_cycle_id,
        'category': expense.category,
        'description': expense.description,
        'amount': number(expense.amount) or 0.0,
        'expense_date': iso_date(expense.expense_date),
        'created_at': iso_datetime(expense.created_at),
    }


def farmer_observations(observations: List[FieldCropProgress]) -> List[Dict[str, Any]]:
    """Attention items that come directly from what the farmer recorded."""
    items = []
    for obs in observations:
        concerns = []
        if obs.symptoms and obs.symptoms.strip():
            concerns.append(obs.symptoms.strip())
        if obs.plant_condition and obs.plant_condition.strip().lower() not in (
            'healthy', 'good', 'normal', 'ok', 'fine', 'not checked', 'not_checked'
        ):
            concerns.append(obs.plant_condition.strip())
        if concerns:
            items.append({
                'level': 'warning' if any('rot' in c.lower() or 'damage' in c.lower() or 'wilt' in c.lower() for c in concerns) else 'info',
                'date': iso_date(obs.recorded_on),
                'message': ' · '.join(concerns)[:500],
                'stage': obs.growth_stage,
            })
    return items


def rule_flags(
    cycle: CropCycle,
    observations: List[FieldCropProgress],
    activities: List[CalendarActivity],
    stages: Optional[List[CropStageProgress]] = None
) -> List[Dict[str, Any]]:
    """Rule-based attention flags computed from real stored data only."""
    flags = []
    today = date.today()
    active = cycle.status not in TERMINAL_STATUSES

    if active and cycle.planting_date and not observations:
        flags.append({
            'level': 'info',
            'message': 'No field observations recorded yet for this crop cycle.',
        })

    if active and cycle.expected_harvest_date:
        days_remaining = (cycle.expected_harvest_date - today).days
        if days_remaining < 0:
            flags.append({
                'level': 'warning',
                'message': f'Expected harvest date ({cycle.expected_harvest_date.isoformat()}) has passed and the cycle is still open.',
            })
        elif days_remaining <= 14:
            flags.append({
                'level': 'info',
                'message': f'Crop is approaching expected harvest in {days_remaining} day(s). Prepare storage and mandi transport.',
            })

    pending_follow_ups = [
        obs for obs in observations
        if obs.follow_up_date and obs.follow_up_date < today
    ]
    if pending_follow_ups:
        latest = max(obs.follow_up_date for obs in pending_follow_ups)
        flags.append({
            'level': 'warning',
            'message': f'A follow-up field check dated {latest.isoformat()} is overdue. Inspect the crop and record a new observation.',
        })

    overdue_activities = [
        activity for activity in activities
        if activity.status != 'completed'
        and activity.activity_date and activity.activity_date < today
    ]
    if overdue_activities:
        flags.append({
            'level': 'warning',
            'message': f'{len(overdue_activities)} linked calendar task(s) are past their scheduled date and still open.',
        })

    if stages:
        active_stage = next((s for s in stages if s.status == 'in_progress'), None)
        if active_stage:
            checklists = parse_checklists(active_stage)
            uncompleted_required = [c for c in checklists if c.get('required', True) and not c.get('completed')]
            if uncompleted_required:
                flags.append({
                    'level': 'info',
                    'message': f'Current checkpoint "{active_stage.stage_name}" has {len(uncompleted_required)} required action(s) remaining.',
                })

    return flags


def calculate_journey_progress(stages: List[CropStageProgress]) -> Dict[str, Any]:
    """Calculate overall journey progress and checkpoints from persistent stage records."""
    if not stages:
        return {
            'overall_progress_percent': 0,
            'completed_stages_count': 0,
            'total_stages_count': 0,
            'completed_checkpoints_count': 0,
            'total_checkpoints_count': 0,
            'active_stage_name': None,
            'active_stage_key': None,
        }

    total_stages = len(stages)
    completed_stages = sum(1 for s in stages if s.status == 'completed')
    active_stage = next((s for s in stages if s.status == 'in_progress'), None)

    total_req_items = 0
    completed_req_items = 0

    for s in stages:
        checklists = parse_checklists(s)
        req = [c for c in checklists if c.get('required', True)]
        total_req_items += len(req)
        completed_req_items += sum(1 for c in req if c.get('completed'))

    # Weighted calculation: 60% based on stages completed + 40% based on item checklist completion
    if total_req_items > 0:
        stage_fraction = completed_stages / total_stages
        item_fraction = completed_req_items / total_req_items
        progress_val = round((stage_fraction * 0.6 + item_fraction * 0.4) * 100)
    else:
        progress_val = round((completed_stages / total_stages) * 100)

    # Cap between 0 and 100
    progress_val = max(0, min(100, progress_val))

    return {
        'overall_progress_percent': progress_val,
        'completed_stages_count': completed_stages,
        'total_stages_count': total_stages,
        'completed_checkpoints_count': completed_req_items,
        'total_checkpoints_count': total_req_items,
        'active_stage_name': active_stage.stage_name if active_stage else (stages[-1].stage_name if completed_stages == total_stages else stages[0].stage_name),
        'active_stage_key': active_stage.stage_key if active_stage else (stages[-1].stage_key if completed_stages == total_stages else stages[0].stage_key),
    }


def compute_derived_status(cycle: CropCycle, attention_items: List[Dict[str, Any]]) -> str:
    """Derive status strictly from real records and defined agronomic rules."""
    today = date.today()
    if cycle.status in ('completed', 'harvested') or cycle.actual_harvest_date:
        return 'Completed'
    has_warning = any(item.get('level') in ('warning', 'error') for item in attention_items)
    if has_warning:
        return 'Needs Attention'
    if cycle.expected_harvest_date and 0 <= (cycle.expected_harvest_date - today).days <= 7:
        return 'Ready for Harvest'
    if cycle.planting_date and cycle.planting_date <= today:
        return 'Growing'
    return 'Planned'


def compute_next_checkpoint(stages: List[CropStageProgress], upcoming_activity: Optional[CalendarActivity]) -> Dict[str, Any]:
    """Find the next actionable task or checkpoint milestone."""
    active_stage = next((s for s in stages if s.status == 'in_progress'), None)
    if active_stage:
        checklists = parse_checklists(active_stage)
        uncompleted_req = [c for c in checklists if c.get('required', True) and not c.get('completed')]
        if uncompleted_req:
            return {
                'stage_name': active_stage.stage_name,
                'task': uncompleted_req[0].get('label', ''),
                'type': 'checkpoint',
                'required': True,
            }
        uncompleted_opt = [c for c in checklists if not c.get('completed')]
        if uncompleted_opt:
            return {
                'stage_name': active_stage.stage_name,
                'task': uncompleted_opt[0].get('label', ''),
                'type': 'checkpoint',
                'required': False,
            }
        return {
            'stage_name': active_stage.stage_name,
            'task': f'Complete milestone: {active_stage.stage_name}',
            'type': 'milestone',
            'required': True,
        }

    upcoming_stage = next((s for s in stages if s.status == 'upcoming'), None)
    if upcoming_stage:
        return {
            'stage_name': upcoming_stage.stage_name,
            'task': f'Start stage: {upcoming_stage.stage_name}',
            'type': 'stage',
            'required': True,
        }

    if upcoming_activity:
        return {
            'stage_name': 'Scheduled Task',
            'task': upcoming_activity.title,
            'type': 'activity',
            'required': False,
        }

    return {
        'stage_name': 'All Checkpoints Done',
        'task': 'Crop ready for harvest or cycle completed',
        'type': 'completed',
        'required': False,
    }


def compile_cycle_alerts(
    cycle: CropCycle,
    observations: List[FieldCropProgress],
    activities: List[CalendarActivity],
    stages: Optional[List[CropStageProgress]] = None,
    live_sensor: Optional[Dict[str, Any]] = None,
) -> List[Dict[str, Any]]:
    alerts = []
    today = date.today()
    c_name = crop_display_name(cycle)

    # 1. Live Arduino Sensor Threshold Alerts
    if live_sensor and live_sensor.get('reading'):
        reading = live_sensor['reading']
        soil_moisture = reading.get('soil_moisture')
        temperature = reading.get('temperature')

        if soil_moisture is not None:
            if soil_moisture < 20:
                alerts.append({
                    'id': f'sensor-soil-low-{cycle.id}',
                    'type': 'sensor',
                    'level': 'critical',
                    'title': 'Critically Low Soil Moisture',
                    'message': f'Arduino sensor reading {soil_moisture}% soil moisture. Immediate irrigation needed for {c_name}.',
                    'date': iso_date(today),
                    'action': 'Schedule Irrigation',
                })
            elif soil_moisture > 80:
                alerts.append({
                    'id': f'sensor-soil-high-{cycle.id}',
                    'type': 'sensor',
                    'level': 'warning',
                    'title': 'High Soil Moisture / Waterlogging Risk',
                    'message': f'Sensor reading {soil_moisture}% soil moisture. Hold off irrigation to protect {c_name} roots.',
                    'date': iso_date(today),
                    'action': 'Pause Watering',
                })

        if temperature is not None:
            if temperature > 38:
                alerts.append({
                    'id': f'sensor-temp-high-{cycle.id}',
                    'type': 'sensor',
                    'level': 'warning',
                    'title': 'Heat Stress Warning',
                    'message': f'Ambient temperature at {temperature}°C exceeds optimal threshold for {c_name}. Ensure mulch & shading.',
                    'date': iso_date(today),
                    'action': 'Inspect Crop',
                })
            elif temperature < 12:
                alerts.append({
                    'id': f'sensor-temp-low-{cycle.id}',
                    'type': 'sensor',
                    'level': 'warning',
                    'title': 'Cold Temperature Advisory',
                    'message': f'Ambient temperature at {temperature}°C may slow development of {c_name}.',
                    'date': iso_date(today),
                    'action': 'Monitor Growth',
                })

    # 2. Overdue Calendar Tasks
    overdue_tasks = [
        a for a in activities
        if a.status != 'completed' and a.activity_date and a.activity_date < today
    ]
    if overdue_tasks:
        alerts.append({
            'id': f'calendar-overdue-{cycle.id}',
            'type': 'calendar',
            'level': 'warning',
            'title': f'{len(overdue_tasks)} Overdue Task(s)',
            'message': f'"{overdue_tasks[0].title}" was scheduled for {overdue_tasks[0].activity_date.isoformat()}. Complete pending tasks.',
            'date': iso_date(today),
            'action': 'View Calendar',
        })

    # 3. Harvest Approaching / Due
    if cycle.expected_harvest_date and cycle.status not in TERMINAL_STATUSES:
        days_left = (cycle.expected_harvest_date - today).days
        if days_left < 0:
            alerts.append({
                'id': f'harvest-overdue-{cycle.id}',
                'type': 'harvest',
                'level': 'warning',
                'title': 'Expected Harvest Date Passed',
                'message': f'Expected harvest on {cycle.expected_harvest_date.isoformat()} has passed. Record harvest or update target date.',
                'date': iso_date(today),
                'action': 'Record Harvest',
            })
        elif days_left <= 7:
            alerts.append({
                'id': f'harvest-nearing-{cycle.id}',
                'type': 'harvest',
                'level': 'info',
                'title': f'Harvest in {days_left} day(s)',
                'message': f'{c_name} is nearing maturity. Check mandi prices and arrange transport crates.',
                'date': iso_date(today),
                'action': 'Check Mandi Prices',
            })

    # 4. Field Observation Concerns
    recent_concerns = [
        obs for obs in observations
        if obs.symptoms or (obs.plant_condition and obs.plant_condition.lower() in ('wilting', 'yellowing', 'pest damaged', 'fungal infection'))
    ]
    if recent_concerns:
        latest = recent_concerns[0]
        desc = latest.symptoms or latest.plant_condition
        alerts.append({
            'id': f'obs-symptom-{latest.id}',
            'type': 'observation',
            'level': 'warning',
            'title': f'Field Concern: {latest.plant_condition or "Symptoms"}',
            'message': f'Noticed on {iso_date(latest.recorded_on)}: "{desc}". Review care advice.',
            'date': iso_date(latest.recorded_on),
            'action': 'Ask AI Agronomist',
        })

    return alerts


def serialize_cycle(cycle: CropCycle) -> Dict[str, Any]:
    """Lightweight serialization used by the list view and cards."""
    observations = cycle.progress_records
    activities = cycle.activities
    harvests = cycle.harvests
    expenses = cycle.expenses
    images = cycle.images
    stages = cycle.stages

    latest_observation = (
        max(observations, key=lambda obs: (obs.recorded_on, obs.created_at))
        if observations else None
    )

    upcoming_activity = None
    pending = [
        activity for activity in activities
        if activity.status != 'completed' and activity.activity_date is not None
    ]
    if pending:
        upcoming_activity = min(
            pending,
            key=lambda activity: activity.activity_date,
        )

    attention_items = (
        farmer_observations(observations)
        + rule_flags(cycle, observations, activities, stages)
    )

    journey_metrics = calculate_journey_progress(stages)

    cover_image_url = None
    if images:
        valid_images = [img for img in images if img.filename or img.image_url]
        if valid_images:
            latest_img = max(
                valid_images,
                key=lambda img: (
                    img.image_date or date.min,
                    img.created_at or datetime.min,
                ),
            )
            cover_image_url = (
                f'/static/crop_images/{latest_img.filename}'
                if latest_img.filename
                else latest_img.image_url
            )

    derived_status = compute_derived_status(cycle, attention_items)
    next_checkpoint = compute_next_checkpoint(stages, upcoming_activity)

    today = date.today()
    days_since_planting = max(0, (today - cycle.planting_date).days) if cycle.planting_date else 0
    days_to_harvest = (cycle.expected_harvest_date - today).days if cycle.expected_harvest_date else None

    total_expenses = round(sum(float(exp.amount or 0) for exp in (expenses or [])), 2)
    total_harvest_quantity = round(sum(float(h.quantity or 0) for h in (harvests or [])), 2)
    total_losses_quantity = round(sum(float(h.losses_quantity or 0) for h in (harvests or [])), 2)
    total_revenue = round(sum(float(h.total_revenue or (float(h.selling_price or 0) * float(h.quantity or 0))) for h in (harvests or [])), 2)
    net_profit = round(total_revenue - total_expenses, 2)
    area_val = float(cycle.area_planted) if cycle.area_planted else 0.0
    yield_per_acre = round(total_harvest_quantity / area_val, 2) if area_val > 0 else None
    average_selling_price = round(total_revenue / total_harvest_quantity, 2) if total_harvest_quantity > 0 else None

    from services.crop_art_service import get_crop_illustration
    c_key = cycle.crop_name or (cycle.crop.name if cycle.crop else 'wheat')
    active_st_key = next((s.stage_key for s in (stages or []) if s.status == 'in_progress'), 'default')
    illustration = get_crop_illustration(c_key, active_st_key)

    return {
        'id': cycle.id,
        'farm_id': cycle.farm_id,
        'farm_name': cycle.farm.farm_name if cycle.farm else None,
        'crop_id': cycle.crop_id,
        'crop_name': crop_display_name(cycle),
        'variety': cycle.variety,
        'field_name': cycle.field_name,
        'area_planted': number(cycle.area_planted),
        'area_unit': cycle.area_unit or 'Acres',
        'planting_method': cycle.planting_method,
        'seed_source': cycle.seed_source,
        'cultivation_method': cycle.cultivation_method,
        'irrigation_method': cycle.irrigation_method,
        'target_yield': number(cycle.target_yield),
        'target_yield_unit': cycle.target_yield_unit or 'quintals',
        'growth_duration_days': cycle.growth_duration_days,
        'planting_date': iso_date(cycle.planting_date),
        'expected_harvest_date': iso_date(cycle.expected_harvest_date),
        'actual_harvest_date': iso_date(cycle.actual_harvest_date),
        'days_since_planting': days_since_planting,
        'days_to_harvest': days_to_harvest,
        'status': cycle.status,
        'derived_status': derived_status,
        'notes': cycle.notes,
        'cover_image_url': cover_image_url,
        'illustration': illustration,
        'illustration_url': illustration.get('image_url'),
        'has_farmer_photo': bool(cover_image_url),
        'created_at': iso_datetime(cycle.created_at),
        'updated_at': iso_datetime(cycle.updated_at),
        'latest_observation': (
            serialize_observation(latest_observation) if latest_observation else None
        ),
        'upcoming_activity': (
            serialize_activity(upcoming_activity) if upcoming_activity else None
        ),
        'next_checkpoint': next_checkpoint,
        'observations_count': len(observations),
        'images_count': len(images),
        'harvest_quantity': total_harvest_quantity,
        'total_losses_quantity': total_losses_quantity,
        'total_expenses': total_expenses,
        'total_revenue': total_revenue,
        'net_profit': net_profit,
        'yield_per_acre': yield_per_acre,
        'average_selling_price': average_selling_price,
        'attention_count': len(attention_items),
        # Journey & Checkpoint metrics
        'progress_percent': journey_metrics['overall_progress_percent'],
        'current_stage_name': journey_metrics['active_stage_name'],
        'completed_checkpoints_count': journey_metrics['completed_checkpoints_count'],
        'total_checkpoints_count': journey_metrics['total_checkpoints_count'],
        'completed_stages_count': journey_metrics['completed_stages_count'],
        'total_stages_count': journey_metrics['total_stages_count'],
    }


def cycle_detail_payload(cycle: CropCycle) -> Dict[str, Any]:
    stages = ensure_cycle_stages(cycle)
    observations = (
        FieldCropProgress.query.filter_by(crop_cycle_id=cycle.id)
        .order_by(FieldCropProgress.recorded_on.desc(), FieldCropProgress.created_at.desc())
        .all()
    )
    images = (
        CropImage.query.filter_by(crop_cycle_id=cycle.id)
        .order_by(CropImage.image_date.desc(), CropImage.created_at.desc())
        .all()
    )
    activities = (
        CalendarActivity.query.filter_by(crop_cycle_id=cycle.id)
        .order_by(CalendarActivity.activity_date.asc())
        .all()
    )
    harvests = (
        HarvestRecord.query.filter_by(crop_cycle_id=cycle.id)
        .order_by(HarvestRecord.harvest_date.desc())
        .all()
    )
    expenses = (
        Expense.query.filter_by(crop_cycle_id=cycle.id)
        .order_by(Expense.expense_date.desc())
        .all()
    )

    journey_metrics = calculate_journey_progress(stages)

    total_expenses = round(sum(float(exp.amount or 0) for exp in expenses), 2)
    total_harvest_quantity = round(sum(float(h.quantity or 0) for h in harvests), 2)
    total_losses_quantity = round(sum(float(h.losses_quantity or 0) for h in harvests), 2)
    total_revenue = round(sum(float(h.total_revenue or (float(h.selling_price or 0) * float(h.quantity or 0))) for h in harvests), 2)
    net_profit = round(total_revenue - total_expenses, 2)
    area_val = float(cycle.area_planted) if cycle.area_planted else 0.0
    yield_per_acre = round(total_harvest_quantity / area_val, 2) if area_val > 0 else None
    average_selling_price = round(total_revenue / total_harvest_quantity, 2) if total_harvest_quantity > 0 else None

    financials = {
        'total_expenses': total_expenses,
        'total_revenue': total_revenue,
        'net_profit': net_profit,
        'total_harvest_quantity': total_harvest_quantity,
        'total_losses_quantity': total_losses_quantity,
        'average_selling_price': average_selling_price,
        'yield_per_acre': yield_per_acre,
        'target_yield': number(cycle.target_yield),
        'target_yield_unit': cycle.target_yield_unit or 'quintals',
        'has_financials': bool(expenses or harvests),
    }

    live_sensor = None
    try:
        from services.arduino_service import get_arduino
        live_sensor = get_arduino().get_status()
    except Exception:
        live_sensor = None

    alerts = compile_cycle_alerts(cycle, observations, activities, stages, live_sensor)

    return {
        'cycle': serialize_cycle(cycle),
        'stages': [serialize_stage(stage) for stage in stages],
        'journey_metrics': journey_metrics,
        'observations': [serialize_observation(obs) for obs in observations],
        'images': [serialize_image(image) for image in images],
        'activities': [serialize_activity(activity) for activity in activities],
        'harvests': [serialize_harvest(harvest) for harvest in harvests],
        'expenses': [serialize_expense(exp) for exp in expenses],
        'financials': financials,
        'live_sensor': live_sensor,
        'alerts': alerts,
        'attention': {
            'farmer_observations': farmer_observations(observations),
            'rule_flags': rule_flags(cycle, observations, activities, stages),
            'alerts': alerts,
            'ai_suggestions': [],
        },
    }


def validate_cycle_payload(data: Dict[str, Any], partial: bool = False) -> Dict[str, str]:
    errors = {}

    if not partial or 'crop_name' in data:
        crop_name = str(data.get('crop_name', '')).strip()
        if not crop_name:
            errors['crop_name'] = 'Crop name is required.'
        elif len(crop_name) > MAX_FIELD_LENGTHS['crop_name']:
            errors['crop_name'] = f'Crop name must be {MAX_FIELD_LENGTHS["crop_name"]} characters or fewer.'

    if 'variety' in data:
        variety = str(data.get('variety', '')).strip()
        if len(variety) > MAX_FIELD_LENGTHS['variety']:
            errors['variety'] = f'Variety must be {MAX_FIELD_LENGTHS["variety"]} characters or fewer.'

    if 'cultivation_method' in data:
        cultivation_method = str(data.get('cultivation_method', '') or '').strip()
        if len(cultivation_method) > MAX_FIELD_LENGTHS['cultivation_method']:
            errors['cultivation_method'] = f'Cultivation method must be {MAX_FIELD_LENGTHS["cultivation_method"]} characters or fewer.'

    if 'notes' in data:
        notes = str(data.get('notes', '')).strip()
        if len(notes) > MAX_FIELD_LENGTHS['notes']:
            errors['notes'] = f'Notes must be {MAX_FIELD_LENGTHS["notes"]} characters or fewer.'

    if 'status' in data and data['status'] not in (None, ''):
        status = str(data['status']).strip()
        if status not in VALID_STATUSES:
            errors['status'] = 'Choose a valid cycle status.'

    planting_date = parse_date(data.get('planting_date'), 'planting_date', errors)
    expected_date = parse_date(data.get('expected_harvest_date'), 'expected_harvest_date', errors)
    if planting_date and expected_date and expected_date < planting_date:
        errors['expected_harvest_date'] = (
            'Expected harvest date must not be before the planting date.'
        )

    return errors


def apply_cycle_fields(cycle: CropCycle, data: Dict[str, Any]) -> None:
    if 'crop_name' in data:
        cycle.crop_name = str(data['crop_name']).strip() or None
    if 'crop_id' in data:
        cycle.crop_id = int(data['crop_id']) if data['crop_id'] else None
    if 'variety' in data:
        cycle.variety = str(data['variety']).strip() or None
    if 'field_name' in data:
        cycle.field_name = str(data['field_name']).strip() or None
    if 'area_planted' in data:
        cycle.area_planted = number(data['area_planted'])
    if 'area_unit' in data:
        cycle.area_unit = str(data['area_unit']).strip() or 'Acres'
    if 'planting_method' in data:
        cycle.planting_method = str(data['planting_method']).strip() or None
    if 'seed_source' in data:
        cycle.seed_source = str(data['seed_source']).strip() or None
    if 'cultivation_method' in data:
        cycle.cultivation_method = str(data['cultivation_method']).strip() or None
    if 'irrigation_method' in data:
        cycle.irrigation_method = str(data['irrigation_method']).strip() or None
    if 'target_yield' in data:
        cycle.target_yield = number(data['target_yield'])
    if 'target_yield_unit' in data:
        cycle.target_yield_unit = str(data['target_yield_unit']).strip() or 'quintals'
    if 'growth_duration_days' in data:
        try:
            cycle.growth_duration_days = int(data['growth_duration_days']) if data['growth_duration_days'] not in (None, '') else None
        except (TypeError, ValueError):
            cycle.growth_duration_days = None
    if 'planting_date' in data:
        cycle.planting_date = parse_date(data.get('planting_date'), 'planting_date', {}) or None
    if 'expected_harvest_date' in data:
        cycle.expected_harvest_date = parse_date(data.get('expected_harvest_date'), 'expected_harvest_date', {}) or None
    if 'actual_harvest_date' in data:
        cycle.actual_harvest_date = parse_date(data.get('actual_harvest_date'), 'actual_harvest_date', {}) or None
    if 'status' in data and data['status'] not in (None, ''):
        cycle.status = str(data['status']).strip()
    if 'notes' in data:
        cycle.notes = str(data['notes']).strip() or None


# ─────────────────────────────────────────────────────────────────────────────
# ROUTES
# ─────────────────────────────────────────────────────────────────────────────

@crops_bp.get('/crops')
@jwt_required()
def crop_catalog():
    crops = Crop.query.filter_by(active=True).order_by(Crop.name.asc()).all()
    return jsonify([{
        'id': crop.id,
        'name': crop.name,
        'scientific_name': crop.scientific_name,
        'category': crop.category,
    } for crop in crops])


@crops_bp.get('/cycles')
@jwt_required()
def list_cycles():
    user_id = current_user_id()
    farms = Farm.query.filter_by(user_id=user_id).order_by(Farm.created_at.asc()).all()
    farm_ids = [farm.id for farm in farms]

    requested_farm_id = request.args.get('farm_id', type=int)
    if requested_farm_id is not None:
        if requested_farm_id not in farm_ids:
            return jsonify(error='Farm not found'), 404
        cycles = (
            CropCycle.query.filter_by(farm_id=requested_farm_id)
            .order_by(CropCycle.created_at.desc())
            .all()
        )
    else:
        cycles = (
            CropCycle.query.filter(CropCycle.farm_id.in_(farm_ids))
            .order_by(CropCycle.created_at.desc())
            .all()
            if farm_ids else []
        )

    # Ensure stages are initialized for all cycles so cards always reflect true checkpoint math
    for c in cycles:
        if not c.stages:
            ensure_cycle_stages(c)

    return jsonify([serialize_cycle(cycle) for cycle in cycles])


@crops_bp.post('/cycles')
@jwt_required()
def create_cycle():
    data = request.get_json(silent=True) or {}
    user_id = current_user_id()

    farm_id = data.get('farm_id')
    farm = owned_farm(user_id, farm_id)
    if farm is None:
        return jsonify(error='Farm not found'), 404

    errors = validate_cycle_payload(data)
    if errors:
        return jsonify(error='Please correct the crop cycle details.', fields=errors), 400

    cycle = CropCycle(farm_id=farm.id, status=data.get('status') or 'planned')
    apply_cycle_fields(cycle, data)
    db.session.add(cycle)
    db.session.commit()

    # Automatically initialize the appropriate crop-stage tracking plan!
    ensure_cycle_stages(cycle)

    return jsonify(serialize_cycle(cycle)), 201


@crops_bp.get('/cycles/<int:cycle_id>')
@jwt_required()
def get_cycle(cycle_id: int):
    cycle = owned_cycle(current_user_id(), cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404
    return jsonify(cycle_detail_payload(cycle))


@crops_bp.put('/cycles/<int:cycle_id>')
@jwt_required()
def update_cycle(cycle_id: int):
    cycle = owned_cycle(current_user_id(), cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404

    data = request.get_json(silent=True) or {}
    errors = validate_cycle_payload(data, partial=True)
    if errors:
        return jsonify(error='Please correct the crop cycle details.', fields=errors), 400

    apply_cycle_fields(cycle, data)
    db.session.commit()
    return jsonify(serialize_cycle(cycle))


@crops_bp.patch('/cycles/<int:cycle_id>/status')
@jwt_required()
def update_cycle_status(cycle_id: int):
    cycle = owned_cycle(current_user_id(), cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404

    data = request.get_json(silent=True) or {}
    status = str(data.get('status', '')).strip()
    if status not in VALID_STATUSES:
        return jsonify(
            error='Choose a valid cycle status.',
            fields={'status': 'Choose a valid cycle status.'},
        ), 400

    cycle.status = status
    if status == 'harvested' and cycle.actual_harvest_date is None:
        cycle.actual_harvest_date = date.today()

    db.session.commit()
    return jsonify(serialize_cycle(cycle))


@crops_bp.delete('/cycles/<int:cycle_id>')
@jwt_required()
def delete_cycle(cycle_id: int):
    cycle = owned_cycle(current_user_id(), cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404

    db.session.delete(cycle)
    db.session.commit()
    return jsonify(message='Crop cycle deleted successfully')


# ─────────────────────────────────────────────────────────────────────────────
# CROP JOURNEY & STAGE CHECKPOINT ENDPOINTS
# ─────────────────────────────────────────────────────────────────────────────

@crops_bp.get('/cycles/<int:cycle_id>/journey')
@jwt_required()
def get_cycle_journey(cycle_id: int):
    cycle = owned_cycle(current_user_id(), cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404

    stages = ensure_cycle_stages(cycle)
    metrics = calculate_journey_progress(stages)
    return jsonify({
        'crop_cycle_id': cycle.id,
        'crop_name': crop_display_name(cycle),
        'metrics': metrics,
        'stages': [serialize_stage(stage) for stage in stages],
    })


@crops_bp.patch('/cycles/<int:cycle_id>/stages/<int:stage_id>/checklists')
@jwt_required()
def update_stage_checklist(cycle_id: int, stage_id: int):
    """Toggle or update an individual checklist item for a stage checkpoint."""
    user_id = current_user_id()
    cycle = owned_cycle(user_id, cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404

    stage = CropStageProgress.query.filter_by(id=stage_id, crop_cycle_id=cycle.id).first()
    if stage is None:
        return jsonify(error='Stage checkpoint not found'), 404

    data = request.get_json(silent=True) or {}
    checklist_id = data.get('item_id') or data.get('checklist_id')
    completed = bool(data.get('completed', False))

    if not checklist_id:
        return jsonify(error='item_id is required'), 400

    checklists = parse_checklists(stage)
    matched = False
    now_iso = datetime.utcnow().isoformat()

    for item in checklists:
        if item.get('id') == checklist_id:
            item['completed'] = completed
            item['completed_at'] = now_iso if completed else None
            matched = True
            break

    if not matched:
        return jsonify(error='Checklist item not found in this stage'), 404

    stage.checklists_json = json.dumps(checklists)
    if stage.status == 'upcoming':
        stage.status = 'in_progress'
        if not stage.started_at:
            stage.started_at = datetime.utcnow()

    db.session.commit()
    return jsonify(serialize_stage(stage))


@crops_bp.post('/cycles/<int:cycle_id>/stages/<int:stage_id>/observation')
@jwt_required()
def save_stage_observation(cycle_id: int, stage_id: int):
    """Save checkpoint-specific observation data and sync with the field progress diary."""
    user_id = current_user_id()
    cycle = owned_cycle(user_id, cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404

    stage = CropStageProgress.query.filter_by(id=stage_id, crop_cycle_id=cycle.id).first()
    if stage is None:
        return jsonify(error='Stage checkpoint not found'), 404

    data = request.get_json(silent=True) or {}

    observation_notes = str(data.get('observation_notes') or data.get('notes') or '').strip()
    plant_condition = str(data.get('plant_condition') or '').strip()
    soil_condition = str(data.get('soil_condition') or '').strip()
    seedlings_emerged = str(data.get('seedlings_emerged') or '').strip()

    stage.observation_notes = observation_notes or None
    stage.plant_condition = plant_condition or None
    stage.soil_condition = soil_condition or None
    stage.seedlings_emerged = seedlings_emerged or None

    if stage.status == 'upcoming':
        stage.status = 'in_progress'
        if not stage.started_at:
            stage.started_at = datetime.utcnow()

    # Also record in FieldCropProgress diary for persistent audit history
    progress_entry = FieldCropProgress(
        farm_id=cycle.farm_id,
        crop_cycle_id=cycle.id,
        recorded_on=date.today(),
        recorded_at=datetime.utcnow(),
        growth_stage=stage.stage_name,
        plant_condition=plant_condition or None,
        soil_notes=soil_condition or None,
        notes=observation_notes or f'Observation saved for checkpoint: {stage.stage_name}',
        field_notes=data.get('field_notes'),
        health_score=data.get('health_score'),
    )
    db.session.add(progress_entry)
    db.session.commit()

    return jsonify({
        'stage': serialize_stage(stage),
        'observation': serialize_observation(progress_entry),
    })


@crops_bp.post('/cycles/<int:cycle_id>/stages/<int:stage_id>/complete')
@jwt_required()
def complete_stage_checkpoint(cycle_id: int, stage_id: int):
    """Complete a stage milestone. Validates required checklist items and transitions next stage."""
    user_id = current_user_id()
    cycle = owned_cycle(user_id, cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404

    stage = CropStageProgress.query.filter_by(id=stage_id, crop_cycle_id=cycle.id).first()
    if stage is None:
        return jsonify(error='Stage checkpoint not found'), 404

    # Rule verification: All required checklist items must be checked
    checklists = parse_checklists(stage)
    uncompleted_required = [
        item['label'] for item in checklists
        if item.get('required', True) and not item.get('completed')
    ]

    if uncompleted_required:
        return jsonify(
            error='Cannot complete stage. Missing required checklist items.',
            uncompleted_items=uncompleted_required,
        ), 400

    stage.status = 'completed'
    stage.completed_at = datetime.utcnow()
    stage.completed_by_user_id = user_id

    # Automatically activate the next upcoming stage if present
    next_stage = (
        CropStageProgress.query
        .filter(CropStageProgress.crop_cycle_id == cycle.id, CropStageProgress.stage_order > stage.stage_order)
        .order_by(CropStageProgress.stage_order.asc())
        .first()
    )

    if next_stage and next_stage.status == 'upcoming':
        next_stage.status = 'in_progress'
        next_stage.started_at = datetime.utcnow()

    # If this was the final harvest stage, mark cycle as completed/harvested
    if not next_stage or 'harvest' in stage.stage_key.lower():
        if cycle.status not in TERMINAL_STATUSES:
            cycle.status = 'completed'
            if not cycle.actual_harvest_date:
                cycle.actual_harvest_date = date.today()

    db.session.commit()
    return jsonify(cycle_detail_payload(cycle))


@crops_bp.patch('/cycles/<int:cycle_id>/stages/<int:stage_id>/status')
@jwt_required()
def update_stage_status(cycle_id: int, stage_id: int):
    """Update a stage's status directly (e.g. mark in_progress, upcoming, or needs_review)."""
    user_id = current_user_id()
    cycle = owned_cycle(user_id, cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404

    stage = CropStageProgress.query.filter_by(id=stage_id, crop_cycle_id=cycle.id).first()
    if stage is None:
        return jsonify(error='Stage checkpoint not found'), 404

    data = request.get_json(silent=True) or {}
    new_status = str(data.get('status', '')).strip().lower()
    valid_statuses = {'upcoming', 'in_progress', 'completed', 'needs_review'}
    if new_status not in valid_statuses:
        return jsonify(error=f'Status must be one of {sorted(valid_statuses)}'), 400

    stage.status = new_status
    if new_status == 'in_progress':
        if not stage.started_at:
            stage.started_at = datetime.utcnow()
        stage.completed_at = None
    elif new_status == 'completed':
        if not stage.completed_at:
            stage.completed_at = datetime.utcnow()
        stage.completed_by_user_id = user_id
    elif new_status == 'upcoming':
        stage.completed_at = None
        stage.started_at = None

    db.session.commit()
    return jsonify(serialize_stage(stage))


# ─────────────────────────────────────────────────────────────────────────────
# FIELD OBSERVATION DIARY ENDPOINTS
# ─────────────────────────────────────────────────────────────────────────────

@crops_bp.get('/cycles/<int:cycle_id>/observations')
@jwt_required()
def list_observations(cycle_id: int):
    cycle = owned_cycle(current_user_id(), cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404

    observations = (
        FieldCropProgress.query.filter_by(crop_cycle_id=cycle.id)
        .order_by(FieldCropProgress.recorded_on.desc(), FieldCropProgress.created_at.desc())
        .all()
    )
    return jsonify([serialize_observation(obs) for obs in observations])


@crops_bp.post('/cycles/<int:cycle_id>/observations')
@jwt_required()
def create_observation(cycle_id: int):
    cycle = owned_cycle(current_user_id(), cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404

    data = request.get_json(silent=True) or {}
    errors = {}

    recorded_on = parse_date(data.get('recorded_on'), 'recorded_on', errors, required=True)
    follow_up_date = parse_date(data.get('follow_up_date'), 'follow_up_date', errors)
    recorded_at = parse_datetime(data.get('recorded_at'), 'recorded_at', errors)

    if follow_up_date and recorded_on and follow_up_date < recorded_on:
        errors['follow_up_date'] = 'Follow-up date must not be before the observation date.'

    for field in ('growth_stage', 'plant_condition'):
        value = str(data.get(field, '') or '').strip()
        if len(value) > MAX_FIELD_LENGTHS[field]:
            errors[field] = f'Must be {MAX_FIELD_LENGTHS[field]} characters or fewer.'

    for field in ('symptoms', 'soil_notes', 'field_notes'):
        value = str(data.get(field, '') or '').strip()
        if len(value) > MAX_FIELD_LENGTHS[field]:
            errors[field] = f'Must be {MAX_FIELD_LENGTHS[field]} characters or fewer.'

    health_score = data.get('health_score')
    if health_score not in (None, ''):
        try:
            health_score = float(health_score)
            if not 0 <= health_score <= 100:
                errors['health_score'] = 'Health score must be between 0 and 100.'
        except (TypeError, ValueError):
            errors['health_score'] = 'Enter a valid number between 0 and 100.'

    soil_moisture = data.get('soil_moisture')
    if soil_moisture not in (None, ''):
        try:
            soil_moisture = float(soil_moisture)
            if not 0 <= soil_moisture <= 100:
                errors['soil_moisture'] = 'Soil moisture must be between 0 and 100.'
        except (TypeError, ValueError):
            errors['soil_moisture'] = 'Enter a valid number between 0 and 100.'

    if errors:
        return jsonify(error='Please correct the observation details.', fields=errors), 400

    observation = FieldCropProgress(
        farm_id=cycle.farm_id,
        crop_cycle_id=cycle.id,
        recorded_on=recorded_on,
        recorded_at=recorded_at or datetime.utcnow(),
        growth_stage=str(data.get('growth_stage', '') or '').strip() or None,
        plant_condition=str(data.get('plant_condition', '') or '').strip() or None,
        symptoms=str(data.get('symptoms', '') or '').strip() or None,
        soil_notes=str(data.get('soil_notes', '') or '').strip() or None,
        field_notes=str(data.get('field_notes', '') or '').strip() or None,
        notes=str(data.get('notes', '') or '').strip() or None,
        follow_up_date=follow_up_date,
        health_score=health_score if isinstance(health_score, float) else None,
        soil_moisture=soil_moisture if isinstance(soil_moisture, float) else None,
    )
    db.session.add(observation)
    db.session.commit()
    return jsonify(serialize_observation(observation)), 201


@crops_bp.delete('/observations/<int:observation_id>')
@jwt_required()
def delete_observation(observation_id: int):
    observation = (
        FieldCropProgress.query
        .join(CropCycle, FieldCropProgress.crop_cycle_id == CropCycle.id)
        .join(Farm, CropCycle.farm_id == Farm.id)
        .filter(FieldCropProgress.id == observation_id, Farm.user_id == current_user_id())
        .first()
    )
    if observation is None:
        return jsonify(error='Observation not found'), 404

    db.session.delete(observation)
    db.session.commit()
    return jsonify(message='Observation deleted successfully')


# ─────────────────────────────────────────────────────────────────────────────
# CROP PHOTO GALLERY ENDPOINTS
# ─────────────────────────────────────────────────────────────────────────────

@crops_bp.get('/cycles/<int:cycle_id>/images')
@jwt_required()
def list_images(cycle_id: int):
    cycle = owned_cycle(current_user_id(), cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404

    images = (
        CropImage.query.filter_by(crop_cycle_id=cycle.id)
        .order_by(CropImage.image_date.desc(), CropImage.created_at.desc())
        .all()
    )
    return jsonify([serialize_image(image) for image in images])


@crops_bp.post('/cycles/<int:cycle_id>/images')
@jwt_required()
def upload_image(cycle_id: int):
    cycle = owned_cycle(current_user_id(), cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404

    upload = request.files.get('image')
    if upload is None or upload.filename == '':
        return jsonify(error='Please choose an image to upload.'), 400

    mime_type = upload.mimetype
    extension = IMAGE_MIME_EXTENSIONS.get(mime_type)
    if extension is None:
        return jsonify(error='Use a JPEG, PNG, WebP, or GIF crop photo.'), 400

    image_bytes = upload.stream.read(MAX_IMAGE_BYTES + 1)
    if len(image_bytes) > MAX_IMAGE_BYTES:
        return jsonify(error='Image must be 5 MB or smaller.'), 413

    try:
        from io import BytesIO
        with Image.open(BytesIO(image_bytes)) as image:
            if image.format.lower() != extension:
                return jsonify(error='Image content does not match its file type.'), 400
            image.verify()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        return jsonify(error='The uploaded file is not a valid image.'), 400

    errors = {}
    image_date = parse_date(request.form.get('image_date'), 'image_date', errors) or date.today()
    if errors:
        return jsonify(error='Please correct the image details.', fields=errors), 400

    caption = str(request.form.get('caption') or '').strip()
    if len(caption) > MAX_FIELD_LENGTHS['caption']:
        return jsonify(error='Caption must be 500 characters or fewer.'), 400

    upload_dir = os.path.join(current_app.static_folder or 'static', 'crop_images')
    os.makedirs(upload_dir, exist_ok=True)

    filename = f"{uuid.uuid4().hex}.{extension}"
    with open(os.path.join(upload_dir, filename), 'wb') as output:
        output.write(image_bytes)

    image_record = CropImage(
        farm_id=cycle.farm_id,
        crop_cycle_id=cycle.id,
        filename=filename,
        caption=caption or None,
        image_date=image_date,
    )
    db.session.add(image_record)
    db.session.commit()

    return jsonify(serialize_image(image_record)), 201


@crops_bp.delete('/cycles/<int:cycle_id>/images/<int:image_id>')
@jwt_required()
def delete_crop_image(cycle_id: int, image_id: int):
    cycle = owned_cycle(current_user_id(), cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404

    image = CropImage.query.filter_by(id=image_id, crop_cycle_id=cycle.id).first()
    if image is None:
        return jsonify(error='Image not found'), 404

    # Remove physical file if present
    if image.filename:
        try:
            file_path = os.path.join(current_app.static_folder or 'static', 'crop_images', image.filename)
            if os.path.exists(file_path):
                os.remove(file_path)
        except Exception:
            pass

    db.session.delete(image)
    db.session.commit()
    return jsonify(message='Image deleted successfully')


# ─────────────────────────────────────────────────────────────────────────────
# HARVEST RECORDS ENDPOINTS
# ─────────────────────────────────────────────────────────────────────────────

@crops_bp.get('/cycles/<int:cycle_id>/harvests')
@jwt_required()
def list_cycle_harvests(cycle_id: int):
    cycle = owned_cycle(current_user_id(), cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404
    harvests = HarvestRecord.query.filter_by(crop_cycle_id=cycle.id).order_by(HarvestRecord.harvest_date.desc()).all()
    return jsonify([serialize_harvest(h) for h in harvests])


@crops_bp.post('/cycles/<int:cycle_id>/harvests')
@jwt_required()
def create_cycle_harvest(cycle_id: int):
    user_id = current_user_id()
    cycle = owned_cycle(user_id, cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404

    data = request.get_json(silent=True) or {}
    errors = {}
    harvest_date = parse_date(data.get('harvest_date'), 'harvest_date', errors, required=True)
    qty = number(data.get('quantity')) if data.get('quantity') is not None else number(data.get('quantity_harvested'))
    if qty is None or qty <= 0:
        errors['quantity'] = 'Quantity must be a positive number.'

    if errors:
        return jsonify(error='Please correct harvest details.', fields=errors), 400

    losses_qty = number(data.get('losses_quantity')) or 0.0
    selling_price = number(data.get('selling_price'))
    total_rev = number(data.get('total_revenue'))
    if total_rev is None and selling_price is not None and qty:
        total_rev = round(selling_price * qty, 2)

    harvest = HarvestRecord(
        farm_id=cycle.farm_id,
        crop_cycle_id=cycle.id,
        harvest_date=harvest_date,
        quantity=qty,
        unit=str(data.get('unit') or 'kg').strip(),
        quality_grade=str(data.get('quality_grade', '') or '').strip() or None,
        losses_quantity=losses_qty,
        selling_price=selling_price,
        total_revenue=total_rev or 0.0,
        buyer_or_mandi=str(data.get('buyer_or_mandi', '') or '').strip() or None,
        notes=str(data.get('notes', '') or '').strip() or None,
    )
    db.session.add(harvest)

    # If first harvest and actual_harvest_date not set, record it
    if not cycle.actual_harvest_date:
        cycle.actual_harvest_date = harvest_date
    if data.get('mark_completed'):
        cycle.status = 'completed'

    db.session.commit()
    return jsonify(serialize_harvest(harvest)), 201


@crops_bp.delete('/cycles/<int:cycle_id>/harvests/<int:harvest_id>')
@jwt_required()
def delete_cycle_harvest(cycle_id: int, harvest_id: int):
    cycle = owned_cycle(current_user_id(), cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404
    harvest = HarvestRecord.query.filter_by(id=harvest_id, crop_cycle_id=cycle.id).first()
    if harvest is None:
        return jsonify(error='Harvest record not found'), 404
    db.session.delete(harvest)
    db.session.commit()
    return jsonify(message='Harvest record deleted')


# ─────────────────────────────────────────────────────────────────────────────
# CROP FINANCIAL EXPENSES ENDPOINTS
# ─────────────────────────────────────────────────────────────────────────────

@crops_bp.get('/cycles/<int:cycle_id>/expenses')
@jwt_required()
def list_cycle_expenses(cycle_id: int):
    cycle = owned_cycle(current_user_id(), cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404
    expenses = Expense.query.filter_by(crop_cycle_id=cycle.id).order_by(Expense.expense_date.desc()).all()
    return jsonify([serialize_expense(e) for e in expenses])


@crops_bp.post('/cycles/<int:cycle_id>/expenses')
@jwt_required()
def create_cycle_expense(cycle_id: int):
    cycle = owned_cycle(current_user_id(), cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404

    data = request.get_json(silent=True) or {}
    errors = {}
    expense_date = parse_date(data.get('expense_date'), 'expense_date', errors, required=True)
    category = str(data.get('category') or '').strip()
    if not category:
        errors['category'] = 'Category is required (e.g. Seeds, Fertilizer, Labor, Irrigation, Pesticide).'
    amount = number(data.get('amount'))
    if amount is None or amount <= 0:
        errors['amount'] = 'Amount must be greater than zero.'

    if errors:
        return jsonify(error='Please correct expense details.', fields=errors), 400

    expense = Expense(
        farm_id=cycle.farm_id,
        crop_cycle_id=cycle.id,
        category=category,
        description=str(data.get('description', '') or '').strip() or None,
        amount=amount,
        expense_date=expense_date,
    )
    db.session.add(expense)
    db.session.commit()
    return jsonify(serialize_expense(expense)), 201


@crops_bp.delete('/cycles/<int:cycle_id>/expenses/<int:expense_id>')
@jwt_required()
def delete_cycle_expense(cycle_id: int, expense_id: int):
    cycle = owned_cycle(current_user_id(), cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404
    expense = Expense.query.filter_by(id=expense_id, crop_cycle_id=cycle.id).first()
    if expense is None:
        return jsonify(error='Expense record not found'), 404
    db.session.delete(expense)
    db.session.commit()
    return jsonify(message='Expense record deleted')


# ─────────────────────────────────────────────────────────────────────────────
# CALENDAR FARM TASKS LINKED TO CROP CYCLE
# ─────────────────────────────────────────────────────────────────────────────

@crops_bp.get('/cycles/<int:cycle_id>/activities')
@jwt_required()
def list_cycle_activities(cycle_id: int):
    cycle = owned_cycle(current_user_id(), cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404
    activities = CalendarActivity.query.filter_by(crop_cycle_id=cycle.id).order_by(CalendarActivity.activity_date.asc()).all()
    return jsonify([serialize_activity(a) for a in activities])


@crops_bp.post('/cycles/<int:cycle_id>/activities')
@jwt_required()
def create_cycle_activity(cycle_id: int):
    cycle = owned_cycle(current_user_id(), cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404

    data = request.get_json(silent=True) or {}
    errors = {}
    title = str(data.get('title', '')).strip()
    if not title:
        errors['title'] = 'Activity title is required.'
    act_date = parse_date(data.get('activity_date') or data.get('scheduled_date'), 'activity_date', errors, required=True)

    if errors:
        return jsonify(error='Please correct task details.', fields=errors), 400

    activity = CalendarActivity(
        farm_id=cycle.farm_id,
        crop_cycle_id=cycle.id,
        title=title,
        description=str(data.get('description') or data.get('notes') or '').strip() or None,
        activity_date=act_date,
        activity_type=str(data.get('activity_type') or 'general').strip(),
        priority=str(data.get('priority') or 'medium').strip(),
        status=str(data.get('status') or 'pending').strip(),
        plot_field=cycle.field_name or 'Main Field',
    )
    db.session.add(activity)
    db.session.commit()
    return jsonify(serialize_activity(activity)), 201


@crops_bp.patch('/cycles/<int:cycle_id>/activities/<int:activity_id>')
@jwt_required()
def update_cycle_activity(cycle_id: int, activity_id: int):
    cycle = owned_cycle(current_user_id(), cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404
    activity = CalendarActivity.query.filter_by(id=activity_id, crop_cycle_id=cycle.id).first()
    if activity is None:
        return jsonify(error='Activity not found'), 404

    data = request.get_json(silent=True) or {}
    if 'status' in data:
        activity.status = str(data['status']).strip()
        if activity.status == 'completed' and not activity.completed_at:
            activity.completed_at = datetime.utcnow()
        elif activity.status != 'completed':
            activity.completed_at = None
    if 'title' in data:
        activity.title = str(data['title']).strip()
    if 'activity_date' in data:
        errors = {}
        d = parse_date(data['activity_date'], 'activity_date', errors)
        if d:
            activity.activity_date = d
    if 'priority' in data:
        activity.priority = str(data['priority']).strip()
    if 'description' in data:
        activity.description = str(data['description']).strip() or None

    db.session.commit()
    return jsonify(serialize_activity(activity))


@crops_bp.delete('/cycles/<int:cycle_id>/activities/<int:activity_id>')
@jwt_required()
def delete_cycle_activity(cycle_id: int, activity_id: int):
    cycle = owned_cycle(current_user_id(), cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404
    activity = CalendarActivity.query.filter_by(id=activity_id, crop_cycle_id=cycle.id).first()
    if activity is None:
        return jsonify(error='Activity not found'), 404
    db.session.delete(activity)
    db.session.commit()
    return jsonify(message='Activity deleted')


@crops_bp.post('/cycles/<int:cycle_id>/generate-activities')
@jwt_required()
def generate_cycle_activities(cycle_id: int):
    """Generate standard timeline activities from the stage plan and planting date."""
    cycle = owned_cycle(current_user_id(), cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404

    from datetime import timedelta
    planting_date = cycle.planting_date or date.today()
    c_name = crop_display_name(cycle)
    stages = ensure_cycle_stages(cycle)

    data = request.get_json(silent=True) or {}
    auto_save = bool(data.get('save_to_calendar', False) or data.get('auto_sync_calendar', False))

    proposed = []
    current_day_offset = 0

    for stage in stages:
        checklists = parse_checklists(stage)
        for idx, item in enumerate(checklists):
            task_date = planting_date + timedelta(days=current_day_offset + (idx * 5))
            cat = 'general'
            label_lower = item['label'].lower()
            if 'irrigat' in label_lower or 'water' in label_lower:
                cat = 'irrigation'
            elif 'fertil' in label_lower or 'npk' in label_lower or 'nutrient' in label_lower:
                cat = 'fertilizer'
            elif 'spray' in label_lower or 'pest' in label_lower or 'fungi' in label_lower:
                cat = 'spraying'
            elif 'weed' in label_lower or 'thin' in label_lower:
                cat = 'weeding'
            elif 'harvest' in label_lower:
                cat = 'harvesting'
            elif 'sow' in label_lower or 'transplant' in label_lower or 'seed' in label_lower:
                cat = 'sowing'

            proposed.append({
                'title': f"{stage.stage_name}: {item['label']}",
                'description': item.get('help_text') or f"Required action for {stage.stage_name} stage of {c_name}.",
                'activity_date': task_date.isoformat(),
                'activity_type': cat,
                'priority': 'high' if item.get('required') else 'medium',
                'stage_key': stage.stage_key,
                'stage_name': stage.stage_name,
            })
        current_day_offset += 15

    if auto_save:
        created_activities = []
        for p in proposed:
            d = datetime.strptime(p['activity_date'], '%Y-%m-%d').date()
            act = CalendarActivity(
                farm_id=cycle.farm_id,
                crop_cycle_id=cycle.id,
                title=p['title'],
                description=p['description'],
                activity_date=d,
                activity_type=p['activity_type'],
                priority=p['priority'],
                status='pending',
                plot_field=cycle.field_name or 'Main Field',
            )
            db.session.add(act)
            created_activities.append(act)
        db.session.commit()
        return jsonify({
            'message': f'Created {len(created_activities)} calendar activities for {c_name}.',
            'activities': [serialize_activity(a) for a in created_activities],
        }), 201

    return jsonify({'proposed_activities': proposed})


# ─────────────────────────────────────────────────────────────────────────────
# GEMINI AI AGRONOMIST INSIGHTS & CHAT
# ─────────────────────────────────────────────────────────────────────────────

@crops_bp.post('/cycles/<int:cycle_id>/ai-insights')
@jwt_required()
def get_cycle_ai_insights(cycle_id: int):
    cycle = owned_cycle(current_user_id(), cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404

    stages = ensure_cycle_stages(cycle)
    active_stage = next((s for s in stages if s.status == 'in_progress'), None) or (stages[0] if stages else None)
    
    recent_obs = FieldCropProgress.query.filter_by(crop_cycle_id=cycle.id).order_by(FieldCropProgress.recorded_on.desc()).limit(3).all()
    symptoms_list = [o.symptoms for o in recent_obs if o.symptoms]
    conditions_list = [o.plant_condition for o in recent_obs if o.plant_condition]

    live_sensor_str = "No sensor connected"
    try:
        from services.arduino_service import get_arduino
        st = get_arduino().get_status()
        if st.get('reading'):
            r = st['reading']
            live_sensor_str = f"Temp: {r.get('temperature')}°C, Humidity: {r.get('humidity')}%, Soil Moisture: {r.get('soil_moisture')}%"
    except Exception:
        pass

    today = date.today()
    days_in_ground = (today - cycle.planting_date).days if cycle.planting_date else 0
    days_to_harvest = (cycle.expected_harvest_date - today).days if cycle.expected_harvest_date else None
    c_name = crop_display_name(cycle)

    prompt = f"""
You are Agri Mitra's Senior AI Agronomist analyzing a live crop cycle.
Crop Details:
- Crop: {c_name}
- Variety: {cycle.variety or 'Standard'}
- Current Growth Stage: {active_stage.stage_name if active_stage else 'Vegetative'}
- Days since planting: {days_in_ground} days
- Days until expected harvest: {days_to_harvest if days_to_harvest is not None else 'Unset'} days
- Cultivation Method: {cycle.cultivation_method or 'Standard'}
- Irrigation Method: {cycle.irrigation_method or 'Standard'}
- Real-time IoT Sensor Telemetry: {live_sensor_str}
- Recent Observations / Symptoms: {', '.join(symptoms_list) if symptoms_list else 'None reported; plants are ' + (', '.join(conditions_list) if conditions_list else 'healthy')}

Provide an actionable, structured crop assessment in clean JSON format with these exact keys:
{{
  "health_summary": "2-3 sentences summarizing current crop health and stage status",
  "weekly_focus": ["Action item 1 for this week", "Action item 2", "Action item 3"],
  "irrigation_advice": "Specific watering advice based on live soil moisture and growth stage",
  "pest_disease_watch": "Key pests or blights to inspect for right now with prevention tip",
  "expected_yield_outlook": "Brief note on yield potential based on care so far"
}}
Return ONLY valid JSON.
"""
    from services.gemini_service import generate_text, _parse_json_response
    try:
        result = generate_text(prompt)
        parsed = _parse_json_response(result['text'])
        return jsonify({
            'crop_cycle_id': cycle.id,
            'crop_name': c_name,
            'stage': active_stage.stage_name if active_stage else 'Growing',
            'insights': parsed,
            'provider': result.get('provider', 'gemini'),
        })
    except Exception as e:
        fallback = {
            "health_summary": f"Your {c_name} crop is currently in the {active_stage.stage_name if active_stage else 'active growth'} stage ({days_in_ground} days since planting). General vigor appears consistent with seasonal norms.",
            "weekly_focus": [
                f"Inspect foliage underside for early aphid or mite colonies",
                f"Ensure uniform soil moisture around active root zones",
                f"Prepare scheduled stage checkpoints for {active_stage.stage_name if active_stage else 'current stage'}"
            ],
            "irrigation_advice": "Maintain 40-60% root zone moisture. Irrigate during early morning or late afternoon to minimize evaporation stress.",
            "pest_disease_watch": "Watch for leaf spot, damping off, or sucking pests during humid conditions. Use neem oil (5ml/L) as a safe preventive spray.",
            "expected_yield_outlook": "On track. Consistent nutrient delivery and weed control will protect full target yield."
        }
        return jsonify({
            'crop_cycle_id': cycle.id,
            'crop_name': c_name,
            'stage': active_stage.stage_name if active_stage else 'Growing',
            'insights': fallback,
            'provider': 'built-in-agronomist',
            'fallback_reason': str(e),
        })


@crops_bp.post('/cycles/<int:cycle_id>/ask-ai')
@jwt_required()
def ask_cycle_ai(cycle_id: int):
    cycle = owned_cycle(current_user_id(), cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404

    data = request.get_json(silent=True) or {}
    question = str(data.get('question') or data.get('prompt') or data.get('message') or '').strip()
    if not question:
        return jsonify(error='Question is required.'), 400

    stages = ensure_cycle_stages(cycle)
    active_stage = next((s for s in stages if s.status == 'in_progress'), None)

    sensor_str = "No sensor connected"
    try:
        from services.arduino_service import get_arduino
        st = get_arduino().get_status()
        if st.get('reading'):
            r = st['reading']
            sensor_str = f"Temp: {r.get('temperature')}°C, Humidity: {r.get('humidity')}%, Soil Moisture: {r.get('soil_moisture')}%"
    except Exception:
        pass

    farm_context = (
        f"Farmer's Crop: {crop_display_name(cycle)} (Variety: {cycle.variety or 'Standard'}), "
        f"Stage: {active_stage.stage_name if active_stage else 'Growing'}, "
        f"Planted on: {iso_date(cycle.planting_date)}, "
        f"Live Sensors: {sensor_str}"
    )

    from services.gemini_service import ask_ai
    response = ask_ai(question, language=data.get('language', 'en'), farm_context=farm_context)
    if isinstance(response, dict):
        if 'reply' not in response and 'answer' in response:
            response['reply'] = response['answer']
        elif 'answer' not in response and 'reply' in response:
            response['answer'] = response['reply']
    return jsonify(response)


# ─────────────────────────────────────────────────────────────────────────────
# DYNAMIC CROP ALERTS ENDPOINT
# ─────────────────────────────────────────────────────────────────────────────

@crops_bp.get('/cycles/<int:cycle_id>/alerts')
@jwt_required()
def get_cycle_alerts(cycle_id: int):
    cycle = owned_cycle(current_user_id(), cycle_id)
    if cycle is None:
        return jsonify(error='Crop cycle not found'), 404

    observations = FieldCropProgress.query.filter_by(crop_cycle_id=cycle.id).order_by(FieldCropProgress.recorded_on.desc()).all()
    activities = CalendarActivity.query.filter_by(crop_cycle_id=cycle.id).order_by(CalendarActivity.activity_date.asc()).all()
    stages = ensure_cycle_stages(cycle)

    live_sensor = None
    try:
        from services.arduino_service import get_arduino
        live_sensor = get_arduino().get_status()
    except Exception:
        pass

    alerts = compile_cycle_alerts(cycle, observations, activities, stages, live_sensor)
    return jsonify(alerts)


# ─────────────────────────────────────────────────────────────────────────────
# CROP ILLUSTRATIONS & AI ARTWORK CATALOG ENDPOINTS
# ─────────────────────────────────────────────────────────────────────────────

@crops_bp.get('/illustrations')
def list_crop_illustrations():
    """Return catalog of all supported crops with artwork URLs and metadata."""
    from services.crop_art_service import get_all_crop_illustrations
    return jsonify(get_all_crop_illustrations())


@crops_bp.get('/illustrations/<string:crop_key>')
def get_crop_illustrations_by_key(crop_key: str):
    """Return main illustration and growth-stage illustrations for a crop."""
    from services.crop_art_service import get_crop_illustration, GROWTH_STAGES_METADATA
    main_art = get_crop_illustration(crop_key, 'default')
    stages_art = {}
    for st in GROWTH_STAGES_METADATA.keys():
        stages_art[st] = get_crop_illustration(crop_key, st)
    return jsonify({
        'crop_key': crop_key,
        'crop_name': main_art.get('crop_name'),
        'main': main_art,
        'stages': stages_art,
    })


@crops_bp.get('/mascot')
def get_farmer_mascot():
    """Return URLs for friendly Indian farmer mascot in all UI states."""
    from services.crop_art_service import get_mascot_assets
    return jsonify(get_mascot_assets())


@crops_bp.post('/admin/generate-crop-art')
@jwt_required()
def admin_generate_crop_art():
    """Administrative endpoint to generate or seed artwork for crops and stages."""
    from services.crop_art_service import seed_crop_illustrations_library
    count = seed_crop_illustrations_library()
    return jsonify({
        'message': f'Successfully updated {count} crop illustrations in library.',
        'seeded_count': count,
    })

