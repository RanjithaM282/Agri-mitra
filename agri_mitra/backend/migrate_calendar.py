import os
import sys
from app import create_app, db
from sqlalchemy import text, inspect

def migrate():
    app = create_app()
    with app.app_context():
        inspector = inspect(db.engine)
        existing = [c['name'] for c in inspector.get_columns('calendar_activities')]
        print("Existing columns:", existing)

        cols = [
            ('activity_type', 'VARCHAR(50) DEFAULT "general"'),
            ('due_time', 'VARCHAR(20) DEFAULT "09:00 AM"'),
            ('plot_field', 'VARCHAR(100) DEFAULT "Main Field"'),
            ('assignee_name', 'VARCHAR(100) DEFAULT "Farmer"'),
            ('assignee_initials', 'VARCHAR(10) DEFAULT "AG"'),
            ('reminder_at', 'DATETIME NULL'),
            ('snooze_until', 'DATETIME NULL'),
            ('is_snoozed', 'TINYINT(1) DEFAULT 0'),
            ('notification_sent', 'TINYINT(1) DEFAULT 0'),
            ('recurrence', 'VARCHAR(30) DEFAULT "none"'),
            ('estimated_cost', 'DECIMAL(12, 2) DEFAULT 0.00'),
            ('actual_cost', 'DECIMAL(12, 2) DEFAULT 0.00'),
            ('notes', 'TEXT NULL'),
            ('checklist', 'TEXT NULL'),
            ('weather_advisory', 'VARCHAR(255) NULL')
        ]

        for col, col_type in cols:
            if col not in existing:
                try:
                    db.session.execute(text(f"ALTER TABLE calendar_activities ADD COLUMN {col} {col_type};"))
                    db.session.commit()
                    print(f"Added column: {col}")
                except Exception as e:
                    db.session.rollback()
                    print(f"Error adding {col}: {e}")
            else:
                print(f"Column {col} already present.")

        print("Migration complete!")

if __name__ == '__main__':
    migrate()
