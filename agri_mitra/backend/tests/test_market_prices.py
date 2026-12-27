import os
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app
from services import market_intel_service


class MarketPriceTests(unittest.TestCase):
    def setUp(self):
        self.app = create_app('testing')
        self.client = self.app.test_client()
        response = self.client.post('/api/auth/register', json={
            'full_name': 'Market Farmer',
            'email': 'market-farmer@example.com',
            'phone': '9876543299',
            'password': 'secret123',
        })
        self.assertEqual(response.status_code, 201, response.get_data(as_text=True))
        self.headers = {'Authorization': f"Bearer {response.get_json()['token']}"}

    def test_gemini_search_prices_require_verified_government_citation(self):
        grounded = {
            'prices': [{
                'commodity': 'Tomato',
                'state': 'Karnataka',
                'district': 'Mysuru',
                'market': 'Mysuru APMC',
                'date': '2026-10-09',
                'min_price': 1200,
                'max_price': 1800,
                'modal_price': 1500,
                'source_url': 'https://agmarknet.gov.in/market-prices',
            }],
            '_grounding_sources': ['https://agmarknet.gov.in/market-prices'],
        }
        with self.app.app_context():
            with patch.object(market_intel_service, '_ask_gemini', return_value=grounded) as ask:
                rows, as_of = market_intel_service.fetch_real_prices(
                    'Tomato',
                    state='Karnataka',
                    district='Mysuru',
                )

        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]['modal_price'], 1500)
        self.assertEqual(rows[0]['min_price'], 1200)
        self.assertEqual(rows[0]['max_price'], 1800)
        self.assertEqual(rows[0]['market'], 'Mysuru APMC')
        self.assertEqual(rows[0]['source_url'], 'https://agmarknet.gov.in/market-prices')
        self.assertEqual(as_of, '2026-10-09')
        self.assertIn('Mysuru, Karnataka', ask.call_args.args[0])

    def test_price_without_grounding_source_is_discarded(self):
        ungrounded = {
            'prices': [{
                'commodity': 'Tomato',
                'market': 'Mysuru APMC',
                'date': '2026-10-09',
                'modal_price': 1500,
                'source_url': 'https://example.com/market-prices',
            }],
            '_grounding_sources': ['https://example.com/market-prices'],
        }
        with self.app.app_context():
            with patch.object(market_intel_service, '_ask_gemini', return_value=ungrounded):
                rows, as_of = market_intel_service.fetch_real_prices('Tomato')

        self.assertEqual(rows, [])
        self.assertIsNone(as_of)

    def test_trending_uses_grounded_gemini_market_price(self):
        gemini_reply = {
            'summary': 'Tomato demand is steady in the region.',
            'crops': [{
                'name': 'Tomato',
                'profit_score': 73,
                'outlook': 'Good',
                'season': 'Rabi',
                'demand': 'Steady',
                'best_mandi': 'Mysuru APMC',
                'why': 'Local demand and daily wholesale arrivals.',
            }],
            'prices': [{
                'commodity': 'Tomato',
                'state': 'Karnataka',
                'district': 'Mysuru',
                'market': 'Mysuru APMC',
                'date': '2026-10-09',
                'min_price': 1200,
                'max_price': 1800,
                'modal_price': 1500,
                'source_url': 'https://agmarknet.gov.in/market-prices',
            }],
            '_grounding_sources': ['https://agmarknet.gov.in/market-prices'],
        }
        with self.app.app_context():
            with patch.object(market_intel_service, '_ask_gemini', return_value=gemini_reply):
                result = market_intel_service.build_trending_crops_guide(1, {}, [])

        tomato = next(crop for crop in result['trending'] if crop['name'] == 'Tomato')
        self.assertEqual(tomato['price']['modal'], 1500)
        self.assertEqual(tomato['price']['source_url'], 'https://agmarknet.gov.in/market-prices')
        self.assertTrue(result['prices']['available'])
        self.assertEqual(result['gemini']['status'], 'live')

    def test_trending_reports_gemini_quota_exhaustion_without_fake_prices(self):
        with self.app.app_context():
            with patch.object(
                market_intel_service,
                '_ask_gemini',
                side_effect=RuntimeError('429 RESOURCE_EXHAUSTED: quota exceeded'),
            ):
                result = market_intel_service.build_trending_crops_guide(1, {}, [])

        self.assertEqual(result['gemini']['status'], 'quota')
        self.assertFalse(result['prices']['available'])
        self.assertEqual(result['prices']['error_kind'], 'quota')
        self.assertTrue(all(crop['price'] is None for crop in result['trending']))

    def test_trending_reports_gemini_503_as_temporary_service_unavailability(self):
        with self.app.app_context():
            with patch.object(
                market_intel_service,
                '_ask_gemini',
                side_effect=RuntimeError('503 UNAVAILABLE: model experiencing high demand'),
            ):
                result = market_intel_service.build_trending_crops_guide(1, {}, [])

        self.assertEqual(result['gemini']['status'], 'temporary_unavailable')
        self.assertFalse(result['prices']['available'])
        self.assertEqual(result['prices']['error_kind'], 'temporary_unavailable')
        self.assertIn('temporarily busy', result['prices']['error'])
        self.assertTrue(all(crop['price'] is None for crop in result['trending']))

    def test_market_guidance_falls_back_without_inventing_prices(self):
        with self.app.app_context():
            with patch.object(
                market_intel_service,
                '_ask_gemini',
                side_effect=RuntimeError('Gemini request quota is exhausted.'),
            ):
                result = market_intel_service.build_trending_crops_guide(1, {}, [])

        self.assertIsNone(result['gemini']['provider'])
        self.assertFalse(result['gemini']['ai_used'])
        self.assertEqual(result['gemini']['status'], 'quota')
        self.assertFalse(result['prices']['available'])
        self.assertEqual(result['prices']['error_kind'], 'quota')
        self.assertTrue(all(crop['price'] is None for crop in result['trending']))

    def test_market_endpoints_are_registered_and_authenticated(self):
        response = self.client.get('/api/prices/commodities', headers=self.headers)
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.get_json()['data'])
        self.assertEqual(
            self.client.get('/api/prices/commodities').status_code,
            401,
        )

    def test_trending_accepts_empty_farm_selection(self):
        """The Mandi page can load Gemini guidance before a farmer adds a farm."""
        with patch(
            'services.market_intel_service.build_trending_crops_guide',
            return_value={'available': True, 'trending': [], 'prices': {'available': False}},
        ) as build:
            response = self.client.post(
                '/api/prices/trending',
                headers=self.headers,
                json={'farm_id': ''},
            )

        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.get_json()['prices']['available'])
        self.assertIsNone(build.call_args.args[1]['farm_id'])

    def test_crop_image_endpoint_returns_fallback_artwork(self):
        response = self.client.get('/api/prices/crop-images/tomato')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.mimetype, 'image/svg+xml')
        self.assertIn(b'<svg', response.data)


if __name__ == '__main__':
    unittest.main(verbosity=2)
