"""Tests for the Crop Monitor crop-cycle and observation endpoints.

Covers authentication, ownership isolation, validation and persistence for
crop cycles, field observations and crop image uploads.
"""

from __future__ import annotations

import io
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from PIL import Image as PILImage

from app import create_app
from app.extensions import db


def tiny_png_bytes():
    buffer = io.BytesIO()
    image = PILImage.new('RGB', (4, 4), color=(34, 139, 34))
    image.save(buffer, format='PNG')
    return buffer.getvalue()


def tiny_text_bytes():
    return b'not actually an image'


class CropMonitorTests(unittest.TestCase):
    def setUp(self):
        self.app = create_app('testing')
        self.app.config.update({'OPENWEATHER_API_KEY': 'test-key'})
        self.client = self.app.test_client()
        self.upload_dir = tempfile.mkdtemp(prefix='crop_images_test_')
        self.app.static_folder = self.upload_dir

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()

    # ------------------------------------------------------------------
    # helpers
    # ------------------------------------------------------------------
    def auth_headers(self, token):
        return {'Authorization': f'Bearer {token}'}

    def register(self, email='farmer@example.com', phone='9876543210'):
        resp = self.client.post('/api/auth/register', json={
            'full_name': 'Test Farmer',
            'email': email,
            'phone': phone,
            'password': 'secret123',
        })
        self.assertEqual(resp.status_code, 201, resp.get_data(as_text=True))
        return resp.get_json()['token']

    def create_farm(self, headers, farm_name='Test Farm'):
        resp = self.client.post('/api/farms', headers=headers, json={
            'farm_name': farm_name,
            'area_acres': 2.5,
            'state': 'Karnataka',
            'district': 'Chamarajanagar',
            'village': 'Kollegala',
            'latitude': 12.19,
            'longitude': 77.17,
        })
        self.assertEqual(resp.status_code, 201, resp.get_data(as_text=True))
        return resp.get_json()['id']

    def create_cycle(self, headers, farm_id, **overrides):
        payload = {
            'farm_id': farm_id,
            'crop_name': 'Tomato',
            'variety': 'Hybrid 41',
            'planting_date': '2026-09-01',
            'expected_harvest_date': '2026-12-15',
            'status': 'growing',
            'notes': 'First cycle',
        }
        payload.update(overrides)
        resp = self.client.post('/api/crops/cycles', headers=headers, json=payload)
        return resp

    # ------------------------------------------------------------------
    # authentication & empty state
    # ------------------------------------------------------------------
    def test_unauthenticated_crop_requests_rejected(self):
        for method, url in (
            ('GET', '/api/crops/cycles'),
            ('POST', '/api/crops/cycles'),
            ('GET', '/api/crops/cycles/1'),
            ('POST', '/api/crops/cycles/1/observations'),
            ('GET', '/api/crops/cycles/1/images'),
        ):
            resp = self.client.open(url, method=method, json={} if method == 'POST' else None)
            self.assertEqual(resp.status_code, 401, f'{method} {url}')

    def test_list_cycles_is_empty_for_new_farmer(self):
        token = self.register(email='empty@example.com', phone='9876543211')
        headers = self.auth_headers(token)
        farm_id = self.create_farm(headers)

        resp = self.client.get('/api/crops/cycles', headers=headers, query_string={'farm_id': farm_id})
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.get_json(), [])

    # ------------------------------------------------------------------
    # crop-cycle creation and persistence
    # ------------------------------------------------------------------
    def test_create_cycle_persists_after_refresh(self):
        token = self.register(email='persist@example.com', phone='9876543212')
        headers = self.auth_headers(token)
        farm_id = self.create_farm(headers)

        resp = self.create_cycle(headers, farm_id)
        self.assertEqual(resp.status_code, 201, resp.get_data(as_text=True))
        created = resp.get_json()
        self.assertEqual(created['crop_name'], 'Tomato')
        self.assertEqual(created['farm_id'], farm_id)
        self.assertEqual(created['status'], 'growing')
        self.assertIsNotNone(created['id'])

        # A fresh request (simulating a page refresh) still sees the cycle.
        resp = self.client.get('/api/crops/cycles', headers=headers, query_string={'farm_id': farm_id})
        self.assertEqual(resp.status_code, 200)
        cycles = resp.get_json()
        self.assertEqual(len(cycles), 1)
        self.assertEqual(cycles[0]['id'], created['id'])
        self.assertEqual(cycles[0]['crop_name'], 'Tomato')

    def test_create_cycle_requires_farm_and_crop_name(self):
        token = self.register(email='required@example.com', phone='9876543213')
        headers = self.auth_headers(token)

        resp = self.client.post('/api/crops/cycles', headers=headers, json={})
        self.assertEqual(resp.status_code, 404)  # no farm

        farm_id = self.create_farm(headers)
        resp = self.client.post('/api/crops/cycles', headers=headers, json={'farm_id': farm_id})
        self.assertEqual(resp.status_code, 400)
        self.assertIn('crop_name', resp.get_json()['fields'])

    def test_create_cycle_rejects_invalid_dates(self):
        token = self.register(email='dates@example.com', phone='9876543214')
        headers = self.auth_headers(token)
        farm_id = self.create_farm(headers)

        resp = self.create_cycle(headers, farm_id, planting_date='not-a-date')
        self.assertEqual(resp.status_code, 400)
        self.assertIn('planting_date', resp.get_json()['fields'])

        resp = self.create_cycle(
            headers, farm_id,
            planting_date='2026-12-15',
            expected_harvest_date='2026-09-01',
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn('expected_harvest_date', resp.get_json()['fields'])

    def test_create_cycle_rejects_invalid_status(self):
        token = self.register(email='status@example.com', phone='9876543215')
        headers = self.auth_headers(token)
        farm_id = self.create_farm(headers)

        resp = self.create_cycle(headers, farm_id, status='blooming-super-hard')
        self.assertEqual(resp.status_code, 400)
        self.assertIn('status', resp.get_json()['fields'])

    # ------------------------------------------------------------------
    # farm scoping and cross-farmer ownership
    # ------------------------------------------------------------------
    def test_cycles_are_scoped_to_selected_farm(self):
        token = self.register(email='scoped@example.com', phone='9876543216')
        headers = self.auth_headers(token)
        farm_a = self.create_farm(headers, farm_name='Farm A')
        farm_b = self.create_farm(headers, farm_name='Farm B')

        self.create_cycle(headers, farm_a)
        self.create_cycle(headers, farm_b)

        resp = self.client.get('/api/crops/cycles', headers=headers, query_string={'farm_id': farm_a})
        self.assertEqual(len(resp.get_json()), 1)
        self.assertEqual(resp.get_json()[0]['farm_id'], farm_a)

        resp = self.client.get('/api/crops/cycles', headers=headers, query_string={'farm_id': farm_b})
        self.assertEqual(len(resp.get_json()), 1)
        self.assertEqual(resp.get_json()[0]['farm_id'], farm_b)

    def test_farmer_cannot_access_another_farmers_cycle(self):
        owner = self.register(email='owner-crop@example.com', phone='9876543217')
        other = self.register(email='other-crop@example.com', phone='9876543218')
        owner_headers = self.auth_headers(owner)
        other_headers = self.auth_headers(other)

        farm_id = self.create_farm(owner_headers)
        created = self.create_cycle(owner_headers, farm_id).get_json()

        # Listing the owner's farm from the other farmer -> 404.
        resp = self.client.get(
            '/api/crops/cycles',
            headers=other_headers,
            query_string={'farm_id': farm_id},
        )
        self.assertEqual(resp.status_code, 404)

        for method, url in (
            ('GET', f'/api/crops/cycles/{created["id"]}'),
            ('PUT', f'/api/crops/cycles/{created["id"]}'),
            ('DELETE', f'/api/crops/cycles/{created["id"]}'),
            ('PATCH', f'/api/crops/cycles/{created["id"]}/status'),
            ('POST', f'/api/crops/cycles/{created["id"]}/observations'),
            ('GET', f'/api/crops/cycles/{created["id"]}/observations'),
            ('POST', f'/api/crops/cycles/{created["id"]}/images'),
            ('GET', f'/api/crops/cycles/{created["id"]}/images'),
        ):
            resp = self.client.open(
                url,
                method=method,
                headers=other_headers,
                json={} if method in ('POST', 'PUT', 'PATCH') else None,
            )
            self.assertEqual(resp.status_code, 404, f'{method} {url}')

    # ------------------------------------------------------------------
    # update & status changes
    # ------------------------------------------------------------------
    def test_update_cycle_and_status(self):
        token = self.register(email='update-crop@example.com', phone='9876543219')
        headers = self.auth_headers(token)
        farm_id = self.create_farm(headers)
        created = self.create_cycle(headers, farm_id).get_json()

        resp = self.client.put(
            f'/api/crops/cycles/{created["id"]}',
            headers=headers,
            json={'variety': 'Improved Hybrid', 'notes': 'Updated notes'},
        )
        self.assertEqual(resp.status_code, 200, resp.get_data(as_text=True))
        self.assertEqual(resp.get_json()['variety'], 'Improved Hybrid')
        self.assertEqual(resp.get_json()['notes'], 'Updated notes')

        resp = self.client.patch(
            f'/api/crops/cycles/{created["id"]}/status',
            headers=headers,
            json={'status': 'harvested'},
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertEqual(data['status'], 'harvested')
        self.assertIsNotNone(data['actual_harvest_date'])

        resp = self.client.patch(
            f'/api/crops/cycles/{created["id"]}/status',
            headers=headers,
            json={'status': 'not-a-status'},
        )
        self.assertEqual(resp.status_code, 400)

    # ------------------------------------------------------------------
    # observations
    # ------------------------------------------------------------------
    def test_observation_creation_and_retrieval(self):
        token = self.register(email='obs@example.com', phone='9876543221')
        headers = self.auth_headers(token)
        farm_id = self.create_farm(headers)
        cycle = self.create_cycle(headers, farm_id).get_json()

        resp = self.client.post(
            f'/api/crops/cycles/{cycle["id"]}/observations',
            headers=headers,
            json={
                'recorded_on': '2026-10-05',
                'recorded_at': '2026-10-05T09:30:00',
                'growth_stage': 'Flowering',
                'plant_condition': 'Healthy',
                'symptoms': 'Minor leaf spots on lower canopy',
                'soil_notes': 'Moist, well drained',
                'field_notes': 'Irrigated in the morning',
                'follow_up_date': '2026-10-12',
                'health_score': 82,
                'soil_moisture': 55,
                'notes': 'Second field visit',
            },
        )
        self.assertEqual(resp.status_code, 201, resp.get_data(as_text=True))
        observation = resp.get_json()
        self.assertEqual(observation['growth_stage'], 'Flowering')
        self.assertEqual(observation['symptoms'], 'Minor leaf spots on lower canopy')
        self.assertEqual(observation['follow_up_date'], '2026-10-12')
        self.assertEqual(observation['health_score'], 82.0)

        resp = self.client.get(
            f'/api/crops/cycles/{cycle["id"]}/observations',
            headers=headers,
        )
        self.assertEqual(resp.status_code, 200)
        observations = resp.get_json()
        self.assertEqual(len(observations), 1)
        self.assertEqual(observations[0]['id'], observation['id'])

        # Detail payload includes the observation on the timeline.
        resp = self.client.get(f'/api/crops/cycles/{cycle["id"]}', headers=headers)
        self.assertEqual(resp.status_code, 200)
        detail = resp.get_json()
        self.assertEqual(len(detail['observations']), 1)
        self.assertEqual(detail['cycle']['latest_observation']['growth_stage'], 'Flowering')
        self.assertEqual(detail['cycle']['observations_count'], 1)

    def test_observation_validation(self):
        token = self.register(email='obs-validate@example.com', phone='9876543222')
        headers = self.auth_headers(token)
        farm_id = self.create_farm(headers)
        cycle = self.create_cycle(headers, farm_id).get_json()

        # Missing recorded_on.
        resp = self.client.post(
            f'/api/crops/cycles/{cycle["id"]}/observations',
            headers=headers,
            json={'growth_stage': 'Vegetative'},
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn('recorded_on', resp.get_json()['fields'])

        # Invalid date.
        resp = self.client.post(
            f'/api/crops/cycles/{cycle["id"]}/observations',
            headers=headers,
            json={'recorded_on': 'not-a-date'},
        )
        self.assertEqual(resp.status_code, 400)

        # Follow-up before the observation date.
        resp = self.client.post(
            f'/api/crops/cycles/{cycle["id"]}/observations',
            headers=headers,
            json={'recorded_on': '2026-10-05', 'follow_up_date': '2026-09-01'},
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn('follow_up_date', resp.get_json()['fields'])

        # Health score out of range.
        resp = self.client.post(
            f'/api/crops/cycles/{cycle["id"]}/observations',
            headers=headers,
            json={'recorded_on': '2026-10-05', 'health_score': 150},
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn('health_score', resp.get_json()['fields'])

    def test_delete_cycle(self):
        token = self.register(email='delete-crop@example.com', phone='9876543220')
        headers = self.auth_headers(token)
        farm_id = self.create_farm(headers)
        cycle = self.create_cycle(headers, farm_id).get_json()
        resp = self.client.delete(f'/api/crops/cycles/{cycle["id"]}', headers=headers)
        self.assertEqual(resp.status_code, 200)
        resp = self.client.get(f'/api/crops/cycles/{cycle["id"]}', headers=headers)
        self.assertEqual(resp.status_code, 404)

    def test_delete_observation(self):
        token = self.register(email='obs-delete@example.com', phone='9876543223')
        headers = self.auth_headers(token)
        farm_id = self.create_farm(headers)
        cycle = self.create_cycle(headers, farm_id).get_json()

        observation = self.client.post(
            f'/api/crops/cycles/{cycle["id"]}/observations',
            headers=headers,
            json={'recorded_on': '2026-10-05'},
        ).get_json()

        resp = self.client.delete(f'/api/crops/observations/{observation["id"]}', headers=headers)
        self.assertEqual(resp.status_code, 200)

        resp = self.client.get(f'/api/crops/cycles/{cycle["id"]}', headers=headers)
        self.assertEqual(resp.get_json()['observations'], [])

    # ------------------------------------------------------------------
    # crop images
    # ------------------------------------------------------------------
    def test_image_upload_validation_and_gallery(self):
        token = self.register(email='img@example.com', phone='9876543224')
        headers = self.auth_headers(token)
        farm_id = self.create_farm(headers)
        cycle = self.create_cycle(headers, farm_id).get_json()

        # No file -> 400.
        resp = self.client.post(
            f'/api/crops/cycles/{cycle["id"]}/images',
            headers=headers,
            data={'caption': 'No file'},
            content_type='multipart/form-data',
        )
        self.assertEqual(resp.status_code, 400)

        # Wrong content type -> 400.
        resp = self.client.post(
            f'/api/crops/cycles/{cycle["id"]}/images',
            headers=headers,
            data={'image': (io.BytesIO(tiny_text_bytes()), 'notes.txt')},
            content_type='multipart/form-data',
        )
        self.assertEqual(resp.status_code, 400)

        # Valid PNG upload -> 201 and appears in the gallery.
        resp = self.client.post(
            f'/api/crops/cycles/{cycle["id"]}/images',
            headers=headers,
            data={
                'image': (io.BytesIO(tiny_png_bytes()), 'crop.png'),
                'caption': 'Flowering stage',
                'image_date': '2026-10-06',
            },
            content_type='multipart/form-data',
        )
        self.assertEqual(resp.status_code, 201, resp.get_data(as_text=True))
        uploaded = resp.get_json()
        self.assertEqual(uploaded['caption'], 'Flowering stage')
        self.assertEqual(uploaded['image_date'], '2026-10-06')
        self.assertTrue(uploaded['url'].startswith('/static/crop_images/'))

        resp = self.client.get(f'/api/crops/cycles/{cycle["id"]}/images', headers=headers)
        self.assertEqual(resp.status_code, 200)
        images = resp.get_json()
        self.assertEqual(len(images), 1)
        self.assertEqual(images[0]['id'], uploaded['id'])

        # Detail payload reports the image count.
        resp = self.client.get(f'/api/crops/cycles/{cycle["id"]}', headers=headers)
        self.assertEqual(resp.get_json()['cycle']['images_count'], 1)

    def test_detail_attention_never_fabricates_ai(self):
        token = self.register(email='attn@example.com', phone='9876543225')
        headers = self.auth_headers(token)
        farm_id = self.create_farm(headers)
        cycle = self.create_cycle(headers, farm_id).get_json()

        resp = self.client.get(f'/api/crops/cycles/{cycle["id"]}', headers=headers)
        self.assertEqual(resp.status_code, 200)
        attention = resp.get_json()['attention']
        self.assertEqual(attention['ai_suggestions'], [])
        self.assertIsInstance(attention['rule_flags'], list)
        self.assertIsInstance(attention['farmer_observations'], list)

    def test_harvest_and_expense_financials(self):
        token = self.register(email='finance@example.com', phone='9876543226')
        headers = self.auth_headers(token)
        farm_id = self.create_farm(headers)
        cycle = self.create_cycle(headers, farm_id).get_json()

        # 1. Log an expense
        exp_resp = self.client.post(
            f'/api/crops/cycles/{cycle["id"]}/expenses',
            headers=headers,
            json={
                'expense_date': '2026-10-10',
                'category': 'Fertilizers',
                'amount': 2500,
                'description': 'Organic compost and bio-fertilizer',
            },
        )
        self.assertEqual(exp_resp.status_code, 201, exp_resp.get_data(as_text=True))
        expense_data = exp_resp.get_json()
        self.assertEqual(expense_data['amount'], 2500.0)

        # 2. Record a harvest
        harv_resp = self.client.post(
            f'/api/crops/cycles/{cycle["id"]}/harvests',
            headers=headers,
            json={
                'harvest_date': '2026-10-14',
                'quantity_harvested': 500,
                'unit': 'kg',
                'quality_grade': 'A',
                'selling_price': 30,
                'total_revenue': 15000,
                'buyer_or_mandi': 'APMC Mandi Yard 2',
                'losses_quantity': 15,
                'notes': 'First harvest picking',
            },
        )
        self.assertEqual(harv_resp.status_code, 201, harv_resp.get_data(as_text=True))
        harvest_data = harv_resp.get_json()
        self.assertEqual(harvest_data['quantity_harvested'], 500.0)
        self.assertEqual(harvest_data['total_revenue'], 15000.0)

        # 3. Check cycle details reflect updated financial sums
        detail_resp = self.client.get(f'/api/crops/cycles/{cycle["id"]}', headers=headers)
        self.assertEqual(detail_resp.status_code, 200)
        c = detail_resp.get_json()['cycle']
        self.assertEqual(c['total_expenses'], 2500.0)
        self.assertEqual(c['total_revenue'], 15000.0)
        self.assertEqual(c['net_profit'], 12500.0)

        # 4. Delete expense and harvest
        del_exp = self.client.delete(f'/api/crops/cycles/{cycle["id"]}/expenses/{expense_data["id"]}', headers=headers)
        self.assertEqual(del_exp.status_code, 200)
        del_harv = self.client.delete(f'/api/crops/cycles/{cycle["id"]}/harvests/{harvest_data["id"]}', headers=headers)
        self.assertEqual(del_harv.status_code, 200)

    def test_activities_and_plan_generation(self):
        token = self.register(email='activities@example.com', phone='9876543227')
        headers = self.auth_headers(token)
        farm_id = self.create_farm(headers)
        cycle = self.create_cycle(headers, farm_id).get_json()

        # Generate milestones
        gen_resp = self.client.post(
            f'/api/crops/cycles/{cycle["id"]}/generate-activities',
            headers=headers,
            json={'auto_sync_calendar': True},
        )
        self.assertEqual(gen_resp.status_code, 201)
        created_acts = gen_resp.get_json().get('activities', [])
        self.assertGreaterEqual(len(created_acts), 3)

        # Create custom activity
        act_resp = self.client.post(
            f'/api/crops/cycles/{cycle["id"]}/activities',
            headers=headers,
            json={
                'title': 'Test Spraying Schedule',
                'activity_type': 'spraying',
                'scheduled_date': '2026-10-25',
                'priority': 'high',
                'notes': 'Apply neem oil in evening',
            },
        )
        self.assertEqual(act_resp.status_code, 201)
        act_id = act_resp.get_json()['id']

        # Update activity status to completed
        patch_resp = self.client.patch(
            f'/api/crops/cycles/{cycle["id"]}/activities/{act_id}',
            headers=headers,
            json={'status': 'completed'},
        )
        self.assertEqual(patch_resp.status_code, 200)
        self.assertEqual(patch_resp.get_json()['status'], 'completed')

    def test_cycle_alerts_and_agronomist_insights(self):
        token = self.register(email='agronomist@example.com', phone='9876543228')
        headers = self.auth_headers(token)
        farm_id = self.create_farm(headers)
        cycle = self.create_cycle(headers, farm_id).get_json()

        # Test alerts endpoint
        alerts_resp = self.client.get(f'/api/crops/cycles/{cycle["id"]}/alerts', headers=headers)
        self.assertEqual(alerts_resp.status_code, 200)
        self.assertIsInstance(alerts_resp.get_json(), list)

        # Test AI insights endpoint (runs offline fallback or live Gemini)
        ai_resp = self.client.post(f'/api/crops/cycles/{cycle["id"]}/ai-insights', headers=headers)
        self.assertEqual(ai_resp.status_code, 200)
        ai_data = ai_resp.get_json()
        self.assertTrue('insights' in ai_data or 'overall_status' in ai_data)
        insights = ai_data.get('insights') or ai_data
        self.assertTrue('health_summary' in insights or 'overall_status' in insights)

        # Test AI Agronomist chat
        chat_resp = self.client.post(
            f'/api/crops/cycles/{cycle["id"]}/ask-ai',
            headers=headers,
            json={'message': 'What is the best irrigation interval for this stage?'},
        )
        self.assertEqual(chat_resp.status_code, 200)
        self.assertIn('reply', chat_resp.get_json())

    def test_crop_illustrations_library_endpoint(self):
        """Verify GET /api/crops/illustrations returns full catalog of 30 crops."""
        resp = self.client.get('/api/crops/illustrations')
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertIsInstance(data, list)
        self.assertGreaterEqual(len(data), 22)  # All Random Forest crops + staples
        # Check tomato exists
        tomato = next((c for c in data if c['crop_key'] == 'tomato'), None)
        self.assertIsNotNone(tomato)
        self.assertEqual(tomato['crop_name'], 'Tomato')
        self.assertIn('image_url', tomato)
        self.assertIn('stage_key', tomato)

    def test_crop_illustration_single_crop(self):
        """Verify GET /api/crops/illustrations/<crop_key> returns detailed stage art."""
        resp = self.client.get('/api/crops/illustrations/tomato')
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertEqual(data['crop_key'], 'tomato')
        self.assertEqual(data['crop_name'], 'Tomato')
        self.assertIn('main', data)
        self.assertIn('stages', data)
        self.assertIn('germination', data['stages'])
        self.assertIn('flowering', data['stages'])
        self.assertIn('harvest', data['stages'])

    def test_mascot_assets_endpoint(self):
        """Verify GET /api/crops/mascot returns friendly Indian farmer mascot variations."""
        resp = self.client.get('/api/crops/mascot')
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertIn('default', data)
        self.assertIn('empty', data)
        self.assertIn('celebrate', data)

    def test_cycle_serialization_includes_illustration(self):
        """Verify crop cycle payload includes illustration details."""
        token = self.register(email='illustrate@example.com', phone='9876543299')
        headers = self.auth_headers(token)
        farm_id = self.create_farm(headers)
        cycle_resp = self.create_cycle(headers, farm_id, crop_name='Wheat')
        self.assertEqual(cycle_resp.status_code, 201)
        cycle_data = cycle_resp.get_json()
        self.assertIn('illustration', cycle_data)
        self.assertIn('illustration_url', cycle_data)
        self.assertIn('has_farmer_photo', cycle_data)
        self.assertFalse(cycle_data['has_farmer_photo'])
        self.assertIn('wheat', cycle_data['illustration_url'].lower())



if __name__ == '__main__':
    unittest.main()

