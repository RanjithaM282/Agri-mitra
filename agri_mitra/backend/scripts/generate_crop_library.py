#!/usr/bin/env python3
"""Administrative script to generate and seed the complete crop illustration library.

Generates:
1. All 22 Random Forest model crops + 8 regional staples.
2. Growth-stage botanical illustrations for every crop.
3. Mascot states for dashboard onboarding, empty states, and celebrations.
4. Persistent database records in `crop_illustrations`.
"""

import os
import sys

# Ensure backend root is in sys.path
backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, backend_dir)

from app import create_app
from app.extensions import db
from services.crop_art_service import seed_crop_illustrations_library, CROP_LIBRARY_CATALOG


def main():
    print("=" * 65)
    print("Agri Mitra Crop Art & AI Illustration Library Generator")
    print("=" * 65)

    app = create_app('development')
    with app.app_context():
        # Ensure database tables exist
        db.create_all()

        print(f"Generating botanical illustrations for {len(CROP_LIBRARY_CATALOG)} crops...")
        registered = seed_crop_illustrations_library()
        print(f"[SUCCESS] Successfully seeded and validated {registered} illustration records.")
        print(f"[STATIC ASSETS] Saved to: {os.path.join(app.static_folder or 'static', 'crop_art')}")

        # Also mirror to frontend/public/assets/crops so frontend has local access
        frontend_crop_dir = os.path.join(
            os.path.dirname(backend_dir),
            'frontend', 'public', 'assets', 'crops'
        )
        os.makedirs(frontend_crop_dir, exist_ok=True)

        static_crop_dir = os.path.join(app.static_folder or 'static', 'crop_art')
        copied = 0
        import shutil
        for fname in os.listdir(static_crop_dir):
            if fname.endswith('.svg') or fname.endswith('.png') or fname.endswith('.jpg'):
                shutil.copy2(os.path.join(static_crop_dir, fname), os.path.join(frontend_crop_dir, fname))
                copied += 1
        print(f"[FRONTEND SYNC] Mirrored {copied} assets to {frontend_crop_dir}")
        print("=" * 65)


if __name__ == '__main__':
    main()
