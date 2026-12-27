from datetime import datetime

from werkzeug.security import check_password_hash, generate_password_hash

from .extensions import db


IDENTIFIER = db.BigInteger().with_variant(db.Integer, 'sqlite')


class TimestampMixin:
    created_at = db.Column(
        db.DateTime,
        nullable=False,
        default=datetime.utcnow
    )

    updated_at = db.Column(
        db.DateTime,
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow
    )


class User(TimestampMixin, db.Model):
    __tablename__ = 'users'

    id = db.Column(IDENTIFIER, primary_key=True)
    full_name = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(150), unique=True, nullable=False, index=True)
    phone = db.Column(db.String(20), unique=True)
    password_hash = db.Column(db.String(255), nullable=False)
    preferred_language = db.Column(
        db.String(20),
        nullable=False,
        default='en'
    )
    profile_image_url = db.Column(db.String(500))

    farms = db.relationship(
        'Farm',
        back_populates='user',
        cascade='all, delete-orphan'
    )

    feedback = db.relationship(
        'Feedback',
        back_populates='user',
        cascade='all, delete-orphan'
    )

    ai_analyses = db.relationship(
        'AIConversation',
        back_populates='user',
        cascade='all, delete-orphan'
    )

    notifications = db.relationship(
        'Notification',
        back_populates='user',
        cascade='all, delete-orphan'
    )

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)

    def to_dict(self):
        return {
            'id': self.id,
            'full_name': self.full_name,
            'email': self.email,
            'phone': self.phone,
            'preferred_language': self.preferred_language
        }


class Farm(TimestampMixin, db.Model):
    __tablename__ = 'farms'

    id = db.Column(IDENTIFIER, primary_key=True)
    user_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('users.id', ondelete='CASCADE'),
        nullable=False,
        index=True
    )

    farm_name = db.Column(db.String(150), nullable=False)
    area_acres = db.Column(db.Numeric(10, 2))
    state = db.Column(db.String(100))
    district = db.Column(db.String(100))
    taluk = db.Column(db.String(100))
    village = db.Column(db.String(100))
    latitude = db.Column(db.Numeric(10, 7))
    longitude = db.Column(db.Numeric(10, 7))
    soil_type = db.Column(db.String(100))
    irrigation_type = db.Column(db.String(100))
    water_source = db.Column(db.String(100))
    farming_type = db.Column(db.String(100))
    soil_ph = db.Column(db.Numeric(5, 2))
    pincode = db.Column(db.String(20))
    country = db.Column(db.String(100), default='India')
    full_address = db.Column(db.String(255))
    location_text = db.Column(db.String(255))
    is_active = db.Column(db.Boolean, default=False)

    user = db.relationship('User', back_populates='farms')

    crop_cycles = db.relationship(
        'CropCycle',
        back_populates='farm',
        cascade='all, delete-orphan'
    )

    sensor_readings = db.relationship(
        'SensorReading',
        back_populates='farm',
        cascade='all, delete-orphan'
    )

    recommendations = db.relationship(
        'CropRecommendation',
        back_populates='farm'
    )

    activities = db.relationship(
        'CalendarActivity',
        back_populates='farm',
        cascade='all, delete-orphan'
    )

    expenses = db.relationship(
        'Expense',
        back_populates='farm',
        cascade='all, delete-orphan'
    )

    harvests = db.relationship(
        'HarvestRecord',
        back_populates='farm',
        cascade='all, delete-orphan'
    )

    sales = db.relationship(
        'Sale',
        back_populates='farm',
        cascade='all, delete-orphan'
    )

    progress_records = db.relationship(
        'FieldCropProgress',
        back_populates='farm',
        cascade='all, delete-orphan'
    )

    crop_images = db.relationship(
        'CropImage',
        back_populates='farm',
        cascade='all, delete-orphan'
    )

    ai_analyses = db.relationship(
        'AIConversation',
        back_populates='farm'
    )

    def to_dict(self):
        return {
            column.name: getattr(self, column.name)
            for column in self.__table__.columns
            if column.name not in (
                'user_id',
                'created_at',
                'updated_at'
            )
        }


class SoilTest(TimestampMixin, db.Model):
    __tablename__ = 'soil_tests'

    id = db.Column(IDENTIFIER, primary_key=True)
    farm_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('farms.id', ondelete='CASCADE'),
        nullable=False,
        index=True
    )
    recorded_on = db.Column(db.Date, nullable=False, default=datetime.utcnow)
    nitrogen = db.Column(db.Numeric(10, 2))
    phosphorus = db.Column(db.Numeric(10, 2))
    potassium = db.Column(db.Numeric(10, 2))
    soil_ph = db.Column(db.Numeric(5, 2))
    temperature = db.Column(db.Numeric(5, 2))
    humidity = db.Column(db.Numeric(5, 2))
    notes = db.Column(db.Text)

    farm = db.relationship('Farm', backref=db.backref('soil_tests', lazy=True, cascade='all, delete-orphan'))

    def to_dict(self):
        return {
            'id': self.id,
            'farm_id': self.farm_id,
            'recorded_on': self.recorded_on.isoformat() if self.recorded_on else None,
            'nitrogen': float(self.nitrogen) if self.nitrogen is not None else None,
            'phosphorus': float(self.phosphorus) if self.phosphorus is not None else None,
            'potassium': float(self.potassium) if self.potassium is not None else None,
            'soil_ph': float(self.soil_ph) if self.soil_ph is not None else None,
            'temperature': float(self.temperature) if self.temperature is not None else None,
            'humidity': float(self.humidity) if self.humidity is not None else None,
            'notes': self.notes,
        }


class Crop(TimestampMixin, db.Model):
    __tablename__ = 'crops'

    id = db.Column(IDENTIFIER, primary_key=True)
    name = db.Column(
        db.String(100),
        nullable=False,
        unique=True,
        index=True
    )
    scientific_name = db.Column(db.String(150))
    category = db.Column(db.String(80))
    description = db.Column(db.Text)
    active = db.Column(
        db.Boolean,
        nullable=False,
        default=True,
        index=True
    )

    crop_cycles = db.relationship(
        'CropCycle',
        back_populates='crop'
    )


class CropIllustration(TimestampMixin, db.Model):
    __tablename__ = 'crop_illustrations'

    id = db.Column(IDENTIFIER, primary_key=True)
    crop_key = db.Column(db.String(80), nullable=False, index=True)
    crop_name = db.Column(db.String(120), nullable=False)
    stage_key = db.Column(db.String(80), nullable=True, default='default', index=True)
    image_url = db.Column(db.String(500), nullable=False)
    source_type = db.Column(db.String(50), default='ai_generated')
    caption = db.Column(db.String(255), nullable=True)
    is_active = db.Column(db.Boolean, default=True)

    def to_dict(self):
        return {
            'id': self.id,
            'crop_key': self.crop_key,
            'crop_name': self.crop_name,
            'stage_key': self.stage_key or 'default',
            'image_url': self.image_url,
            'source_type': self.source_type,
            'caption': self.caption,
            'is_active': self.is_active,
            'created_at': self.created_at.isoformat() if self.created_at else None,
        }


class CropCycle(TimestampMixin, db.Model):
    __tablename__ = 'crop_cycles'

    id = db.Column(IDENTIFIER, primary_key=True)

    farm_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('farms.id', ondelete='CASCADE'),
        nullable=False,
        index=True
    )

    crop_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('crops.id', ondelete='RESTRICT'),
        nullable=True,
        index=True
    )

    crop_name = db.Column(db.String(100))
    variety = db.Column(db.String(100))
    field_name = db.Column(db.String(100))
    area_planted = db.Column(db.Numeric(10, 2))
    area_unit = db.Column(db.String(30), default='Acres')
    planting_method = db.Column(db.String(80))
    seed_source = db.Column(db.String(150))
    cultivation_method = db.Column(db.String(80))
    irrigation_method = db.Column(db.String(80))
    target_yield = db.Column(db.Numeric(12, 2))
    target_yield_unit = db.Column(db.String(30), default='quintals')
    growth_duration_days = db.Column(db.Integer)
    planting_date = db.Column(db.Date)
    expected_harvest_date = db.Column(db.Date)
    actual_harvest_date = db.Column(db.Date)

    status = db.Column(
        db.String(30),
        nullable=False,
        default='planned',
        index=True
    )

    notes = db.Column(db.Text)

    farm = db.relationship(
        'Farm',
        back_populates='crop_cycles'
    )

    crop = db.relationship(
        'Crop',
        back_populates='crop_cycles'
    )

    activities = db.relationship(
        'CalendarActivity',
        back_populates='crop_cycle'
    )

    expenses = db.relationship(
        'Expense',
        back_populates='crop_cycle'
    )

    harvests = db.relationship(
        'HarvestRecord',
        back_populates='crop_cycle'
    )

    progress_records = db.relationship(
        'FieldCropProgress',
        back_populates='crop_cycle',
        cascade='all, delete-orphan'
    )

    images = db.relationship(
        'CropImage',
        back_populates='crop_cycle',
        cascade='all, delete-orphan'
    )

    stages = db.relationship(
        'CropStageProgress',
        back_populates='crop_cycle',
        cascade='all, delete-orphan',
        order_by='CropStageProgress.stage_order.asc()'
    )


class SensorReading(db.Model):
    __tablename__ = 'sensor_readings'

    id = db.Column(IDENTIFIER, primary_key=True)

    farm_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('farms.id', ondelete='CASCADE'),
        nullable=False,
        index=True
    )

    temperature = db.Column(db.Numeric(6, 2))
    humidity = db.Column(db.Numeric(6, 2))
    soil_moisture = db.Column(db.Numeric(6, 2))

    recorded_at = db.Column(
        db.DateTime,
        nullable=False,
        default=datetime.utcnow,
        index=True
    )

    farm = db.relationship(
        'Farm',
        back_populates='sensor_readings'
    )


class CropRecommendation(db.Model):
    __tablename__ = 'crop_recommendations'

    id = db.Column(IDENTIFIER, primary_key=True)

    user_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('users.id', ondelete='CASCADE'),
        index=True
    )

    farm_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('farms.id', ondelete='SET NULL'),
        index=True
    )

    nitrogen = db.Column(db.Numeric(10, 2))
    phosphorus = db.Column(db.Numeric(10, 2))
    potassium = db.Column(db.Numeric(10, 2))
    soil_ph = db.Column(db.Numeric(5, 2))
    temperature = db.Column(db.Numeric(6, 2))
    humidity = db.Column(db.Numeric(6, 2))
    rainfall = db.Column(db.Numeric(10, 2))
    soil_moisture = db.Column(db.Numeric(10, 2))

    recommended_crop = db.Column(
        db.String(100),
        nullable=False
    )

    confidence = db.Column(db.Numeric(8, 6))
    ai_explanation = db.Column(db.Text)
    notes = db.Column(db.Text)

    created_at = db.Column(
        db.DateTime,
        nullable=False,
        default=datetime.utcnow,
        index=True
    )

    farm = db.relationship(
        'Farm',
        back_populates='recommendations'
    )


class CalendarActivity(TimestampMixin, db.Model):
    __tablename__ = 'calendar_activities'

    id = db.Column(IDENTIFIER, primary_key=True)

    farm_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('farms.id', ondelete='CASCADE'),
        nullable=False,
        index=True
    )

    crop_cycle_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('crop_cycles.id', ondelete='SET NULL'),
        index=True
    )

    title = db.Column(db.String(200), nullable=False)
    description = db.Column(db.Text)

    activity_date = db.Column(
        db.Date,
        nullable=False,
        index=True
    )

    priority = db.Column(
        db.String(20),
        nullable=False,
        default='medium'
    )

    status = db.Column(
        db.String(20),
        nullable=False,
        default='pending',
        index=True
    )

    completed_at = db.Column(db.DateTime)

    activity_type = db.Column(db.String(50), default='general')
    due_time = db.Column(db.String(20), default='09:00 AM')
    plot_field = db.Column(db.String(100), default='Main Field')
    assignee_name = db.Column(db.String(100), default='Farmer')
    assignee_initials = db.Column(db.String(10), default='AG')
    reminder_at = db.Column(db.DateTime, nullable=True)
    snooze_until = db.Column(db.DateTime, nullable=True)
    is_snoozed = db.Column(db.Boolean, default=False)
    notification_sent = db.Column(db.Boolean, default=False)
    recurrence = db.Column(db.String(30), default='none')
    estimated_cost = db.Column(db.Numeric(12, 2), default=0.00)
    actual_cost = db.Column(db.Numeric(12, 2), default=0.00)
    notes = db.Column(db.Text, nullable=True)
    checklist = db.Column(db.Text, nullable=True)
    weather_advisory = db.Column(db.String(255), nullable=True)

    farm = db.relationship(
        'Farm',
        back_populates='activities'
    )

    crop_cycle = db.relationship(
        'CropCycle',
        back_populates='activities'
    )

    def to_dict(self):
        import json
        crop_name = None
        if self.crop_cycle:
            crop_name = getattr(self.crop_cycle, 'crop_name', None) or getattr(self.crop_cycle, 'name', None)

        parsed_checklist = []
        if self.checklist:
            try:
                parsed_checklist = json.loads(self.checklist)
            except Exception:
                parsed_checklist = []

        return {
            'id': self.id,
            'farm_id': self.farm_id,
            'crop_cycle_id': self.crop_cycle_id,
            'crop_name': crop_name,
            'title': self.title,
            'description': self.description,
            'activity_date': self.activity_date.isoformat() if self.activity_date else None,
            'due_date': self.activity_date.isoformat() if self.activity_date else None,
            'due_time': self.due_time or '09:00 AM',
            'priority': self.priority or 'medium',
            'status': self.status or 'pending',
            'activity_type': self.activity_type or 'general',
            'category': self.activity_type or 'general',
            'plot_field': self.plot_field or 'Main Field',
            'assignee_name': self.assignee_name or 'Farmer',
            'assignee_initials': self.assignee_initials or 'AG',
            'reminder_at': self.reminder_at.isoformat() if self.reminder_at else None,
            'snooze_until': self.snooze_until.isoformat() if self.snooze_until else None,
            'is_snoozed': bool(self.is_snoozed),
            'notification_sent': bool(self.notification_sent),
            'recurrence': self.recurrence or 'none',
            'estimated_cost': float(self.estimated_cost) if self.estimated_cost is not None else 0.0,
            'actual_cost': float(self.actual_cost) if self.actual_cost is not None else 0.0,
            'notes': self.notes,
            'checklist': parsed_checklist,
            'weather_advisory': self.weather_advisory,
            'completed_at': self.completed_at.isoformat() if self.completed_at else None,
            'created_at': self.created_at.isoformat() if hasattr(self, 'created_at') and self.created_at else None,
        }


class Expense(db.Model):
    __tablename__ = 'expenses'

    id = db.Column(IDENTIFIER, primary_key=True)

    farm_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('farms.id', ondelete='CASCADE'),
        nullable=False,
        index=True
    )

    crop_cycle_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('crop_cycles.id', ondelete='SET NULL'),
        index=True
    )

    category = db.Column(
        db.String(50),
        nullable=False,
        index=True
    )

    description = db.Column(db.String(255))

    amount = db.Column(
        db.Numeric(12, 2),
        nullable=False
    )

    expense_date = db.Column(
        db.Date,
        nullable=False,
        index=True
    )

    created_at = db.Column(
        db.DateTime,
        nullable=False,
        default=datetime.utcnow
    )

    farm = db.relationship(
        'Farm',
        back_populates='expenses'
    )

    crop_cycle = db.relationship(
        'CropCycle',
        back_populates='expenses'
    )


class HarvestRecord(db.Model):
    __tablename__ = 'harvest_records'

    id = db.Column(IDENTIFIER, primary_key=True)

    farm_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('farms.id', ondelete='CASCADE'),
        nullable=False,
        index=True
    )

    crop_cycle_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('crop_cycles.id', ondelete='SET NULL'),
        index=True
    )

    harvest_date = db.Column(
        db.Date,
        nullable=False,
        index=True
    )

    quantity = db.Column(
        db.Numeric(12, 2),
        nullable=False
    )

    unit = db.Column(
        db.String(30),
        nullable=False,
        default='kg'
    )

    quality_grade = db.Column(db.String(50))
    losses_quantity = db.Column(db.Numeric(12, 2), default=0.00)
    selling_price = db.Column(db.Numeric(12, 2))
    total_revenue = db.Column(db.Numeric(14, 2), default=0.00)
    buyer_or_mandi = db.Column(db.String(150))
    notes = db.Column(db.Text)

    created_at = db.Column(
        db.DateTime,
        nullable=False,
        default=datetime.utcnow
    )

    farm = db.relationship(
        'Farm',
        back_populates='harvests'
    )

    crop_cycle = db.relationship(
        'CropCycle',
        back_populates='harvests'
    )

    sales = db.relationship(
        'Sale',
        back_populates='harvest'
    )


class Sale(db.Model):
    __tablename__ = 'sales'

    id = db.Column(IDENTIFIER, primary_key=True)

    farm_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('farms.id', ondelete='CASCADE'),
        nullable=False,
        index=True
    )

    harvest_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('harvest_records.id', ondelete='SET NULL'),
        index=True
    )

    crop_name = db.Column(
        db.String(100),
        nullable=False
    )

    mandi_name = db.Column(db.String(150))
    mandi_location = db.Column(db.String(200))

    quantity = db.Column(
        db.Numeric(12, 2),
        nullable=False
    )

    unit = db.Column(
        db.String(30),
        nullable=False,
        default='kg'
    )

    price_per_unit = db.Column(
        db.Numeric(12, 2),
        nullable=False
    )

    total_revenue = db.Column(
        db.Numeric(14, 2),
        nullable=False
    )

    sale_date = db.Column(
        db.Date,
        nullable=False,
        index=True
    )

    notes = db.Column(db.Text)

    created_at = db.Column(
        db.DateTime,
        nullable=False,
        default=datetime.utcnow
    )

    farm = db.relationship(
        'Farm',
        back_populates='sales'
    )

    harvest = db.relationship(
        'HarvestRecord',
        back_populates='sales'
    )


class Feedback(db.Model):
    __tablename__ = 'feedback'

    id = db.Column(IDENTIFIER, primary_key=True)

    user_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('users.id', ondelete='CASCADE'),
        nullable=False,
        index=True
    )

    rating = db.Column(db.Integer)
    category = db.Column(db.String(50))

    message = db.Column(
        db.Text,
        nullable=False
    )

    created_at = db.Column(
        db.DateTime,
        nullable=False,
        default=datetime.utcnow
    )

    user = db.relationship(
        'User',
        back_populates='feedback'
    )


class FieldCropProgress(db.Model):
    __tablename__ = 'field_crop_progress'

    id = db.Column(IDENTIFIER, primary_key=True)

    farm_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('farms.id', ondelete='CASCADE'),
        nullable=False,
        index=True
    )

    crop_cycle_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('crop_cycles.id', ondelete='CASCADE'),
        nullable=False,
        index=True
    )

    recorded_on = db.Column(
        db.Date,
        nullable=False,
        index=True
    )

    growth_stage = db.Column(db.String(80))
    health_score = db.Column(db.Numeric(5, 2))
    soil_moisture = db.Column(db.Numeric(6, 2))
    notes = db.Column(db.Text)
    image_url = db.Column(db.String(500))

    # Crop Monitor observation detail fields (nullable for backwards
    # compatibility with rows written by older versions).
    plant_condition = db.Column(db.String(80))
    symptoms = db.Column(db.Text)
    soil_notes = db.Column(db.Text)
    field_notes = db.Column(db.Text)
    follow_up_date = db.Column(db.Date, index=True)
    recorded_at = db.Column(db.DateTime, nullable=True)

    created_at = db.Column(
        db.DateTime,
        nullable=False,
        default=datetime.utcnow
    )

    farm = db.relationship(
        'Farm',
        back_populates='progress_records'
    )

    crop_cycle = db.relationship(
        'CropCycle',
        back_populates='progress_records'
    )


class CropImage(db.Model):
    __tablename__ = 'crop_images'

    id = db.Column(IDENTIFIER, primary_key=True)

    farm_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('farms.id', ondelete='CASCADE'),
        nullable=False,
        index=True
    )

    crop_cycle_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('crop_cycles.id', ondelete='CASCADE'),
        nullable=False,
        index=True
    )

    filename = db.Column(db.String(255), nullable=True)
    image_url = db.Column(db.String(500), nullable=True)
    caption = db.Column(db.String(500))
    image_date = db.Column(
        db.Date,
        nullable=True,
        index=True
    )

    created_at = db.Column(
        db.DateTime,
        nullable=True,
        default=datetime.utcnow
    )

    farm = db.relationship(
        'Farm',
        back_populates='crop_images'
    )

    crop_cycle = db.relationship(
        'CropCycle',
        back_populates='images'
    )


class AIConversation(TimestampMixin, db.Model):
    __tablename__ = 'ai_conversations'

    id = db.Column(IDENTIFIER, primary_key=True)

    user_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('users.id', ondelete='CASCADE'),
        nullable=False,
        index=True
    )

    farm_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('farms.id', ondelete='SET NULL'),
        index=True
    )

    user_message = db.Column(
        db.Text,
        nullable=False
    )

    ai_response = db.Column(
        db.Text,
        nullable=False
    )

    language = db.Column(
        db.String(20),
        nullable=False,
        default='en'
    )

    user = db.relationship(
        'User',
        back_populates='ai_analyses'
    )

    farm = db.relationship(
        'Farm',
        back_populates='ai_analyses'
    )


class AIConversationThread(TimestampMixin, db.Model):
    __tablename__ = 'ai_conversation_threads'

    id = db.Column(IDENTIFIER, primary_key=True)
    user_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('users.id', ondelete='CASCADE'),
        nullable=False,
        index=True
    )
    farm_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('farms.id', ondelete='SET NULL'),
        index=True
    )
    title = db.Column(db.String(255), nullable=False, default='New Farming Consultation')
    pinned = db.Column(db.Boolean, default=False)

    messages = db.relationship(
        'AIMessage',
        back_populates='thread',
        cascade='all, delete-orphan',
        order_by='AIMessage.created_at.asc()'
    )

    def to_dict(self):
        msg_list = list(self.messages) if self.messages else []
        last_content = ''
        if msg_list:
            last_content = msg_list[-1].content[:120]
        return {
            'id': self.id,
            'user_id': self.user_id,
            'farm_id': self.farm_id,
            'title': self.title,
            'pinned': bool(self.pinned),
            'message_count': len(msg_list),
            'last_message': last_content,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
        }


class AIMessage(TimestampMixin, db.Model):
    __tablename__ = 'ai_messages'

    id = db.Column(IDENTIFIER, primary_key=True)
    thread_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('ai_conversation_threads.id', ondelete='CASCADE'),
        nullable=False,
        index=True
    )
    user_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('users.id', ondelete='CASCADE'),
        nullable=False,
        index=True
    )
    role = db.Column(db.String(20), nullable=False)  # 'user' | 'assistant'
    content = db.Column(db.Text, nullable=False)
    image_url = db.Column(db.String(500), nullable=True)  # Uploaded image path
    generated_image_url = db.Column(db.String(500), nullable=True)  # AI illustration path
    meta_json = db.Column(db.Text, nullable=True)  # Structured JSON recommendations, actions, checks
    language = db.Column(db.String(20), nullable=False, default='en')

    thread = db.relationship('AIConversationThread', back_populates='messages')

    def to_dict(self):
        import json
        meta = None
        if self.meta_json:
            try:
                meta = json.loads(self.meta_json)
            except Exception:
                meta = None
        return {
            'id': self.id,
            'thread_id': self.thread_id,
            'role': self.role,
            'content': self.content,
            'image_url': self.image_url,
            'generated_image_url': self.generated_image_url,
            'meta': meta,
            'language': self.language,
            'created_at': self.created_at.isoformat() if self.created_at else None,
        }


class AISavedAdvice(TimestampMixin, db.Model):
    __tablename__ = 'ai_saved_advice'

    id = db.Column(IDENTIFIER, primary_key=True)
    user_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('users.id', ondelete='CASCADE'),
        nullable=False,
        index=True
    )
    farm_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('farms.id', ondelete='SET NULL'),
        index=True
    )
    title = db.Column(db.String(255), nullable=False)
    advice_text = db.Column(db.Text, nullable=False)
    category = db.Column(db.String(80), nullable=False, default='general')
    crop_name = db.Column(db.String(100), nullable=True)
    source = db.Column(db.String(100), nullable=True, default='Agri Mitra Agent')

    def to_dict(self):
        return {
            'id': self.id,
            'user_id': self.user_id,
            'farm_id': self.farm_id,
            'title': self.title,
            'advice_text': self.advice_text,
            'category': self.category,
            'crop_name': self.crop_name,
            'source': self.source,
            'created_at': self.created_at.isoformat() if self.created_at else None,
        }


class Notification(db.Model):
    __tablename__ = 'notifications'

    id = db.Column(IDENTIFIER, primary_key=True)

    user_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('users.id', ondelete='CASCADE'),
        nullable=False,
        index=True
    )

    title = db.Column(
        db.String(200),
        nullable=False
    )

    message = db.Column(
        db.Text,
        nullable=False
    )

    notification_type = db.Column(
        db.String(50),
        nullable=False,
        default='general'
    )

    is_read = db.Column(
        db.Boolean,
        nullable=False,
        default=False,
        index=True
    )

    created_at = db.Column(
        db.DateTime,
        nullable=False,
        default=datetime.utcnow,
        index=True
    )

    user = db.relationship(
        'User',
        back_populates='notifications'
    )


class RevokedToken(db.Model):
    __tablename__ = 'revoked_tokens'

    id = db.Column(
        IDENTIFIER,
        primary_key=True
    )

    jti = db.Column(
        db.String(36),
        nullable=False,
        unique=True,
        index=True
    )

    user_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('users.id', ondelete='CASCADE'),
        nullable=False,
        index=True
    )

    revoked_at = db.Column(
        db.DateTime,
        nullable=False,
        default=datetime.utcnow
    )

    expires_at = db.Column(
        db.DateTime,
        nullable=False
    )

    user = db.relationship('User')


class CropStageProgress(db.Model):
    """Tracks persistent checkpoint milestones, checklists, and stage completion for a crop cycle."""
    __tablename__ = 'crop_stage_progress'

    id = db.Column(IDENTIFIER, primary_key=True)

    crop_cycle_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('crop_cycles.id', ondelete='CASCADE'),
        nullable=False,
        index=True
    )

    stage_key = db.Column(db.String(50), nullable=False, index=True)
    stage_order = db.Column(db.Integer, nullable=False, default=1)
    stage_name = db.Column(db.String(120), nullable=False)
    description = db.Column(db.Text)

    status = db.Column(
        db.String(30),
        nullable=False,
        default='upcoming',
        index=True
    )  # upcoming, in_progress, completed, needs_review

    started_at = db.Column(db.DateTime, nullable=True)
    completed_at = db.Column(db.DateTime, nullable=True)
    completed_by_user_id = db.Column(
        IDENTIFIER,
        db.ForeignKey('users.id', ondelete='SET NULL'),
        nullable=True
    )

    checklists_json = db.Column(db.Text, nullable=True)
    observation_notes = db.Column(db.Text, nullable=True)
    plant_condition = db.Column(db.String(80), nullable=True)
    soil_condition = db.Column(db.String(120), nullable=True)
    seedlings_emerged = db.Column(db.String(40), nullable=True)

    created_at = db.Column(
        db.DateTime,
        nullable=False,
        default=datetime.utcnow
    )
    updated_at = db.Column(
        db.DateTime,
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow
    )

    crop_cycle = db.relationship(
        'CropCycle',
        back_populates='stages'
    )
    completed_by = db.relationship('User', foreign_keys=[completed_by_user_id])
