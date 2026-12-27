"""
End-to-end integration test for AI Crop Recommendation system in Agri Mitra.
"""
from app import create_app
from app.extensions import db
from app.models import User, Farm, CropRecommendation
from flask_jwt_extended import create_access_token
import json

app = create_app()

def run_tests():
    with app.app_context():
        user = User.query.filter_by(email='mranjitha311@gmail.com').first()
        if not user:
            user = User.query.first()
        print(f"Testing with user: {user.email} (ID: {user.id})")
        token = create_access_token(identity=str(user.id))
        headers = {
            'Authorization': f'Bearer {token}',
            'Content-Type': 'application/json'
        }

        farm = Farm.query.filter_by(user_id=user.id).first()
        print(f"Active Farm: {farm.farm_name if farm else 'None'} (ID: {farm.id if farm else 'N/A'})")

        client = app.test_client()

        # 1. Test Prediction
        print("\n--- 1. Testing POST /api/recommendations/predict ---")
        payload = {
            'farm_id': farm.id if farm else None,
            'nitrogen': 90.0,
            'phosphorus': 42.0,
            'potassium': 43.0,
            'ph': 6.5,
            'temperature': 23.5,
            'humidity': 82.0,
            'rainfall': 202.0,
            'soil_moisture': 48.0
        }
        res = client.post('/api/recommendations/predict', headers=headers, json=payload)
        print("Predict Status:", res.status_code)
        pred_data = res.get_json()
        print("Predicted Crop:", pred_data.get('recommended_crop'))
        print("Confidence:", pred_data.get('confidence_pct'), "%")
        print("Alternatives:", pred_data.get('alternatives'))
        print("AI Explanation Summary:", pred_data.get('ai_explanation', {}).get('summary'))
        rec_id = pred_data.get('id')
        assert res.status_code == 200, f"Predict failed: {pred_data}"
        assert pred_data.get('recommended_crop'), "No recommended crop returned"

        # 2. Test History
        print("\n--- 2. Testing GET /api/recommendations/history ---")
        h_res = client.get('/api/recommendations/history', headers=headers)
        print("History Status:", h_res.status_code)
        h_data = h_res.get_json()
        print("History Count:", len(h_data))
        assert h_res.status_code == 200, f"History failed: {h_data}"
        assert len(h_data) > 0, "History empty"

        # 3. Test Crop Comparison
        print("\n--- 3. Testing POST /api/recommendations/compare ---")
        comp_res = client.post('/api/recommendations/compare', headers=headers, json={
            'crop_a': pred_data.get('recommended_crop'),
            'crop_b': 'maize',
            'inputs': payload
        })
        print("Compare Status:", comp_res.status_code)
        comp_data = comp_res.get_json()
        print("Comparison Verdict:", comp_data.get('comparison', {}).get('verdict')[:120], "...")
        assert comp_res.status_code == 200, f"Compare failed: {comp_data}"

        # 4. Test Growing Guide
        print(f"\n--- 4. Testing POST /api/recommendations/{rec_id}/growing-guide ---")
        g_res = client.post(f'/api/recommendations/{rec_id}/growing-guide', headers=headers)
        print("Growing Guide Status:", g_res.status_code)
        g_data = g_res.get_json()
        print("Overview:", g_data.get('guide', {}).get('crop_overview')[:120], "...")
        acts = g_data.get('guide', {}).get('suggested_calendar_activities', [])
        print("Suggested Calendar Activities Count:", len(acts))
        assert g_res.status_code == 200, f"Guide failed: {g_data}"

        # 5. Test Add Crop to Farm
        if farm:
            print(f"\n--- 5. Testing POST /api/recommendations/{rec_id}/add-to-farm ---")
            add_res = client.post(f'/api/recommendations/{rec_id}/add-to-farm', headers=headers, json={
                'farm_id': farm.id,
                'calendar_activities': acts[:2]
            })
            print("Add to Farm Status:", add_res.status_code)
            add_data = add_res.get_json()
            print("Message:", add_data.get('message'))
            assert add_res.status_code == 200, f"Add to farm failed: {add_data}"

        print("\n=== ALL AI CROP RECOMMENDATION ENDPOINTS PASSED SUCCESSFULLY! ===")

if __name__ == '__main__':
    run_tests()
