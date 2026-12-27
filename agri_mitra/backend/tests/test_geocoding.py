"""Task 5 — Dynamic farm location & geocoding tests.

The real Nominatim (OpenStreetMap) provider is mocked here — no network calls,
no production data touched (isolated in-memory database.

Covers:
  1. unauthenticated geocode rejected
  2. empty / very short query rejected
  3. authenticated search returns normalized candidates
  4. Indian administrative fields normalized (village/taluk/district/state)
  5. missing administrative fields stay empty — never fabricated
  6. no-results -> clean 404
  7. invalid provider response -> clean 502 (no traceback)
  8. provider timeout / failure -> clean 502
  9. malformed provider entries skipped gracefully
 10. reverse-geocode fills location_text + admin fields from the provider
 11. farm saves the selected real coordinates + location_text via POST
 12. farm update can change the location via PUT
  ̂13. another farmer cannot modify the farm (ownership intact)

Run: python tests/test_geocoding.py
"""

from __future__ import annotations

import os
import sys
import unittest
from unittest.mock import patch

# Ensure backend/ is on the path (script lives in backend/tests/).
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app
from app.extensions import db

import requests


def auth(token):
    return {'Authorization': f'Bearer {token}'}


SAMPLE_PLACE = {
    'place_id': 1001,
    'display_name': 'Testvillage, Testtaluk, Testdistrict, Teststate, India',
    'lat': '12.3456',
    'lon': '77.6543',
    'name': 'Testvillage',
    'address': {
        'village': 'Testvillage',
        'county': 'Testdistrict',
        'state': 'Teststate',
        'country': 'India',
    },
}


class GeocodingTest(unittest.TestCase):

    def setUp(self):
        self.app = create_app('testing')
        self.client = self.app.test_client()
        with self.app.app_context():
            db.create_all()
            payload = {
                'full_name': 'Geo Farmer', 'email': 'geo@example.test',
                'phone': '+919876543210', 'password': 'secret123',
                'confirm_password': 'secret123'}
            response = self.client.post('/api/auth/register', json=payload)
            self.assertEqual(response.status_code, 201)
            self.token = response.get_json()['token']

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()

    def _mock_provider(self, payload, bad_json=False, exc=None):
        from app.farms import routes as farm_routes

        def fake_get(url, params=None, headers=None, timeout=None):
            if exc is not None:
                raise exc
            class FakeResponse:
                def raise_for_status(self):
                    return None
                def json(self):
                    if bad_json:
                        raise ValueError('not json')
                    return payload
            return FakeResponse()
        return patch.object(farm_routes.requests, 'get', side_effect=fake_get)

    # --- Endpoint guards ---------------------------------------------------

    def test_geocode_requires_auth(self):
        response = self.client.get('/api/farms/geocode?q=testvillage')
        self.assertEqual(response.status_code, 401)
        self.assertFalse(response.get_json()['authenticated'])

    def test_geocode_rejects_empty_and_short_query(self):
        headers = auth(self.token)

        for q in ('', 'ab'):
            response = self.client.get(f'/api/farms/geocode?q={q}', headers=headers)
            self.assertEqual(response.status_code, 400, q)

    def test_geocode_normalizes_common_place_spelling_variants(self):
        from app.farms import routes as farm_routes
        normalized = farm_routes.normalize_location_query(
            'sarguru,kollegala,chamarajnagara,karnataka'
        )
        self.assertIn('kollegala', normalized)
        self.assertIn('chamarajanagar', normalized)
        self.assertIn('karnataka', normalized)
        self.assertNotIn('districttrict', normalized)

    # --- Normalization -------------------------------------------------------

    def test_geocode_returns_normalized_results(self):
        headers = auth(self.token)
        with self._mock_provider([SAMPLE_PLACE]):
            response = self.client.get('/api/farms/geocode?q=Testvillage', headers=headers)
        self.assertEqual(response.status_code, 200, response.get_data(as_text=True))
        results = response.get_json()['results']
        self.assertEqual(len(results), 1)
        row = results[0]
        self.assertEqual(row['display_name'], SAMPLE_PLACE['display_name'])
        self.assertEqual(row['latitude'], 12.3456)
        self.assertEqual(row['longitude'], 77.6543)
        self.assertEqual(row['village'], 'Testvillage')
        self.assertEqual(row['district'], 'Testdistrict')
        self.assertEqual(row['state'], 'Teststate')
        self.assertEqual(row['country'], 'India')
        # county doubling for taluk when identical -> deduped to empty (no fabrication).

        self.assertEqual(row['taluk'], '')

    def test_geocode_missing_admin_fields_stay_empty(self):
        headers = auth(self.token)
        sparse = dict(SAMPLE_PLACE, address={'state': 'Karnataka'})
        with self._mock_provider([sparse]):
            response = self.client.get('/api/farms/geocode?q=somewhere', headers=headers)
        self.assertEqual(response.status_code, 200)
        row = response.get_json()['results'][0]
        # Missing levels remain empty — not invented..

        self.assertEqual(row['village'], '')
        self.assertEqual(row['taluk'], '')
        self.assertEqual(row['district'], '')
        self.assertEqual(row['country'], '')

# --- Provider failures & reverse geocoding ----------------------------------

    def test_geocode_no_results_returns_404(self):
        headers = auth(self.token)
        with self._mock_provider([]):
            response = self.client.get('/api/farms/geocode?q=nowhereland', headers=headers)
        self.assertEqual(response.status_code, 404)
        self.assertIn('Location not found', response.get_json()['error'])

    def test_geocode_invalid_provider_response_is_clean(self):
        headers = auth(self.token)
        with self._mock_provider(None, bad_json=True):
            response = self.client.get('/api/farms/geocode?q=testvillage', headers=headers)
        self.assertEqual(response.status_code, 502)
        self.assertNotIn('Traceback', response.get_data(as_text=True))

    def test_geocode_provider_timeout_is_clean(self):
        headers = auth(self.token)
        with self._mock_provider(None, exc=requests.Timeout('slow')):
            response = self.client.get('/api/farms/geocode?q=testvillage', headers=headers)
        self.assertEqual(response.status_code, 502)
        self.assertNotIn('Traceback', response.get_data(as_text=True))

    def test_geocode_skips_malformed_entries(self):
        headers = auth(self.token)
        malformed = [{'display_name': 'no coordinates'}, SAMPLE_PLACE]
        with self._mock_provider(malformed):
            response = self.client.get('/api/farms/geocode?q=testvillage', headers=headers)
        self.assertEqual(response.status_code, 200)
        results = response.get_json()['results']
        # Only the well-formed entry survived;; the malformed one was skipped.

        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]['display_name'], SAMPLE_PLACE['display_name'])

    def test_reverse_geocode_fills_location_from_provider(self):
        headers = auth(self.token)
        reverse_place = {
            'display_name': 'Testvillage, Testtaluk, Testdistrict, Teststate, India',
            'lat': '12.3456', 'lon': '77.6543', 'name': 'Testvillage',
            'address': {'village': 'Testvillage', 'county': 'Testdistrict',
                        'state': 'Teststate', 'country': 'India'},
        }
        with self._mock_provider(reverse_place):
            response = self.client.get('/api/farms/reverse-geocode?lat=12.3456&lon=77.6543',
                                      headers=headers)
        self.assertEqual(response.status_code, 200, response.get_data(as_text=True))
        data = response.get_json()
        self.assertEqual(data['matched'], True)
        self.assertEqual(data['display_name'], reverse_place['display_name'])
        self.assertEqual(data['location_text'], reverse_place['display_name'])
        self.assertEqual(data['village'], 'Testvillage')
        self.assertEqual(data['state'], 'Teststate')

    def test_farm_saves_selected_coordinates_and_location_text(self):
        response = self.client.post('/api/farms', headers=auth(self.token), json={
            'farm_name': 'Geo Test Farm',
            'location_text': 'Testvillage, Testtaluk, Testdistrict, Teststate, India',
            'village': 'Testvillage', 'taluk': 'Testtaluk', 'district': 'Testdistrict',
            'state': 'Teststate', 'latitude': 12.3456, 'longitude': 77.6543})
        self.assertEqual(response.status_code, 201, response.get_data(as_text=True))
        farm = response.get_json()
        self.assertEqual(farm['latitude'], 12.3456)
        self.assertEqual(farm['longitude'], 77.6543)
        self.assertEqual(farm['village'], 'Testvillage')
        self.assertEqual(farm['location_text'], 'Testvillage, Testtaluk, Testdistrict, Teststate, India')

    def test_farm_update_can_change_location(self):
        created = self.client.post('/api/farms', headers=auth(self.token), json={
            'farm_name': 'Old Location Farm', 'latitude': 10.0, 'longitude': 20.0}).get_json()
        response = self.client.put(f"/api/farms/{created['id']}", headers=auth(self.token), json={
            'farm_name': 'Old Location Farm',
            'location_text': 'Newplace, Newdistrict, Newstate',
            'village': 'Newplace', 'district': 'Newdistrict', 'state': 'Newstate',
            'latitude': 15.5, 'longitude': 25.5})
        self.assertEqual(response.status_code, 200, response.get_data(as_text=True))
        updated = response.get_json()
        self.assertEqual(updated['latitude'], 15.5)
        self.assertEqual(updated['longitude'], 25.5)
        self.assertEqual(updated['village'], 'Newplace')
        self.assertEqual(updated['location_text'], 'Newplace, Newdistrict, Newstate')
        saved = self.client.get(f"/api/farms/{created['id']}", headers=auth(self.token)).get_json()
        self.assertEqual(saved['village'], 'Newplace')  # persists from the DB

    def test_other_user_cannot_modify_farm(self):
        created = self.client.post('/api/farms', headers=auth(self.token), json={
            'farm_name': 'Mine', 'latitude': 12.0, 'longitude': 77.0}).get_json()
        other = self.client.post('/api/auth/register', json={
            'full_name': 'Other Farmer', 'email': 'other@example.test',
            'phone': '+919999888777', 'password': 'secret123',
            'confirm_password': 'secret123'}).get_json()['token']
        response = self.client.put(f"/api/farms/{created['id']}", headers=auth(other),
                                    json={'farm_name': 'Stolen'})
        self.assertEqual(response.status_code, 404)  # existence not leaked..
        still_mine = self.client.get(f"/api/farms/{created['id']}", headers=auth(self.token)).get_json()
        self.assertEqual(still_mine['farm_name'], 'Mine')


if __name__ == '__main__':
    unittest.main(verbosity=2)