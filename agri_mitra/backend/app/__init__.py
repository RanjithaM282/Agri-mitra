import os

from flask import Flask
from sqlalchemy import inspect, text
from flask_cors import CORS  # type: ignore

from .config import config
from .extensions import db, jwt
from .errors import register_error_handlers
from .models import RevokedToken


def _persist_arduino_reading(app, reading):
    from .models import Farm, SensorReading

    with app.app_context():
        try:
            farm_ids = db.session.query(Farm.id).all()
            db.session.add_all([
                SensorReading(
                    farm_id=farm_id,
                    temperature=reading['temperature'],
                    humidity=reading['humidity'],
                    soil_moisture=reading['soil_moisture'],
                )
                for (farm_id,) in farm_ids
            ])
            db.session.commit()
        except Exception:
            db.session.rollback()
            raise


def create_app(config_name='development'):
    backend_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    static_dir = os.path.join(backend_root, 'static')
    os.makedirs(os.path.join(static_dir, 'crop_images'), exist_ok=True)
    app = Flask(__name__, static_folder=static_dir)

    app.config.from_object(
        config.get(config_name, config['default'])
    )

    db.init_app(app)
    jwt.init_app(app)

    @jwt.token_in_blocklist_loader
    def is_token_revoked(jwt_header, jwt_payload):
        return (
            db.session.query(RevokedToken.id)
            .filter_by(jti=jwt_payload['jti'])
            .scalar()
            is not None
        )

    # Allow the React frontend to communicate with Flask
    frontend_origins = [
        'http://localhost:3000',
        'http://127.0.0.1:3000',
    ]

    CORS(
        app,
        resources={
            r'/api/*': {
                'origins': frontend_origins,
                'methods': [
                    'GET',
                    'POST',
                    'PUT',
                    'PATCH',
                    'DELETE',
                    'OPTIONS'
                ],
                'allow_headers': [
                    'Content-Type',
                    'Authorization'
                ],
            }
        }
    )

    register_error_handlers(app)

    # Blueprints
    from .auth.routes import auth_bp
    from .farms.routes import farms_bp
    from .recommendations.routes import recommendations_bp
    from .weather.routes import weather_bp
    from .ai.routes import ai_bp
    from .sensors.routes import sensors_bp
    from .users.routes import users_bp
    from .dashboard_routes import dashboard_bp
    from .prices.routes import prices_bp
    from .crops.routes import crops_bp
    from .calendar.routes import calendar_bp

    app.register_blueprint(
        auth_bp,
        url_prefix='/api/auth'
    )

    app.register_blueprint(
        users_bp,
        url_prefix='/api/users'
    )

    app.register_blueprint(
        farms_bp,
        url_prefix='/api/farms'
    )

    app.register_blueprint(
        recommendations_bp,
        url_prefix='/api/recommendations'
    )

    app.register_blueprint(
        weather_bp,
        url_prefix='/api/weather'
    )

    app.register_blueprint(
        ai_bp,
        url_prefix='/api/ai'
    )

    app.register_blueprint(
        sensors_bp,
        url_prefix='/api/sensors'
    )

    app.register_blueprint(
        dashboard_bp,
        url_prefix='/api/dashboard'
    )

    app.register_blueprint(
        prices_bp,
        url_prefix='/api/prices'
    )

    app.register_blueprint(
        crops_bp,
        url_prefix='/api/crops'
    )

    app.register_blueprint(
        calendar_bp,
        url_prefix='/api/calendar'
    )

    @app.get('/api/health')
    def health():
        return {
            'status': 'ok',
            'service': 'Agri Mitra',
            'environment': config_name
        }

    # Create existing tables and apply only the project's
    # existing compatibility columns.
    with app.app_context():
        from . import models

        db.create_all()

        user_columns = {
            column['name']
            for column in inspect(db.engine).get_columns('users')
        }

        if 'phone' not in user_columns:
            db.session.execute(
                text(
                    'ALTER TABLE users '
                    'ADD COLUMN phone VARCHAR(20) NULL'
                )
            )

            try:
                db.session.execute(
                    text(
                        'CREATE UNIQUE INDEX idx_users_phone '
                        'ON users (phone)'
                    )
                )
            except Exception:
                db.session.rollback()

            db.session.commit()

        farm_columns = {
            column['name']
            for column in inspect(db.engine).get_columns('farms')
        }

        if 'irrigation_type' not in farm_columns:
            db.session.execute(
                text(
                    'ALTER TABLE farms '
                    'ADD COLUMN irrigation_type VARCHAR(100) NULL'
                )
            )
            db.session.commit()

        cycle_columns = {
            column['name']
            for column in inspect(db.engine).get_columns('crop_cycles')
        }

        if 'crop_id' not in cycle_columns:
            db.session.execute(
                text(
                    'ALTER TABLE crop_cycles '
                    'ADD COLUMN crop_id BIGINT NULL'
                )
            )
            db.session.commit()

        if 'cultivation_method' not in cycle_columns:
            db.session.execute(
                text(
                    'ALTER TABLE crop_cycles '
                    'ADD COLUMN cultivation_method VARCHAR(80) NULL'
                )
            )
            db.session.commit()

        recommendation_columns = {
            column['name']
            for column in inspect(db.engine).get_columns('crop_recommendations')
        }

        if 'user_id' not in recommendation_columns:
            db.session.execute(
                text(
                    'ALTER TABLE crop_recommendations '
                    'ADD COLUMN user_id BIGINT NULL'
                )
            )
            db.session.commit()

        progress_columns = {
            column['name']
            for column in inspect(db.engine).get_columns('field_crop_progress')
        }

        # Crop Monitor observation detail columns. Each addition is guarded so
        # the same column is never added twice on an existing database.
        progress_additions = {
            'plant_condition': 'VARCHAR(80) NULL',
            'symptoms': 'TEXT NULL',
            'soil_notes': 'TEXT NULL',
            'field_notes': 'TEXT NULL',
            'follow_up_date': 'DATE NULL',
            'recorded_at': 'DATETIME NULL',
        }

        for column_name, column_type in progress_additions.items():
            if column_name not in progress_columns:
                db.session.execute(
                    text(
                        f'ALTER TABLE field_crop_progress '
                        f'ADD COLUMN {column_name} {column_type}'
                    )
                )

        if progress_additions and any(
            column_name not in progress_columns
            for column_name in progress_additions
        ):
            db.session.commit()

    auto_start = os.getenv('ARDUINO_AUTO_START', '1').strip().lower() not in {
        '0', 'false', 'no',
    }
    reloader_child = os.environ.get('WERKZEUG_RUN_MAIN', '').lower() == 'true'
    if auto_start and not app.testing and (not app.debug or reloader_child):
        from services.arduino_service import init_arduino

        init_arduino(lambda reading: _persist_arduino_reading(app, reading))

    return app