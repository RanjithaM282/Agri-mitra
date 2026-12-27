# Agri Mitra - Smart Agriculture Platform

An intelligent agriculture management system that provides farmers with real-time recommendations, weather forecasting, and crop monitoring capabilities.

## Features

- **Farm Management**: Track multiple farms and fields
- **Crop Monitoring**: Real-time sensor data and crop health tracking
- **AI Recommendations**: Machine learning-based crop recommendations
- **Weather Integration**: Real-time weather data and forecasts
- **Market Prices**: Track agricultural commodity prices
- **Yield Prediction**: Predict crop yields using historical data
- **Expense Tracking**: Monitor farm expenses
- **Harvest Management**: Plan and track harvests
- **Sales Management**: Record and manage sales
- **Calendar**: Agricultural calendar with key dates

## Project Structure

### Backend (`/backend`)
- **app/**: Flask application modules
  - `auth/`: Authentication and authorization
  - `users/`: User management
  - `farms/`: Farm management
  - `crops/`: Crop information and management
  - `sensors/`: IoT sensor data handling
  - `weather/`: Weather integration
  - `ai/`: AI/ML models and recommendations
  - And more...
- **ml/**: Machine learning models and training
- **models/**: Database models
- **services/**: Business logic services

### Frontend (`/frontend`)
- **src/components/**: Reusable React components
- **src/pages/**: Page components
- **src/services/**: API service integration
- **src/context/**: React Context for state management
- **src/hooks/**: Custom React hooks

### Arduino (`/arduino`)
- IoT sensor node code
- WiFi and MQTT communication

### Data (`/data`)
- Raw datasets
- Processed data
- External data sources

## Installation

### Backend Setup
```bash
cd backend
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
pip install -r requirements.txt
python run.py
```

### Frontend Setup
```bash
cd frontend
npm install
npm start
```

### Environment Variables
Copy `.env.example` to `.env` and update with your configuration.

## Technologies Used

- **Backend**: Flask, SQLAlchemy, JWT
- **Frontend**: React, Context API
- **Database**: PostgreSQL
- **ML**: TensorFlow, scikit-learn
- **IoT**: Arduino, MQTT
- **APIs**: Weather APIs, Agricultural databases

## Contributing

1. Create a feature branch
2. Commit your changes
3. Push to the branch
4. Create a Pull Request

## License

This project is licensed under the MIT License.
