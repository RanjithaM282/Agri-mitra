import React from 'react';
import { Sparkles, Droplets, Wheat, AlertTriangle, Bot } from 'lucide-react';

export default function AIRecommendations({ recommendations = null }) {
  if (!recommendations || recommendations.length === 0) {
    return (
      <div className="ai-recommendations ai-empty">
        <Bot size={32} />
        <p>No AI recommendations available</p>
        <span className="empty-hint">AI insights will appear once you have active crop cycles and data</span>
      </div>
    );
  }

  const getConfidenceClass = (confidence) => {
    // Percentage-only display — no "low / moderate / high" text anywhere.
    const p = Number(confidence);
    if (Number.isFinite(p)) {
      if (p >= 80) return 'priority-high';
      if (p >= 50) return 'priority-medium';
      return 'priority-low';
    }
    return 'priority-medium';
  };

  const getIconForType = (type) => {
    switch (type) {
      case 'fertilizer':
        return <Wheat size={16} />;
      case 'irrigation':
        return <Droplets size={16} />;
      case 'alert':
        return <AlertTriangle size={16} />;
      default:
        return <Sparkles size={16} />;
    }
  };

  return (
    <div className="ai-recommendations">
      <div className="card-header">
        <span className="section-kicker">AI INSIGHTS</span>
        <h3>AI Recommendations</h3>
      </div>

      <div className="recommendations-list">
        {recommendations.map(rec => (
          <RecommendationCard
            key={rec.id}
            recommendation={rec}
            confidenceClass={getConfidenceClass(rec.confidence)}
            icon={getIconForType(rec.type)}
          />
        ))}
      </div>
    </div>
  );
}

function RecommendationCard({ recommendation, confidenceClass, icon }) {
  const percentage = Number(recommendation.confidence);
  return (
    <div className={`recommendation-card ${confidenceClass}`}>
      <div className="rec-header">
        <div className="rec-icon">
          {icon}
        </div>
        {Number.isFinite(percentage) && (
          <strong className="rec-percentage">{Math.round(percentage * 100)}%</strong>
        )}
      </div>
      <h4 className="rec-title">{recommendation.title}</h4>
      <p className="rec-details">{recommendation.details}</p>
      <button className="rec-action-btn">Apply Recommendation</button>
    </div>
  );
}
