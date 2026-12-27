import os
from datetime import timedelta
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

import certifi
from dotenv import load_dotenv


BASE_DIR = Path(__file__).resolve().parents[1]

load_dotenv(BASE_DIR / '.env', override=True)


def database_url():
    value = os.environ.get(
        'DATABASE_URL',
        f"sqlite:///{BASE_DIR / 'agrimitra.db'}"
    )

    if value.startswith('mysql://'):
        return value.replace('mysql://', 'mysql+pymysql://', 1)

    return value


def database_engine_options():
    value = database_url()

    if not value.startswith('mysql'):
        return {}

    parsed = urlsplit(value)

    query = [
        (key, item)
        for key, item in parse_qsl(parsed.query)
        if key not in {
            'ssl_verify_cert',
            'ssl_verify_identity'
        }
    ]

    clean_url = urlunsplit(
        (
            parsed.scheme,
            parsed.netloc,
            parsed.path,
            urlencode(query),
            parsed.fragment
        )
    )

    os.environ['DATABASE_URL'] = clean_url

    return {
        'pool_pre_ping': True,
        'pool_recycle': 280,
        'connect_args': {
            'ssl': {
                'ca': certifi.where()
            }
        }
    }


class Config:
    SECRET_KEY = os.environ.get(
        'SECRET_KEY',
        'dev-secret-key'
    )

    SQLALCHEMY_TRACK_MODIFICATIONS = False

    JWT_SECRET_KEY = os.environ.get(
        'JWT_SECRET_KEY',
        'jwt-secret-key'
    )

    JWT_ACCESS_TOKEN_EXPIRES = timedelta(days=30)

    FRONTEND_URL = os.environ.get(
        'FRONTEND_URL',
        'http://localhost:3000'
    )

    OPENWEATHER_API_KEY = (
        os.environ.get('OPENWEATHER_API_KEY')
        or os.environ.get('WEATHER_API_KEY')
    )

    GEMINI_API_KEY = os.environ.get('GEMINI_API_KEY')

    GEMINI_MODEL = os.environ.get(
        'GEMINI_MODEL',
        'gemini-2.0-flash'
    )

    GEMINI_IMAGE_MODEL = os.environ.get(
        'GEMINI_IMAGE_MODEL',
        'gemini-2.5-flash-image'
    )

    MODEL_PATH = os.environ.get(
        'MODEL_PATH',
        str(BASE_DIR / 'ml' / 'saved_models' / 'model.pkl')
    )

    LABEL_ENCODER_PATH = os.environ.get(
        'LABEL_ENCODER_PATH',
        str(BASE_DIR / 'ml' / 'saved_models' / 'label_encoder.pkl')
    )

    FEATURES_PATH = os.environ.get(
        'FEATURES_PATH',
        str(BASE_DIR / 'ml' / 'saved_models' / 'features.pkl')
    )


class DevelopmentConfig(Config):
    DEBUG = True

    SQLALCHEMY_DATABASE_URI = database_url()

    SQLALCHEMY_ENGINE_OPTIONS = {
        **database_engine_options(),
        'pool_pre_ping': True,
        'pool_recycle': 1800,
    }


class ProductionConfig(Config):
    DEBUG = False

    SQLALCHEMY_DATABASE_URI = database_url()

    SQLALCHEMY_ENGINE_OPTIONS = {
        **database_engine_options(),
        'pool_pre_ping': True,
        'pool_recycle': 1800,
    }


class TestingConfig(Config):
    TESTING = True

    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'


config = {
    'development': DevelopmentConfig,
    'production': ProductionConfig,
    'testing': TestingConfig,
    'default': DevelopmentConfig
}