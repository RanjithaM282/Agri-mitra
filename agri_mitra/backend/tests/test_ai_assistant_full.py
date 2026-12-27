from __future__ import annotations

import io
import json
import os
import sys
import unittest
from datetime import datetime, timedelta

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from PIL import Image as PILImage
from app import create_app
from app.extensions import db
from app.models import (
    User, Farm, CropCycle, SensorReading, CropRecommendation, CalendarActivity,
    AIConversationThread, AIMessage, AISavedAdvice
)
from services.farm_assistant_service import (
    get_farm_context_bundle,
    check_for_crop_recommendation_query,
    analyze_full_farm,
    handle_generate_illustration
)


def tiny_png_bytes():
    buffer = io.BytesIO()
    image = PILImage.new('RGB', (16, 16), color=(34, 139, 34))
    image.save(buffer, format='PNG')
    buffer.seek(0)
    return buffer


class TestAIAssistantFull(unittest.TestCase):
    def setUp(self):
        self.app = create_app('testing')
        self.app.config.update({
            'TESTING': True,
            'SQLALCHEMY_DATABASE_URI': 'sqlite:///:memory:',
            'JWT_SECRET_KEY': 'test-secret-key-ai',
            'SECRET_KEY': 'test-secret-key-ai'
        })
        self.client = self.app.test_client()
        self.app_context = self.app.app_context()
        self.app_context.push()

        db.create_all()

        # Create User 1
        self.user1 = User(id=1, email='farmer1@agrimitra.com', full_name='Farmer One')
        self.user1.set_password('Password123!')
        db.session.add(self.user1)

        # Create User 2
        self.user2 = User(id=2, email='farmer2@agrimitra.com', full_name='Farmer Two')
        self.user2.set_password('Password123!')
        db.session.add(self.user2)

        # Create Farm for User 1
        self.farm = Farm(
            id=10,
            user_id=1,
            farm_name='Green Acres',
            area_acres=3.5,
            district='Mandya',
            state='Karnataka',
            soil_type='red',
            latitude=12.52,
            longitude=76.89,
            is_active=True
        )
        db.session.add(self.farm)

        # Create CropCycle
        self.cycle = CropCycle(
            id=101,
            farm_id=10,
            crop_name='Tomato',
            variety='Arka Rakshak',
            planting_date=datetime.utcnow().date() - timedelta(days=40),
            status='active'
        )
        db.session.add(self.cycle)

        # Create Soil baseline in CropRecommendation
        self.soil_rec = CropRecommendation(
            id=201,
            user_id=1,
            farm_id=10,
            nitrogen=140.0,
            phosphorus=42.0,
            potassium=180.0,
            soil_ph=6.8,
            temperature=27.0,
            humidity=65.0,
            rainfall=150.0,
            soil_moisture=25.0,
            recommended_crop='Tomato'
        )
        db.session.add(self.soil_rec)

        # Create offline SensorReading (recorded 4 hours ago)
        self.sensor = SensorReading(
            id=301,
            farm_id=10,
            temperature=28.5,
            humidity=60.0,
            soil_moisture=22.5,
            recorded_at=datetime.utcnow() - timedelta(hours=4)
        )
        db.session.add(self.sensor)

        # Create Calendar task
        self.task = CalendarActivity(
            id=401,
            farm_id=10,
            activity_type='Fertilization',
            title='Apply 10:26:26 NPK',
            activity_date=datetime.utcnow().date(),
            status='pending'
        )
        db.session.add(self.task)

        db.session.commit()

        # Login tokens
        res1 = self.client.post('/api/auth/login', json={'email': 'farmer1@agrimitra.com', 'password': 'Password123!'})
        self.token1 = res1.json['token']
        self.headers1 = {'Authorization': f'Bearer {self.token1}'}

        res2 = self.client.post('/api/auth/login', json={'email': 'farmer2@agrimitra.com', 'password': 'Password123!'})
        self.token2 = res2.json['token']
        self.headers2 = {'Authorization': f'Bearer {self.token2}'}

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.app_context.pop()

    # 1. Thread CRUD & Ownership Protection
    def test_thread_crud_and_ownership(self):
        # User 1 creates thread
        create_res = self.client.post('/api/ai/threads', json={'title': 'Tomato Care Guide', 'farm_id': 10}, headers=self.headers1)
        self.assertEqual(create_res.status_code, 201)
        thread_id = create_res.json['id']
        self.assertEqual(create_res.json['title'], 'Tomato Care Guide')

        # User 1 lists threads
        list_res = self.client.get('/api/ai/threads', headers=self.headers1)
        self.assertEqual(list_res.status_code, 200)
        self.assertEqual(len(list_res.json), 1)
        self.assertEqual(list_res.json[0]['id'], thread_id)

        # User 2 cannot list User 1's threads
        list_res2 = self.client.get('/api/ai/threads', headers=self.headers2)
        self.assertEqual(list_res2.status_code, 200)
        self.assertEqual(len(list_res2.json), 0)

        # User 2 cannot access User 1's thread details
        forbidden_res = self.client.get(f'/api/ai/threads/{thread_id}', headers=self.headers2)
        self.assertIn(forbidden_res.status_code, [403, 404])

        # User 1 renames thread
        patch_res = self.client.patch(f'/api/ai/threads/{thread_id}', json={'title': 'Updated Tomato Guide'}, headers=self.headers1)
        self.assertEqual(patch_res.status_code, 200)
        self.assertEqual(patch_res.json['title'], 'Updated Tomato Guide')

        # User 1 deletes thread
        del_res = self.client.delete(f'/api/ai/threads/{thread_id}', headers=self.headers1)
        self.assertEqual(del_res.status_code, 200)

        # Confirm deletion
        get_del = self.client.get(f'/api/ai/threads/{thread_id}', headers=self.headers1)
        self.assertEqual(get_del.status_code, 404)

    # 2. Context Bundle Generation & Sensor Offline Flag
    def test_farm_context_bundle_telemetry(self):
        bundle = get_farm_context_bundle(user_id=1, farm_id=10)
        self.assertEqual(bundle['farm']['name'], 'Green Acres')
        self.assertEqual(bundle['farm']['district'], 'Mandya')
        self.assertEqual(len(bundle['crop_cycles']), 1)
        self.assertEqual(bundle['crop_cycles'][0]['crop_name'], 'Tomato')
        # Sensor recorded 4 hours ago -> is_live must be False!
        self.assertFalse(bundle['sensor']['is_live'])
        self.assertEqual(bundle['sensor']['soil_moisture'], 22.5)
        self.assertEqual(len(bundle['tasks']), 1)

    # 3. Crop Recommendation Query Detection (Random Forest Grounding)
    def test_crop_recommendation_detection(self):
        bundle = get_farm_context_bundle(user_id=1, farm_id=10)
        rec = check_for_crop_recommendation_query('Which crop should I grow on my land?', bundle)
        self.assertIsNotNone(rec)
        self.assertIn('predicted_crop', rec)
        self.assertIn('crop_label', rec)
        self.assertTrue(len(rec['predicted_crop']) > 0)

    def test_non_crop_query_does_not_trigger_recommender(self):
        bundle = get_farm_context_bundle(user_id=1, farm_id=10)
        rec = check_for_crop_recommendation_query('How do I control whiteflies in tomato?', bundle)
        self.assertIsNone(rec)

    # 4. Action Execution (Calendar Task, Crop Observation, Bookmark)
    def test_action_execution(self):
        # Add task action
        res_task = self.client.post('/api/ai/execute-action', json={
            'action_type': 'add_task',
            'farm_id': 10,
            'title': 'Spray neem oil at 5ml/liter',
            'activity_type': 'Pest Management',
            'due_date': '2026-10-18'
        }, headers=self.headers1)
        self.assertEqual(res_task.status_code, 200)
        self.assertTrue(res_task.json['success'])
        self.assertIn('task_id', res_task.json)

        # Verify task persisted in CalendarActivity
        created_task = CalendarActivity.query.filter_by(title='Spray neem oil at 5ml/liter').first()
        self.assertIsNotNone(created_task)
        self.assertEqual(created_task.farm_id, 10)
        self.assertEqual(created_task.status, 'pending')

        # Save observation to crop cycle
        res_obs = self.client.post('/api/ai/execute-action', json={
            'action_type': 'save_observation',
            'farm_id': 10,
            'cycle_id': 101,
            'observation': 'Early signs of leaf miner on lower foliage'
        }, headers=self.headers1)
        self.assertEqual(res_obs.status_code, 200)
        self.assertTrue(res_obs.json['success'])

        # Bookmark advice
        res_bm = self.client.post('/api/ai/execute-action', json={
            'action_type': 'bookmark_advice',
            'farm_id': 10,
            'title': 'Drip irrigation scheduling for Tomato',
            'content': 'Run drip for 45 minutes every alternate day during flowering stage.'
        }, headers=self.headers1)
        self.assertEqual(res_bm.status_code, 200)
        self.assertTrue(res_bm.json['success'])

        # Retrieve saved advice list
        saved_res = self.client.get('/api/ai/saved-advice', headers=self.headers1)
        self.assertEqual(saved_res.status_code, 200)
        self.assertEqual(len(saved_res.json), 1)
        self.assertEqual(saved_res.json[0]['title'], 'Drip irrigation scheduling for Tomato')

    # 5. Farm Telemetry API Endpoint
    def test_farm_telemetry_endpoint(self):
        res = self.client.get('/api/ai/farm-context/10', headers=self.headers1)
        self.assertEqual(res.status_code, 200)
        data = res.json
        self.assertEqual(data['farm']['id'], 10)
        self.assertFalse(data['sensor']['is_live'])
        self.assertEqual(len(data['crop_cycles']), 1)

    # 6. Holistic "Analyze My Farm" Audit
    def test_analyze_full_farm(self):
        res = self.client.post('/api/ai/analyze-farm', json={'farm_id': 10}, headers=self.headers1)
        self.assertEqual(res.status_code, 200)
        data = res.json
        self.assertIn('farm_health_score', data)
        self.assertTrue(0 <= data['farm_health_score'] <= 100)
        self.assertIn('summary', data)
        self.assertIn('recommendations', data)
        self.assertIn('sensor_audit', data)
        self.assertFalse(data['sensor_audit']['is_live'])

    # 7. Image Upload & Validation
    def test_image_upload_invalid_mime(self):
        data = {
            'message': 'Inspect this photo',
            'image': (io.BytesIO(b'not an image content'), 'malicious.exe')
        }
        res = self.client.post('/api/ai/chat', data=data, content_type='multipart/form-data', headers=self.headers1)
        self.assertEqual(res.status_code, 400)
        self.assertIn('Unsupported or corrupt image', res.json['error'])

    def test_image_upload_valid_png(self):
        img_buffer = tiny_png_bytes()
        data = {
            'message': 'Analyze this crop leaf for disease',
            'farm_id': '10',
            'image': (img_buffer, 'leaf.png')
        }
        res = self.client.post('/api/ai/chat', data=data, content_type='multipart/form-data', headers=self.headers1)
        self.assertIn(res.status_code, [200, 201])
        self.assertIn('response', res.json)
        self.assertIsNotNone(res.json['image_url'])


if __name__ == '__main__':
    unittest.main()
