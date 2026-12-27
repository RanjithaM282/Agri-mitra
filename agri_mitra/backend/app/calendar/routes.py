import json
import logging
from datetime import datetime, date, timedelta
from typing import Optional, Dict, Any, List

from flask import Blueprint, jsonify, request, current_app
from flask_jwt_extended import jwt_required, get_jwt_identity
from sqlalchemy import or_, and_

from ..extensions import db
from ..models import CalendarActivity, Farm, CropCycle, Notification

calendar_bp = Blueprint('calendar', __name__)
logger = logging.getLogger(__name__)


def _current_user_id() -> int:
    identity = get_jwt_identity()
    return int(identity) if identity is not None else None


def _get_owned_farm(user_id: int, farm_id: Optional[int] = None) -> Optional[Farm]:
    """Find the requested farm or default to the user's active farm."""
    if farm_id:
        return Farm.query.filter_by(id=farm_id, user_id=user_id).first()
    # Default to active farm
    active = Farm.query.filter_by(user_id=user_id, is_active=True).first()
    if active:
        return active
    return Farm.query.filter_by(user_id=user_id).order_by(Farm.created_at.asc()).first()


# =====================================================================
# 1. LIST TASKS & ACTIVITIES
# =====================================================================

@calendar_bp.get('')
@jwt_required()
def list_activities():
    user_id = _current_user_id()
    farm_id = request.args.get('farm_id', type=int)
    farm = _get_owned_farm(user_id, farm_id)

    if not farm:
        # Check if user has any farms
        any_farm = Farm.query.filter_by(user_id=user_id).first()
        if not any_farm:
            return jsonify({
                'activities': [],
                'summary': {'total': 0, 'today': 0, 'upcoming': 0, 'overdue': 0, 'completed': 0},
                'farm': None
            })
        farm = any_farm

    query = CalendarActivity.query.filter_by(farm_id=farm.id)

    # Optional Filters
    cycle_id = request.args.get('crop_cycle_id', type=int)
    if cycle_id:
        query = query.filter_by(crop_cycle_id=cycle_id)

    status = request.args.get('status')
    today = date.today()

    if status == 'completed':
        query = query.filter_by(status='completed')
    elif status == 'pending':
        query = query.filter(CalendarActivity.status != 'completed')
    elif status == 'overdue':
        query = query.filter(
            CalendarActivity.status != 'completed',
            CalendarActivity.activity_date < today
        )
    elif status == 'today':
        query = query.filter(CalendarActivity.activity_date == today)

    category = request.args.get('category')
    if category and category != 'all':
        query = query.filter(
            or_(
                CalendarActivity.activity_type == category,
                CalendarActivity.activity_type.ilike(f"%{category}%")
            )
        )

    search = request.args.get('search')
    if search:
        query = query.filter(
            or_(
                CalendarActivity.title.ilike(f"%{search}%"),
                CalendarActivity.description.ilike(f"%{search}%"),
                CalendarActivity.plot_field.ilike(f"%{search}%"),
                CalendarActivity.assignee_name.ilike(f"%{search}%")
            )
        )

    start_date_str = request.args.get('start_date')
    if start_date_str:
        try:
            query = query.filter(CalendarActivity.activity_date >= datetime.strptime(start_date_str, '%Y-%m-%d').date())
        except ValueError:
            pass

    end_date_str = request.args.get('end_date')
    if end_date_str:
        try:
            query = query.filter(CalendarActivity.activity_date <= datetime.strptime(end_date_str, '%Y-%m-%d').date())
        except ValueError:
            pass

    activities = query.order_by(CalendarActivity.activity_date.asc(), CalendarActivity.due_time.asc()).all()

    # Calculate live summary stats for this farm
    all_farm_activities = CalendarActivity.query.filter_by(farm_id=farm.id).all()
    today_count = sum(1 for a in all_farm_activities if a.activity_date == today and a.status != 'completed')
    overdue_count = sum(1 for a in all_farm_activities if a.activity_date < today and a.status != 'completed')
    completed_count = sum(1 for a in all_farm_activities if a.status == 'completed')
    upcoming_count = sum(1 for a in all_farm_activities if a.activity_date > today and a.status != 'completed')

    # Team task counts (for the Team card in the mockup)
    team_counts: Dict[str, Dict[str, Any]] = {}
    for a in all_farm_activities:
        name = a.assignee_name or 'Farmer'
        initials = a.assignee_initials or (name[:2].upper() if len(name) >= 2 else 'AG')
        if name not in team_counts:
            team_counts[name] = {'name': name, 'initials': initials, 'tasks': 0}
        team_counts[name]['tasks'] += 1

    # Next Up upcoming items (up to 4)
    next_up_items = [
        a.to_dict() for a in all_farm_activities
        if a.activity_date >= today and a.status != 'completed'
    ][:4]

    return jsonify({
        'activities': [a.to_dict() for a in activities],
        'farm': {
            'id': farm.id,
            'farm_name': farm.farm_name,
            'village': farm.village,
            'district': farm.district,
            'state': farm.state,
            'latitude': float(farm.latitude) if farm.latitude else None,
            'longitude': float(farm.longitude) if farm.longitude else None,
        },
        'summary': {
            'total': len(all_farm_activities),
            'today': today_count,
            'upcoming': upcoming_count,
            'overdue': overdue_count,
            'completed': completed_count,
            'team': list(team_counts.values()),
            'next_up': next_up_items,
        }
    })


# =====================================================================
# 2. CREATE A FARM TASK
# =====================================================================

@calendar_bp.post('')
@jwt_required()
def create_activity():
    user_id = _current_user_id()
    data = request.get_json() or {}

    farm_id = data.get('farm_id')
    farm = _get_owned_farm(user_id, farm_id)
    if not farm:
        return jsonify(error='Valid farm owned by user is required'), 404

    title = data.get('title', '').strip()
    if not title:
        return jsonify(error='Task title is required'), 400

    date_str = data.get('activity_date') or data.get('due_date')
    if not date_str:
        return jsonify(error='Due date is required'), 400

    try:
        activity_date = datetime.strptime(date_str, '%Y-%m-%d').date()
    except ValueError:
        return jsonify(error='Invalid date format. Use YYYY-MM-DD'), 400

    crop_cycle_id = data.get('crop_cycle_id')
    if crop_cycle_id:
        cycle = CropCycle.query.filter_by(id=crop_cycle_id, farm_id=farm.id).first()
        if not cycle:
            crop_cycle_id = None

    assignee_name = data.get('assignee_name', 'M. Kumar').strip() or 'M. Kumar'
    assignee_initials = data.get('assignee_initials', '').strip()
    if not assignee_initials:
        parts = assignee_name.split()
        if len(parts) >= 2:
            assignee_initials = f"{parts[0][0]}{parts[1][0]}".upper()
        else:
            assignee_initials = assignee_name[:2].upper()

    reminder_at = None
    reminder_str = data.get('reminder_at')
    if reminder_str:
        try:
            reminder_at = datetime.fromisoformat(reminder_str.replace('Z', '+00:00'))
        except Exception:
            pass

    activity = CalendarActivity(
        farm_id=farm.id,
        crop_cycle_id=crop_cycle_id,
        title=title,
        description=data.get('description', ''),
        activity_date=activity_date,
        due_time=data.get('due_time', '09:00 AM'),
        activity_type=data.get('activity_type') or data.get('category', 'general'),
        plot_field=data.get('plot_field', 'Zone 1 · Main Field'),
        assignee_name=assignee_name,
        assignee_initials=assignee_initials,
        priority=data.get('priority', 'medium'),
        status=data.get('status', 'scheduled'),
        recurrence=data.get('recurrence', 'none'),
        estimated_cost=float(data.get('estimated_cost', 0.0) or 0.0),
        actual_cost=float(data.get('actual_cost', 0.0) or 0.0),
        notes=data.get('notes', ''),
        checklist=json.dumps(data.get('checklist', [])) if data.get('checklist') else None,
        weather_advisory=data.get('weather_advisory'),
        reminder_at=reminder_at,
    )

    db.session.add(activity)
    db.session.commit()

    return jsonify({
        'message': 'Activity scheduled successfully',
        'activity': activity.to_dict()
    }), 201


# =====================================================================
# 3. GET, UPDATE & DELETE TASK
# =====================================================================

@calendar_bp.get('/<int:activity_id>')
@jwt_required()
def get_activity(activity_id):
    user_id = _current_user_id()
    activity = CalendarActivity.query.join(Farm).filter(
        CalendarActivity.id == activity_id,
        Farm.user_id == user_id
    ).first()

    if not activity:
        return jsonify(error='Activity not found or unauthorized'), 404

    return jsonify({'activity': activity.to_dict()})


@calendar_bp.put('/<int:activity_id>')
@jwt_required()
def update_activity(activity_id):
    user_id = _current_user_id()
    activity = CalendarActivity.query.join(Farm).filter(
        CalendarActivity.id == activity_id,
        Farm.user_id == user_id
    ).first()

    if not activity:
        return jsonify(error='Activity not found or unauthorized'), 404

    data = request.get_json() or {}

    if 'title' in data and data['title'].strip():
        activity.title = data['title'].strip()
    if 'description' in data:
        activity.description = data['description']
    if 'activity_date' in data or 'due_date' in data:
        date_str = data.get('activity_date') or data.get('due_date')
        try:
            activity.activity_date = datetime.strptime(date_str, '%Y-%m-%d').date()
        except ValueError:
            pass
    if 'due_time' in data:
        activity.due_time = data['due_time']
    if 'activity_type' in data:
        activity.activity_type = data['activity_type']
    elif 'category' in data:
        activity.activity_type = data['category']
    if 'plot_field' in data:
        activity.plot_field = data['plot_field']
    if 'assignee_name' in data:
        activity.assignee_name = data['assignee_name']
        parts = activity.assignee_name.split()
        activity.assignee_initials = f"{parts[0][0]}{parts[1][0]}".upper() if len(parts) >= 2 else activity.assignee_name[:2].upper()
    if 'priority' in data:
        activity.priority = data['priority']
    if 'status' in data:
        activity.status = data['status']
        if activity.status == 'completed' and not activity.completed_at:
            activity.completed_at = datetime.utcnow()
        elif activity.status != 'completed':
            activity.completed_at = None
    if 'estimated_cost' in data:
        activity.estimated_cost = float(data['estimated_cost'] or 0.0)
    if 'actual_cost' in data:
        activity.actual_cost = float(data['actual_cost'] or 0.0)
    if 'notes' in data:
        activity.notes = data['notes']
    if 'checklist' in data:
        activity.checklist = json.dumps(data['checklist'])
    if 'weather_advisory' in data:
        activity.weather_advisory = data['weather_advisory']

    db.session.commit()
    return jsonify({
        'message': 'Activity updated successfully',
        'activity': activity.to_dict()
    })


@calendar_bp.delete('/<int:activity_id>')
@jwt_required()
def delete_activity(activity_id):
    user_id = _current_user_id()
    activity = CalendarActivity.query.join(Farm).filter(
        CalendarActivity.id == activity_id,
        Farm.user_id == user_id
    ).first()

    if not activity:
        return jsonify(error='Activity not found or unauthorized'), 404

    db.session.delete(activity)
    db.session.commit()
    return jsonify({'message': 'Activity deleted successfully'})


# =====================================================================
# 4. TOGGLE TASK COMPLETION & SNOOZE
# =====================================================================

@calendar_bp.post('/<int:activity_id>/toggle')
@jwt_required()
def toggle_activity(activity_id):
    user_id = _current_user_id()
    activity = CalendarActivity.query.join(Farm).filter(
        CalendarActivity.id == activity_id,
        Farm.user_id == user_id
    ).first()

    if not activity:
        return jsonify(error='Activity not found or unauthorized'), 404

    if activity.status == 'completed':
        activity.status = 'scheduled'
        activity.completed_at = None
    else:
        activity.status = 'completed'
        activity.completed_at = datetime.utcnow()

    db.session.commit()
    return jsonify({
        'message': f"Task marked as {activity.status}",
        'activity': activity.to_dict()
    })


@calendar_bp.post('/<int:activity_id>/snooze')
@jwt_required()
def snooze_activity(activity_id):
    user_id = _current_user_id()
    activity = CalendarActivity.query.join(Farm).filter(
        CalendarActivity.id == activity_id,
        Farm.user_id == user_id
    ).first()

    if not activity:
        return jsonify(error='Activity not found or unauthorized'), 404

    data = request.get_json() or {}
    minutes = int(data.get('minutes', 10))
    snooze_until = datetime.utcnow() + timedelta(minutes=minutes)

    activity.snooze_until = snooze_until
    activity.is_snoozed = True
    db.session.commit()

    return jsonify({
        'message': f"Reminder snoozed for {minutes} minutes",
        'snooze_until': snooze_until.isoformat(),
        'activity': activity.to_dict()
    })


# =====================================================================
# 5. IN-APP REMINDERS & NOTIFICATION CENTER
# =====================================================================

@calendar_bp.get('/notifications')
@jwt_required()
def get_calendar_notifications():
    user_id = _current_user_id()
    farm_id = request.args.get('farm_id', type=int)
    farm = _get_owned_farm(user_id, farm_id)
    if not farm:
        return jsonify({'notifications': [], 'due_reminders': [], 'unread_count': 0})

    now = datetime.utcnow()
    today = date.today()

    # Find due reminders
    due_activities = CalendarActivity.query.filter(
        CalendarActivity.farm_id == farm.id,
        CalendarActivity.status != 'completed',
        or_(
            CalendarActivity.activity_date == today,
            and_(CalendarActivity.reminder_at != None, CalendarActivity.reminder_at <= now),
            and_(CalendarActivity.snooze_until != None, CalendarActivity.snooze_until <= now)
        )
    ).order_by(CalendarActivity.activity_date.asc()).all()

    # Get user notifications
    user_notifs = Notification.query.filter_by(user_id=user_id).order_by(Notification.created_at.desc()).limit(20).all()
    unread_count = sum(1 for n in user_notifs if not n.is_read) + len(due_activities)

    return jsonify({
        'due_reminders': [a.to_dict() for a in due_activities],
        'notifications': [
            {
                'id': n.id,
                'title': n.title,
                'message': n.message,
                'notification_type': n.notification_type,
                'is_read': bool(n.is_read),
                'created_at': n.created_at.isoformat() if n.created_at else None
            }
            for n in user_notifs
        ],
        'unread_count': unread_count
    })


@calendar_bp.post('/notifications/<int:notification_id>/read')
@jwt_required()
def mark_notification_read(notification_id):
    user_id = _current_user_id()
    notif = Notification.query.filter_by(id=notification_id, user_id=user_id).first()
    if notif:
        notif.is_read = 1
        db.session.commit()
    return jsonify({'message': 'Notification marked as read'})


# =====================================================================
# 6. CROP SCHEDULE GENERATOR
# =====================================================================

@calendar_bp.post('/generate-crop-schedule')
@jwt_required()
def generate_crop_schedule():
    """Generates suggested agronomic milestones for a crop cycle before adding to calendar."""
    user_id = _current_user_id()
    data = request.get_json() or {}

    farm_id = data.get('farm_id')
    farm = _get_owned_farm(user_id, farm_id)
    if not farm:
        return jsonify(error='Farm not found'), 404

    crop_name = (data.get('crop_name') or 'Tomato').capitalize()
    planting_date_str = data.get('planting_date') or date.today().isoformat()
    try:
        base_date = datetime.strptime(planting_date_str, '%Y-%m-%d').date()
    except ValueError:
        base_date = date.today()

    plot_field = data.get('plot_field', 'Zone 1 · Main Field')

    # Agronomic schedule template mapping
    schedules_map = {
        'Tomato': [
            {'offset_days': 0, 'title': 'Land Prep & Basal Fertilizer', 'type': 'fertilizer', 'desc': 'Incorporate well-rotted farmyard manure (FYM) and NPK 50:50:50 kg/ha.'},
            {'offset_days': 5, 'title': 'Tomato Transplanting', 'type': 'sowing', 'desc': 'Transplant 25-day-old vigorous seedlings at 60x45 cm spacing in evening.'},
            {'offset_days': 12, 'title': 'First Drip Irrigation & Gap Filling', 'type': 'irrigation', 'desc': 'Check soil moisture; replace any dead or stunted saplings.'},
            {'offset_days': 22, 'title': 'Weeding & First Top Dressing (Urea)', 'type': 'weeding', 'desc': 'Manual hoeing; apply 25 kg/ha Nitrogen along rows.'},
            {'offset_days': 35, 'title': 'Staking & Trellis Support', 'type': 'general', 'desc': 'Provide bamboo stakes or string trellis to support growing branches.'},
            {'offset_days': 45, 'title': 'Early Pest & Blight Scouting', 'type': 'pest_control', 'desc': 'Scout for fruit borer eggs and leaf curl; install yellow sticky traps.'},
            {'offset_days': 60, 'title': 'Fruit Setting & Potassium Boost', 'type': 'fertilizer', 'desc': 'Foliar spray of 0:0:50 (SOP) to enhance fruit size and firmness.'},
            {'offset_days': 75, 'title': 'First Selective Tomato Harvest', 'type': 'harvesting', 'desc': 'Pick firm breaker-stage tomatoes for distant markets or red ripe for local mandi.'},
            {'offset_days': 90, 'title': 'Peak Flush Harvesting & Sorting', 'type': 'harvesting', 'desc': 'Harvest mature fruits every 3-4 days; grade by size and market price.'},
        ],
        'Wheat': [
            {'offset_days': 0, 'title': 'Ploughing & Seed Bed Preparation', 'type': 'general', 'desc': 'Ensure fine tilth with pre-sowing irrigation (paleo).'},
            {'offset_days': 3, 'title': 'Certified Seed Sowing (Line Sowing)', 'type': 'sowing', 'desc': 'Sow treated seeds at 4-5 cm depth with row spacing of 20-22 cm.'},
            {'offset_days': 21, 'title': 'Crown Root Initiation (CRI) Irrigation', 'type': 'irrigation', 'desc': 'Most critical irrigation stage for root crown development.'},
            {'offset_days': 35, 'title': 'First Weeding & Urea Top-Dressing', 'type': 'weeding', 'desc': 'Remove broadleaf weeds and apply 1/3 dose of Nitrogen.'},
            {'offset_days': 45, 'title': 'Tillering Stage Irrigation', 'type': 'irrigation', 'desc': 'Maintain adequate soil moisture during active tillering.'},
            {'offset_days': 65, 'title': 'Late Jointing Stage Inspection', 'type': 'pest_control', 'desc': 'Check for aphids and yellow rust symptoms.'},
            {'offset_days': 85, 'title': 'Flowering & Grain Filling Irrigation', 'type': 'irrigation', 'desc': 'Ensure no water stress during milk to soft dough stage.'},
            {'offset_days': 120, 'title': 'Wheat Harvesting & Threshing', 'type': 'harvesting', 'desc': 'Harvest when grain moisture drops below 14% and ears turn golden yellow.'},
        ],
        'Maize': [
            {'offset_days': 0, 'title': 'Deep Ploughing & Furrow Preparation', 'type': 'general', 'desc': 'Prepare ridges and furrows 60 cm apart.'},
            {'offset_days': 2, 'title': 'Maize Seed Sowing (Dibbling)', 'type': 'sowing', 'desc': 'Dibble seeds at 20 cm spacing on ridges.'},
            {'offset_days': 15, 'title': 'Knee-High Stage Irrigation & Thinning', 'type': 'irrigation', 'desc': 'Thin to 1 healthy plant per hill; light irrigation.'},
            {'offset_days': 30, 'title': 'Fall Armyworm (FAW) Inspection', 'type': 'pest_control', 'desc': 'Inspect whorls for pinholes and apply biocontrol/neem spray.'},
            {'offset_days': 45, 'title': 'Tasseling Stage Nitrogen Top Dressing', 'type': 'fertilizer', 'desc': 'Apply 35 kg/ha Nitrogen around root zone and earthing up.'},
            {'offset_days': 65, 'title': 'Silking & Cob Filling Irrigation', 'type': 'irrigation', 'desc': 'Critical moisture sensitive phase for cob kernel filling.'},
            {'offset_days': 95, 'title': 'Cob Harvesting & De-husking', 'type': 'harvesting', 'desc': 'Harvest when husks turn dry paper-white and kernels are hard.'},
        ]
    }

    milestones = schedules_map.get(crop_name, schedules_map['Tomato'])

    suggestions = []
    for m in milestones:
        due = base_date + timedelta(days=m['offset_days'])
        suggestions.append({
            'title': m['title'],
            'activity_date': due.isoformat(),
            'due_time': '08:00 AM',
            'activity_type': m['type'],
            'category': m['type'],
            'plot_field': plot_field,
            'description': m['desc'],
            'priority': 'high' if m['type'] in ('sowing', 'harvesting', 'irrigation') else 'medium',
            'crop_name': crop_name,
        })

    return jsonify({
        'crop_name': crop_name,
        'planting_date': base_date.isoformat(),
        'total_milestones': len(suggestions),
        'suggested_tasks': suggestions
    })


# =====================================================================
# 7. GEMINI AI: PLAN MY WEEK
# =====================================================================

@calendar_bp.post('/ai-plan-week')
@jwt_required()
def ai_plan_week():
    user_id = _current_user_id()
    data = request.get_json() or {}

    farm_id = data.get('farm_id')
    farm = _get_owned_farm(user_id, farm_id)
    if not farm:
        return jsonify(error='Farm not found'), 404

    # 1. Retrieve farm context
    crop_cycles = CropCycle.query.filter_by(farm_id=farm.id, status='active').all()
    crop_info = [f"{c.crop_name} (Planted: {c.planting_date or 'Recent'}, Stage: {c.current_stage or 'Vegetative'})" for c in crop_cycles]

    # 2. Retrieve existing pending tasks
    pending_tasks = CalendarActivity.query.filter(
        CalendarActivity.farm_id == farm.id,
        CalendarActivity.status != 'completed'
    ).order_by(CalendarActivity.activity_date.asc()).limit(10).all()
    pending_info = [f"{t.title} on {t.activity_date} ({t.activity_type})" for t in pending_tasks]

    # 3. Retrieve live weather
    weather_summary = "28°C, Mostly Sunny, light wind"
    if farm.latitude and farm.longitude:
        try:
            from services.weather_service import get_weather
            w = get_weather(float(farm.latitude), float(farm.longitude))
            weather_summary = f"{w.get('temperature', 28)}°C, {w.get('condition', 'Clear')}, Wind: {w.get('wind_kmh', 12)} km/h, Rain Chance: {w.get('rain_chance', 10)}%"
        except Exception as e:
            logger.warning(f"Weather lookup error for AI Plan: {e}")

    # 4. Formulate Prompt for Gemini
    today = date.today()
    week_start = today
    week_end = today + timedelta(days=7)

    prompt = f"""Act as a seasoned Indian Agricultural Agronomist and smart farming advisor for Agri Mitra.
Analyze the following farm data and generate an intelligent, prioritized 7-day Weekly Farming Plan (from {week_start.isoformat()} to {week_end.isoformat()}).

Farm: {farm.farm_name}
Location: {farm.village or ''}, {farm.district or ''}, {farm.state or 'Karnataka'}
Soil Type: {farm.soil_type or 'Red Soil'}
Irrigation: {farm.irrigation_type or 'Drip Irrigation'}
Active Crops: {', '.join(crop_info) if crop_info else 'Tomato, Maize'}
Pending Tasks: {', '.join(pending_info) if pending_info else 'Regular weeding and irrigation checks'}
Current Weather Forecast: {weather_summary}

Requirements:
- Plan 3 to 5 high-impact, actionable tasks spread across the upcoming week.
- Take real weather into account (e.g. advise avoiding foliar sprays if rain is likely; plan irrigation checks).
- Provide a brief scientific explanation for each task.
- Output MUST be valid, strict JSON format with this exact schema:

{{
  "weekly_summary": "1-2 sentence encouraging overview of the week's key farming priorities.",
  "weather_advisory": "1 actionable weather precaution for this week.",
  "recommended_tasks": [
    {{
      "title": "Concise task title",
      "activity_date": "{today.isoformat()}",
      "due_time": "08:00 AM",
      "activity_type": "irrigation | fertilizer | pest_control | weeding | harvesting | general",
      "plot_field": "Zone 1 · Main Field",
      "priority": "high | medium | low",
      "explanation": "Why this task should be done now."
    }}
  ]
}}
"""

    try:
        from services.ai_provider_service import generate_text
        res = generate_text(prompt, json_mode=True)
        raw_text = res.get('text', '')
        if raw_text:
            cleaned = raw_text.strip()
            if cleaned.startswith('```'):
                cleaned = cleaned.split('\n', 1)[1]
                if cleaned.endswith('```'):
                    cleaned = cleaned.rsplit('\n', 1)[0]
            parsed = json.loads(cleaned)
            return jsonify({
                'success': True,
                'plan': parsed
            })
    except Exception as e:
        logger.warning(f"Gemini AI Plan My Week fallback: {e}")

    # Agronomic fallback plan if AI is rate-limited or offline
    fallback_plan = {
        "weekly_summary": f"Your farm in {farm.district or 'Karnataka'} is entering a crucial vegetative cycle. Focus on calibrated drip irrigation and root-zone nutrient absorption.",
        "weather_advisory": "Moderate temperatures and sunny conditions make this week ideal for early-morning fertilization and pest scouting.",
        "recommended_tasks": [
            {
                "title": "Drip Irrigation — Zone 3",
                "activity_date": (today + timedelta(days=1)).isoformat(),
                "due_time": "07:30 AM",
                "activity_type": "irrigation",
                "plot_field": "Zone 3 · West Block",
                "priority": "high",
                "explanation": "Maintain root moisture before afternoon heat."
            },
            {
                "title": "NPK Fertilization",
                "activity_date": (today + timedelta(days=2)).isoformat(),
                "due_time": "09:00 AM",
                "activity_type": "fertilizer",
                "plot_field": "Zone 1 · South Field",
                "priority": "high",
                "explanation": "Boost leaf canopy growth and stem strength."
            },
            {
                "title": "Pest Control — Aphids Scouting",
                "activity_date": (today + timedelta(days=4)).isoformat(),
                "due_time": "10:00 AM",
                "activity_type": "pest_control",
                "plot_field": "Zone 2 · Greenhouse",
                "priority": "medium",
                "explanation": "Early detection prevents viral spread across beds."
            },
            {
                "title": "Soil Aeration & Weeding",
                "activity_date": (today + timedelta(days=5)).isoformat(),
                "due_time": "08:30 AM",
                "activity_type": "weeding",
                "plot_field": "Zone 5 · Central",
                "priority": "medium",
                "explanation": "Loosen crust to improve oxygen permeability."
            }
        ]
    }

    return jsonify({
        'success': True,
        'plan': fallback_plan
    })


# =====================================================================
# 8. BATCH APPROVE TASKS (ADD TO CALENDAR)
# =====================================================================

@calendar_bp.post('/batch-add')
@jwt_required()
def batch_add_activities():
    user_id = _current_user_id()
    data = request.get_json() or {}

    farm_id = data.get('farm_id')
    farm = _get_owned_farm(user_id, farm_id)
    if not farm:
        return jsonify(error='Farm not found'), 404

    tasks = data.get('tasks', [])
    if not tasks:
        return jsonify(error='No tasks provided'), 400

    created = []
    for item in tasks:
        title = item.get('title', '').strip()
        if not title:
            continue

        date_str = item.get('activity_date') or item.get('due_date') or date.today().isoformat()
        try:
            act_date = datetime.strptime(date_str, '%Y-%m-%d').date()
        except ValueError:
            act_date = date.today()

        assignee = item.get('assignee_name', 'M. Kumar')
        parts = assignee.split()
        initials = item.get('assignee_initials') or (f"{parts[0][0]}{parts[1][0]}".upper() if len(parts) >= 2 else 'MK')

        act = CalendarActivity(
            farm_id=farm.id,
            crop_cycle_id=item.get('crop_cycle_id'),
            title=title,
            description=item.get('description') or item.get('explanation', ''),
            activity_date=act_date,
            due_time=item.get('due_time', '09:00 AM'),
            activity_type=item.get('activity_type') or item.get('category', 'general'),
            plot_field=item.get('plot_field', 'Zone 1 · Main Field'),
            assignee_name=assignee,
            assignee_initials=initials,
            priority=item.get('priority', 'medium'),
            status='scheduled',
            weather_advisory=item.get('weather_advisory'),
        )
        db.session.add(act)
        created.append(act)

    db.session.commit()

    return jsonify({
        'message': f"Successfully scheduled {len(created)} tasks to your farm calendar.",
        'activities': [a.to_dict() for a in created]
    }), 201
