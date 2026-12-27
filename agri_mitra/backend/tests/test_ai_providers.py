import os
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app
from services import ai_provider_service
from services import gemini_service


class AIProviderTests(unittest.TestCase):
    def setUp(self):
        self.app = create_app('testing')
        self.client = self.app.test_client()
        self.app.config.update({
            'GEMINI_API_KEY': 'gemini-test-key',
            'GEMINI_MODEL': 'gemini-test-model',
        })
        response = self.client.post('/api/auth/register', json={
            'full_name': 'AI Farmer',
            'email': 'ai-farmer@example.com',
            'phone': '9876543288',
            'password': 'secret123',
        })
        self.assertEqual(response.status_code, 201, response.get_data(as_text=True))
        self.headers = {'Authorization': 'Bearer ' + response.get_json()['token']}

    @patch(
        'services.ai_provider_service._gemini_text',
        return_value=('Gemini answer', ['https://example.gov.in']),
    )
    def test_text_generation_uses_gemini_and_returns_grounding(self, gemini):
        with self.app.app_context():
            result = ai_provider_service.generate_text('Question', google_search=True)

        self.assertEqual(result['provider'], 'gemini')
        self.assertEqual(result['text'], 'Gemini answer')
        self.assertEqual(result['grounding_sources'], ['https://example.gov.in'])
        gemini.assert_called_once()

    @patch(
        'services.ai_provider_service._gemini_text',
        side_effect=RuntimeError('429 RESOURCE_EXHAUSTED'),
    )
    def test_gemini_quota_failure_is_explicit(self, gemini):
        with self.app.app_context():
            with self.assertRaisesRegex(RuntimeError, 'quota is exhausted'):
                ai_provider_service.generate_text('Question')
        gemini.assert_called_once()

    @patch(
        'services.gemini_service.generate_text',
        side_effect=RuntimeError('Gemini is temporarily busy.'),
    )
    def test_chat_endpoint_uses_labeled_builtin_guidance_when_gemini_fails(self, generate):
        response = self.client.post(
            '/api/ai/ask',
            headers=self.headers,
            json={
                'message': 'Why are my leaves drooping?',
                'history': [{'q': 'What should I check?', 'a': 'Check the soil.'}],
                'language': 'en',
            },
        )

        self.assertEqual(response.status_code, 200, response.get_data(as_text=True))
        self.assertEqual(response.get_json()['provider'], 'default')
        self.assertIn('Agri Mitra Agent is unavailable', response.get_json()['answer'])
        self.assertIn('live weather', response.get_json()['answer'])
        self.assertIn('What should I check?', generate.call_args.args[0])

    @patch(
        'services.gemini_service.generate_text',
        side_effect=RuntimeError('Gemini request quota is exhausted.'),
    )
    def test_photo_fallback_does_not_claim_to_have_seen_the_image(self, generate):
        with self.app.app_context():
            result = gemini_service.analyze_crop_image(
                b'crop-image',
                'image/jpeg',
                'Leaves look pale',
                'Farm: Test Farm',
            )

        self.assertEqual(result['provider'], 'default')
        self.assertEqual(result['possible_issue'], 'Cannot determine')
        self.assertEqual(result['observations'], [])
        self.assertIn('not been assessed', result['observation'])
        self.assertIn('No visual diagnosis', result['ai_notice'])
        self.assertIn('Leaves look pale', generate.call_args.args[0])

    @patch('services.gemini_service.generate_image', side_effect=RuntimeError('Gemini busy'))
    def test_illustration_falls_back_to_labeled_builtin_svg(self, generate):
        with self.app.app_context():
            result = gemini_service.create_illustration('A tomato plant')

        self.assertEqual(result['provider'], 'default')
        self.assertEqual(result['mime_type'], 'image/svg+xml')
        self.assertIn(b'<svg', result['data'])
        self.assertIn(b'Built-in farm illustration', result['data'])
        generate.assert_called_once()

    @patch(
        'services.gemini_service.generate_text',
        return_value={
            'text': '{"possible_issue":"Possible nutrient stress","observation":"Pale leaves",'
                    '"observations":["Pale coloring"],"checks":["Check soil moisture"],'
                    '"ai_notice":"Not a confirmed diagnosis."}',
            'provider': 'gemini',
            'fallback_reason': None,
        },
    )
    def test_gemini_crop_vision_result_is_structured_and_cautious(self, generate):
        with self.app.app_context():
            result = gemini_service.analyze_crop_image(
                b'crop-image',
                'image/jpeg',
                'Leaves look pale',
                'Farm: Test Farm',
            )

        self.assertEqual(result['provider'], 'gemini')
        self.assertEqual(result['possible_issue'], 'Possible nutrient stress')
        self.assertEqual(result['observations'], ['Pale coloring'])
        self.assertEqual(result['checks'], ['Check soil moisture'])
        self.assertIn('not a confirmed diagnosis', result['ai_notice'].lower())
        self.assertIn('Leaves look pale', generate.call_args.args[0])

    @patch(
        'app.ai.routes.create_illustration',
        return_value={
            'data': b'<svg/>',
            'mime_type': 'image/svg+xml',
            'provider': 'default',
            'fallback_reason': 'Gemini is temporarily busy.',
        },
    )
    def test_illustration_endpoint_preserves_fallback_mime_type(self, illustration):
        response = self.client.post(
            '/api/ai/generate-image',
            headers=self.headers,
            json={'prompt': 'Illustrate a healthy tomato plant.'},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()['provider'], 'default')
        self.assertTrue(response.get_json()['image_data_url'].startswith('data:image/svg+xml;base64,'))
        illustration.assert_called_once()


if __name__ == '__main__':
    unittest.main(verbosity=2)
