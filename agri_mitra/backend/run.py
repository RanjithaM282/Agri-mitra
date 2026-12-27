import os
from app import _persist_arduino_reading, create_app

if __name__ == '__main__':
    app = create_app(os.getenv('FLASK_ENV', 'development'))
    auto_start = os.getenv('ARDUINO_AUTO_START', '1').strip().lower() not in {
        '0', 'false', 'no',
    }
    if auto_start and not app.testing and os.environ.get('WERKZEUG_RUN_MAIN', '').lower() != 'true':
        from services.arduino_service import init_arduino

        init_arduino(lambda reading: _persist_arduino_reading(app, reading))
    app.run(debug=True, use_reloader=False, host='0.0.0.0', port=5000)
