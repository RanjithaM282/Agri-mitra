import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';

import ProtectedRoute from './components/ProtectedRoute';

import Login from './pages/Login/Login';
import Register from './pages/Register/Register';

import AppLayout from './layouts/AppLayout';

import NewDashboard from './pages/Dashboard/NewDashboard';
import Farm from './pages/Farm/Farm';
import CropRecommendation from './pages/CropRecommendation/CropRecommendation';
import Weather from './pages/Weather/Weather';
import Mandi from './pages/Mandi/Mandi';
import AIAnalysis from './pages/AIAnalysis/AiAnalysis';
import Calendar from './pages/Calendar/Calendar';
import Profit from './pages/Profit/Profit';
import CropMonitor from './pages/CropMonitor/CropMonitor';

export default function App() {
  return (
    <Routes>

      {/* =========================
          PUBLIC ROUTES
      ========================== */}

      <Route
        path="/login"
        element={<Login />}
      />

      <Route
        path="/register"
        element={<Register />}
      />


      {/* =========================
          PROTECTED APPLICATION
      ========================== */}

      <Route element={<ProtectedRoute />}>

        <Route element={<AppLayout />}>

          {/* Dashboard */}
          <Route
            path="/dashboard"
            element={<NewDashboard />}
          />


          {/* Farm Management */}
          <Route
            path="/farm"
            element={<Farm />}
          />


          {/* Crop Recommendation */}
          <Route
            path="/recommendation"
            element={<CropRecommendation />}
          />


          {/* Crop Monitoring */}
          <Route
            path="/crop-monitor"
            element={<CropMonitor />}
          />
          <Route
            path="/crop-progress"
            element={<Navigate to="/crop-monitor" replace />}
          />



          {/* Weather */}
          <Route
            path="/weather"
            element={<Weather />}
          />


          {/* Mandi Prices */}
          <Route
            path="/mandi"
            element={<Mandi />}
          />


          {/* AI Assistant */}
          <Route
            path="/ai-assistant"
            element={<AIAnalysis />}
          />

          {/* Keep old URL working */}
          <Route
            path="/ai-analysis"
            element={<Navigate to="/ai-assistant" replace />}
          />


          {/* Farming Calendar */}
          <Route
            path="/calendar"
            element={<Calendar />}
          />


          <Route
            path="/profit"
            element={<Profit />}
          />

        </Route>

      </Route>


      {/* =========================
          FALLBACK
      ========================== */}

      <Route
        path="*"
        element={
          <Navigate
            to="/dashboard"
            replace
          />
        }
      />

    </Routes>
  );
}