import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Compass,
  DollarSign,
  ExternalLink,
  Info,
  Layers,
  Leaf,
  Lightbulb,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
  Sprout,
  Store,
  Sun,
  TrendingUp,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../../services/api';
import Loading from '../../components/Loading';
import PageHero from '../../components/PageHero';
import { useFarm } from '../../context/FarmContext';
import { safeCropPhoto, resolveCropKey } from '../../utils/cropPhotos';
import farmerMascot from '../../assets/farmer_mascot.jpg';
import './Mandi.css';

// Predefined catalog of major Indian agricultural crops across all sectors
const CROP_CATALOG = [
  'Wheat',
  'Rice (Paddy)',
  'Maize',
  'Ragi',
  'Chickpea (Chana)',
  'Pigeon Pea (Arhar)',
  'Black Gram (Urad)',
  'Mung Bean (Moong)',
  'Tomato',
  'Onion',
  'Potato',
  'Chilli',
  'Brinjal',
  'Garlic',
  'Ginger',
  'Cotton',
  'Soybean',
  'Mustard',
  'Sugarcane',
  'Turmeric',
  'Groundnut',
  'Sunflower',
  'Banana',
  'Mango',
  'Apple',
  'Coconut',
];

const SOIL_OPTIONS = [
  'Red Soil',
  'Black Soil',
  'Alluvial Soil',
  'Sandy Loam',
  'Clay Soil',
];

const STATES_LIST = ['Karnataka', 'Uttar Pradesh', 'Maharashtra'];

function getTopicTitle(topic) {
  switch (topic) {
    case 'soil_preparation':
      return 'Soil Preparation & Tilth';
    case 'pest_disease_control':
      return 'Pest & Disease Prevention Protocol';
    case 'seeds_varieties':
      return 'High-Yield Varieties & Seed Treatment';
    case 'best_sowing_season':
      return 'Optimal Sowing Window & Crop Duration';
    case 'fertilizer_schedule':
      return 'Balanced Fertilizer & Nutrient Management';
    case 'irrigation_schedule':
      return 'Water Management & Irrigation Schedule';
    case 'harvesting_tips':
      return 'Harvesting Protocol & Post-Harvest Handling';
    default:
      return 'Agronomic Recommendations';
  }
}

function getTopicContent(topic, guide, crop) {
  if (!guide) return [`Consulting ICAR guidelines for ${crop}...`];
  if (topic === 'soil_preparation') {
    return (
      guide.soil_preparation || [
        `Deep ploughing to 25-30 cm depth to break hardpan for ${crop}.`,
        'Incorporate 8-10 tonnes of decomposed FYM or compost per acre.',
        'Form raised beds with proper drainage channels to prevent waterlogging.',
      ]
    );
  }
  if (topic === 'pest_disease_control') {
    return (
      guide.pest_disease_control || [
        `Monitor ${crop} weekly for major chewing and sucking insect pests.`,
        'Install yellow sticky traps (10/acre) and pheromone traps for early detection.',
        'Apply bio-fungicides or targeted ICAR sprays only when ETL threshold is crossed.',
      ]
    );
  }
  if (topic === 'seeds_varieties') {
    return (
      guide.seeds_varieties || [
        `Use certified high-yielding hybrid varieties suited for ${crop}.`,
        'Treat seeds with bio-fungicide (Trichoderma viride @ 5g/kg) before sowing.',
        'Maintain recommended row-to-row and plant-to-plant spacing for maximum light.',
      ]
    );
  }
  if (topic === 'best_sowing_season') {
    return [
      `Optimal Sowing Season: ${guide.best_sowing_season || 'Kharif (June-July) / Rabi (Oct-Nov)'}`,
      `Total Crop Duration: ${guide.duration_days || 110} days from sowing to harvest`,
      `Expected Field Yield: ${guide.expected_yield_per_acre || '18 - 25 Quintals / Acre'}`,
    ];
  }
  if (topic === 'fertilizer_schedule') {
    return (
      guide.fertilizer_schedule || [
        `Basal application: Balanced N-P-K applied at final bed preparation for ${crop}.`,
        'First top dressing: Nitrogen booster during active tillering or branching.',
        'Foliar spray: Micronutrient and potassium booster during flowering and seed set.',
      ]
    );
  }
  if (topic === 'irrigation_schedule') {
    return (
      guide.irrigation_schedule || [
        `Maintain root-zone moisture at 60-70% field capacity for ${crop}.`,
        'Critical irrigation stages: Seed germination, flowering, and grain/fruit filling.',
        'Avoid waterlogging; ensure clean drainage during heavy rainfall.',
      ]
    );
  }
  if (topic === 'harvesting_tips') {
    return (
      guide.harvesting_tips || [
        `Harvest ${crop} at optimal maturity when colour and moisture reach peak standard.`,
        'Harvest during cool early morning hours to preserve freshness and minimize shattering.',
        'Grade into uniform sizes and clean thoroughly to command top modal rate at APMC mandi.',
      ]
    );
  }
  return guide.soil_preparation || [`Follow ICAR standard agricultural package for ${crop}.`];
}

export default function Mandi() {
  // User & Farm Context
  const { activeFarm, availableFarms } = useFarm();
  const [farms, setFarms] = useState([]);
  const [selectedFarmId, setSelectedFarmId] = useState('');
  const [locationName, setLocationName] = useState('Bengaluru, Karnataka');
  const [soilType, setSoilType] = useState('Red Soil');
  const [areaAcres, setAreaAcres] = useState(1);
  const [season] = useState('Kharif');

  // Active Crop & Market Selections
  const [selectedCrop, setSelectedCrop] = useState('Tomato');
  const [selectedState, setSelectedState] = useState('Karnataka');

  // Backend Live Data States
  const [marketRates, setMarketRates] = useState(null);
  const [loadingRates, setLoadingRates] = useState(false);
  const [ratesError, setRatesError] = useState('');

  // AI Crop Suggestions
  const [recommendedCrops, setRecommendedCrops] = useState([
    {
      name: 'Tomato',
      tags: ['High Demand', 'Good Profit'],
      suitability_score: 96,
      expected_yield: '180 - 220 Q/acre',
      duration: '90-110 days',
      net_profit_est: '₹ 1,35,000 / acre',
    },
    {
      name: 'Maize',
      tags: ['Suitable Soil', 'Moderate Water'],
      suitability_score: 92,
      expected_yield: '25 - 30 Q/acre',
      duration: '95-105 days',
      net_profit_est: '₹ 38,000 / acre',
    },
    {
      name: 'Ragi',
      tags: ['Drought Resistant', 'Good for Your Area'],
      suitability_score: 89,
      expected_yield: '14 - 18 Q/acre',
      duration: '100-115 days',
      net_profit_est: '₹ 32,000 / acre',
    },
    {
      name: 'Groundnut',
      tags: ['High Market Price', 'Low Maintenance'],
      suitability_score: 85,
      expected_yield: '18 - 22 Q/acre',
      duration: '110-125 days',
      net_profit_est: '₹ 62,000 / acre',
    },
  ]);
  const [whyExplanation, setWhyExplanation] = useState(
    'These crops are recommended based on your soil type (Red Soil), climate (Bengaluru), and current season (Kharif).'
  );
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [aiSuggestionStatus, setAiSuggestionStatus] = useState({
    isLive: false,
    provider: 'loading',
    errorMessage: '',
    marketOutlook: '',
  });

  // Agri Mitra Agent Live Market Intelligence State
  const [aiMarketIntel, setAiMarketIntel] = useState(null);
  const [loadingIntel, setLoadingIntel] = useState(false);

  // Agri Mitra Agent Comprehensive Growing Guide
  const [growingGuide, setGrowingGuide] = useState(null);
  const [loadingGuide, setLoadingGuide] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [activeGuideTab, setActiveGuideTab] = useState('guide'); // 'guide' | 'stages' | 'profit' | 'selling'
  const [highlightTopic, setHighlightTopic] = useState('all');
  const [completedStages, setCompletedStages] = useState(new Set());

  // Interactive Profit Calculator State
  const [calcInputs, setCalcInputs] = useState({
    area: 1,
    yieldQ: 180,
    priceQ: 1400,
    seeds: 5000,
    fertilizer: 14000,
    labor: 16000,
    irrigation: 5000,
    transport: 4000,
  });

  // Modal for changing location / farm
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [customLocationInput, setCustomLocationInput] = useState('');

  // ─────────────────────────────────────────────────────────────────
  // Fetch Agri Mitra Agent Live Mandi Market Intelligence & Price Advisory
  // ─────────────────────────────────────────────────────────────────
  const fetchAiMarketIntel = useCallback(async (crop, state, loc, modalPrice) => {
    setLoadingIntel(true);
    try {
      const res = await api.post('/prices/ai-market-intelligence', {
        crop_name: crop,
        state: state,
        location: loc,
        modal_price: modalPrice || 1400,
      });
      setAiMarketIntel(res.data);
    } catch (err) {
      setAiMarketIntel({
        is_ai_generated: false,
        provider: 'offline_baseline',
        status: 'unavailable',
        error_message: 'Agri Mitra Agent market advisor is currently offline. Showing baseline historical estimates.',
        advisory_badge: 'GRADUAL HARVEST',
        advisory_rationale: `Historical seasonal arrivals indicate steady local trading for ${crop} in ${state}.`,
        price_trend_prediction: 'Stable (±2%)',
        projected_range_7d: '₹1,300 - ₹1,550 / Q',
        best_selling_window: 'Morning trading hours (08:30 AM - 11:30 AM)',
        top_mandi_recommendation: `${state} APMC Main Yard`,
        quality_premium_tip: 'Grade produce by color and size to earn higher modal bids.',
      });
    } finally {
      setLoadingIntel(false);
    }
  }, []);

  // ─────────────────────────────────────────────────────────────────
  // 1. Fetch Live Mandi Rates & Trigger AI Market Intelligence
  // ─────────────────────────────────────────────────────────────────
  const fetchMarketRates = useCallback(async (crop, state, loc = locationName) => {
    setLoadingRates(true);
    setRatesError('');
    try {
      const res = await api.get('/prices/market-rates', {
        params: { crop, state },
      });
      setMarketRates(res.data);
      const modalP = res.data?.baseline?.modal || 1400;
      fetchAiMarketIntel(crop, state, loc, modalP);
    } catch (err) {
      setRatesError('Unable to fetch live mandi rates. Please check network.');
    } finally {
      setLoadingRates(false);
    }
  }, [fetchAiMarketIntel, locationName]);

  useEffect(() => {
    fetchMarketRates(selectedCrop, selectedState, locationName);
  }, [selectedCrop, selectedState, locationName, fetchMarketRates]);

  // ─────────────────────────────────────────────────────────────────
  // 2. AI Crop Recommendation (Live Agri Mitra Agent + ICAR Agro-Climatic Rules)
  // ─────────────────────────────────────────────────────────────────
  const handleGetRecommendations = useCallback(async (loc = locationName, soil = soilType, acres = areaAcres, sn = season) => {
    setLoadingSuggestions(true);
    try {
      const res = await api.post('/recommendations/smart-suggest', {
        location: loc,
        soil_type: soil,
        area_acres: acres,
        season: sn,
      });
      const data = res.data || {};
      if (data.recommended_crops && data.recommended_crops.length > 0) {
        setRecommendedCrops(data.recommended_crops);
      }
      if (data.why_explanation) {
        setWhyExplanation(data.why_explanation);
      }
      setAiSuggestionStatus({
        isLive: Boolean(data.is_ai_generated && data.status === 'live'),
        provider: data.provider || 'offline_baseline',
        errorMessage: data.error_message || '',
        marketOutlook: data.market_outlook || '',
      });
    } catch (err) {
      setAiSuggestionStatus({
        isLive: false,
        provider: 'offline_baseline',
        errorMessage: 'Connection to Agri Mitra Agent unavailable. Displaying ICAR baseline recommendations.',
        marketOutlook: 'Steady local mandi market trends observed.',
      });
    } finally {
      setLoadingSuggestions(false);
    }
  }, [locationName, soilType, areaAcres, season]);

  // ─────────────────────────────────────────────────────────────────
  // 3. Fetch Farms & Preload Live Recommendations
  // ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    async function loadFarms() {
      try {
        let list = availableFarms;
        if (!list || list.length === 0) {
          const res = await api.get('/farms');
          list = res.data || [];
        }
        setFarms(list);
        if (list.length > 0) {
          const f = activeFarm || list.find((x) => x.is_active) || list[0];
          setSelectedFarmId(String(f.id));
          let loc = locationName;
          let sType = soilType;
          let aAcres = areaAcres;
          if (f.district || f.state) {
            loc = `${f.district || 'Bengaluru'}, ${f.state || 'Karnataka'}`;
            setLocationName(loc);
          }
          if (f.soil_type) {
            sType = f.soil_type;
            setSoilType(sType);
          }
          if (f.area_acres) {
            aAcres = Number(f.area_acres) || 1;
            setAreaAcres(aAcres);
          }
          if (f.state && STATES_LIST.includes(f.state)) {
            setSelectedState(f.state);
          }
          handleGetRecommendations(loc, sType, aAcres, season);
        } else {
          handleGetRecommendations(locationName, soilType, areaAcres, season);
        }
      } catch (err) {
        handleGetRecommendations(locationName, soilType, areaAcres, season);
      }
    }
    loadFarms();
  }, [activeFarm, availableFarms, handleGetRecommendations, locationName, soilType, areaAcres, season]);

  // ─────────────────────────────────────────────────────────────────
  // 4. Fetch Agri Mitra Agent Step-by-Step Growing Guide
  // ─────────────────────────────────────────────────────────────────
  const handleOpenGrowingGuide = async (cropToOpen, topic = 'guide') => {
    const targetCrop = cropToOpen || selectedCrop || 'Wheat';
    setSelectedCrop(targetCrop);
    setShowGuideModal(true);
    setLoadingGuide(true);

    if (topic === 'stages') {
      setActiveGuideTab('stages');
      setHighlightTopic('stages');
    } else if (topic === 'profit' || topic === 'expected_yield') {
      setActiveGuideTab('profit');
      setHighlightTopic('profit');
    } else if (topic === 'selling' || topic === 'price_trends') {
      setActiveGuideTab('selling');
      setHighlightTopic('selling');
    } else {
      setActiveGuideTab('guide');
      setHighlightTopic(topic);
    }

    try {
      const res = await api.post('/prices/growing-guide', {
        crop_name: targetCrop,
        location: locationName,
        soil_type: soilType,
        area_acres: areaAcres,
        season,
      });
      setGrowingGuide(res.data);
      // Initialize calculator defaults based on generated economics
      if (res.data?.estimated_economics) {
        const econ = res.data.estimated_economics;
        setCalcInputs((prev) => ({
          ...prev,
          area: areaAcres,
          yieldQ: targetCrop.toLowerCase().includes('tomato') ? 180 : 25,
          priceQ: targetCrop.toLowerCase().includes('tomato') ? 1350 : 2100,
          seeds: Math.round((econ.input_cost_per_acre || 45000) * 0.15),
          fertilizer: Math.round((econ.input_cost_per_acre || 45000) * 0.35),
          labor: Math.round((econ.input_cost_per_acre || 45000) * 0.3),
          irrigation: Math.round((econ.input_cost_per_acre || 45000) * 0.1),
          transport: Math.round((econ.input_cost_per_acre || 45000) * 0.1),
        }));
      }
    } catch (err) {
      // Fallback
    } finally {
      setLoadingGuide(false);
    }
  };

  const toggleStageCompleted = (idx) => {
    setCompletedStages((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) {
        next.delete(idx);
      } else {
        next.add(idx);
      }
      return next;
    });
  };

  // ─────────────────────────────────────────────────────────────────
  // 5. Profit Calculator Computations
  // ─────────────────────────────────────────────────────────────────
  const profitCalculations = useMemo(() => {
    const totalExpenses =
      (calcInputs.seeds +
        calcInputs.fertilizer +
        calcInputs.labor +
        calcInputs.irrigation +
        calcInputs.transport) *
      calcInputs.area;

    const baseRevenue = calcInputs.yieldQ * calcInputs.area * calcInputs.priceQ;
    const baseNet = baseRevenue - totalExpenses;

    const conservativeRev = baseRevenue * 0.8;
    const conservativeNet = conservativeRev - totalExpenses;

    const optimisticRev = baseRevenue * 1.25;
    const optimisticNet = optimisticRev - totalExpenses;

    return {
      totalExpenses,
      baseRevenue,
      baseNet,
      conservativeNet,
      optimisticNet,
      margin: baseRevenue > 0 ? Math.round((baseNet / baseRevenue) * 100) : 0,
    };
  }, [calcInputs]);

  // Photo resolution for active crop - guaranteed accurate matching
  const activeCropPhoto = safeCropPhoto(selectedCrop);

  // Mandi Analysis: Identifies Highest Profit and Nearest Mandi
  const mandiAnalysis = useMemo(() => {
    const list = (marketRates?.mandis || []).map((m) => {
      const estTransportCost = (m.distance_km || 20) * 15;
      const netPerQuintal = m.max_price - Math.round(estTransportCost / 10);
      return { ...m, estTransportCost, netPerQuintal };
    });
    const byProfit = [...list].sort((a, b) => b.netPerQuintal - a.netPerQuintal);
    const byDistance = [...list].sort((a, b) => (a.distance_km || 0) - (b.distance_km || 0));
    return {
      mandis: list,
      bestProfitMandi: byProfit[0] || null,
      nearestMandi: byDistance[0] || null,
    };
  }, [marketRates?.mandis]);

  return (
    <div className="mandi-decision-center">
      {/* ─────────────────────────────────────────────────────────────
          1. PAGE HERO BANNER
          ───────────────────────────────────────────────────────────── */}
      <PageHero
        kicker="Agricultural Market Intelligence · APMC Live Exchange"
        title="Live Mandi Prices & Commodity Trends"
        subtitle="Real-time commodity rates across APMC mandis with price movement trends, transport distance calculations, and optimal selling recommendations."
        icon={Store}
        backgroundImage="https://images.unsplash.com/photo-1542838132-92c53300491e?w=1400&auto=format&fit=crop"
        gradient="linear-gradient(135deg, rgba(7, 51, 30, 0.94) 0%, rgba(13, 74, 43, 0.88) 100%)"
        badges={[
          { label: `${locationName} Hub`, bg: 'rgba(234, 179, 8, 0.25)', color: '#fef08a', icon: MapPin },
          { label: `${selectedCrop} Selected`, bg: 'rgba(34, 197, 94, 0.25)', color: '#86efac', icon: Sprout },
        ]}
      >
        <button
          type="button"
          onClick={() => {
            setCustomLocationInput(locationName);
            setShowLocationModal(true);
          }}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            background: 'rgba(255, 255, 255, 0.16)',
            color: '#ffffff',
            border: '1px solid rgba(255, 255, 255, 0.3)',
            borderRadius: '10px',
            padding: '10px 16px',
            fontWeight: 600,
            cursor: 'pointer',
            fontSize: '0.9rem',
            backdropFilter: 'blur(8px)',
            transition: 'all 0.2s ease',
          }}
          title="Click to change farm or market location"
        >
          <MapPin size={16} color="#86efac" />
          <span>Location: {locationName}</span>
        </button>
      </PageHero>

      {/* ─────────────────────────────────────────────────────────────
          4 QUICK ACTION CARDS
          ───────────────────────────────────────────────────────────── */}
      <section className="quick-action-cards-grid">
        <div
          className="quick-card"
          onClick={() => {
            const el = document.getElementById('find-best-crop-section');
            if (el) el.scrollIntoView({ behavior: 'smooth' });
          }}
          role="button"
          tabIndex={0}
        >
          <div className="quick-card-icon-box green-tint">
            <Sprout size={24} />
          </div>
          <div className="quick-card-body">
            <h3>Crop Recommendation</h3>
            <p>Get best crop suggestions based on your location, soil and weather</p>
          </div>
          <div className="quick-card-arrow">
            <ArrowRight size={18} />
          </div>
        </div>

        <div
          className="quick-card"
          onClick={() => {
            const el = document.getElementById('realtime-mandi-section');
            if (el) el.scrollIntoView({ behavior: 'smooth' });
          }}
          role="button"
          tabIndex={0}
        >
          <div className="quick-card-icon-box amber-tint">
            <Store size={24} />
          </div>
          <div className="quick-card-body">
            <h3>Market Prices</h3>
            <p>Check real-time market prices and choose the best selling location</p>
          </div>
          <div className="quick-card-arrow">
            <ArrowRight size={18} />
          </div>
        </div>

        <Link to="/weather" className="quick-card">
          <div className="quick-card-icon-box blue-tint">
            <Sun size={24} />
          </div>
          <div className="quick-card-body">
            <h3>Weather & Alerts</h3>
            <p>Stay updated with weather forecasts and crop alerts</p>
          </div>
          <div className="quick-card-arrow">
            <ArrowRight size={18} />
          </div>
        </Link>

        <div
          className="quick-card"
          onClick={() => handleOpenGrowingGuide(selectedCrop)}
          role="button"
          tabIndex={0}
        >
          <div className="quick-card-icon-box sage-tint">
            <Leaf size={24} />
          </div>
          <div className="quick-card-body">
            <h3>Crop Guide</h3>
            <p>Step-by-step guidance from sowing to harvest</p>
          </div>
          <div className="quick-card-arrow">
            <ArrowRight size={18} />
          </div>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          MAIN DUAL MODULE ROW:
          Section 1: Find Best Crop for Your Land (58%)
          Section 2: Already Growing a Crop? (42%)
          ───────────────────────────────────────────────────────────── */}
      <section className="middle-decision-row">
        {/* ── MODULE 1: Find Best Crop for Your Land ── */}
        <div className="decision-panel panel-find-crop" id="find-best-crop-section">
          <div className="panel-header">
            <div className="panel-title-wrap">
              <span className="panel-number-badge">1</span>
              <div>
                <h2>Find Best Crop for Your Land</h2>
                <p className="panel-subtitle">
                  Enter your location and soil details to get AI-based crop recommendations
                </p>
              </div>
            </div>
          </div>

          {/* Location & Soil Inputs */}
          <div className="crop-inputs-grid">
            <div className="input-group">
              <label htmlFor="input-loc">Your Location</label>
              <div className="input-with-icon">
                <MapPin size={16} className="input-icon" />
                <input
                  id="input-loc"
                  type="text"
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  placeholder="e.g. Bengaluru, Karnataka"
                />
              </div>
            </div>

            <div className="input-group">
              <label htmlFor="select-soil">Soil Type</label>
              <select
                id="select-soil"
                value={soilType}
                onChange={(e) => setSoilType(e.target.value)}
              >
                {SOIL_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="input-group">
              <label htmlFor="input-area">Available Area (acres)</label>
              <input
                id="input-area"
                type="number"
                min="0.25"
                step="0.25"
                value={areaAcres}
                onChange={(e) => setAreaAcres(Math.max(0.25, parseFloat(e.target.value) || 1))}
              />
            </div>
          </div>

          {/* Action Button */}
          <button
            type="button"
            className="btn-primary-green"
            onClick={handleGetRecommendations}
            disabled={loadingSuggestions}
          >
            {loadingSuggestions ? (
              <>
                <RefreshCw size={18} className="spin-icon" />
                <span>Analyzing Agro-Climatic Data...</span>
              </>
            ) : (
              <>
                <Sparkles size={18} />
                <span>Get Crop Recommendations</span>
              </>
            )}
          </button>

          {/* Recommended Crops Display */}
          <div className="recommended-crops-section">
            <div className="sub-section-header">
              <div className="sub-header-title">
                <Sprout size={18} className="sub-header-icon" />
                <strong>Recommended Crops for You</strong>
                <span className={`gemini-status-tag ${aiSuggestionStatus.isLive ? 'live' : 'offline'}`}>
                  {aiSuggestionStatus.isLive ? '✨ Live Agri Mitra Agent' : '⚠️ Agri Mitra Agent Unavailable (ICAR Baseline)'}
                </span>
              </div>
              <span className="sub-header-note">
                {aiSuggestionStatus.isLive
                  ? 'Real-time agro-climatic recommendations generated by Agri Mitra Agent'
                  : 'Displaying verified ICAR agronomic baseline recommendations'}
              </span>
            </div>

            {/* If Agri Mitra Agent is unavailable, explicitly alert farmer of fallback baseline */}
            {!aiSuggestionStatus.isLive && (
              <div className="gemini-offline-banner">
                <AlertTriangle size={18} className="offline-icon" />
                <div className="banner-text">
                  <strong>Agri Mitra Agent Unavailable:</strong>
                  <span>
                    {aiSuggestionStatus.errorMessage || 'Unable to connect to live Agri Mitra Agent intelligence. Showing ICAR baseline recommendations for your soil.'}
                  </span>
                </div>
              </div>
            )}

            <div className="crops-four-cards-grid">
              {recommendedCrops.map((c) => {
                const isSelected = selectedCrop.toLowerCase() === c.name.toLowerCase();
                const tag1 = c.tags?.[0] || 'High Demand';
                const tag2 = c.tags?.[1] || 'Good Profit';

                // Tag badge color styling
                const isUrgentTag = tag1.toLowerCase().includes('demand') || tag1.toLowerCase().includes('staple');

                return (
                  <div
                    key={c.name}
                    className={`crop-showcase-card ${isSelected ? 'active-selected' : ''}`}
                    onClick={() => {
                      setSelectedCrop(c.name);
                      fetchMarketRates(c.name, selectedState);
                    }}
                    role="button"
                    tabIndex={0}
                  >
                    <div className="crop-photo-wrap">
                      <img
                        key={c.name}
                        src={safeCropPhoto(c.name)}
                        alt={c.name}
                        loading="lazy"
                        onError={(e) => {
                          const cropKey = resolveCropKey(c.name);
                          e.currentTarget.src = `/assets/crops/${cropKey}_default.svg`;
                        }}
                      />
                      {isSelected && (
                        <div className="crop-selected-badge">
                          <CheckCircle2 size={16} />
                        </div>
                      )}
                    </div>
                    <div className="crop-card-details">
                      <h4 className="crop-card-name">
                        {c.name} {c.hindi_name ? <span style={{ fontWeight: 400, color: '#4b5563', fontSize: '12px' }}>({c.hindi_name})</span> : null}
                      </h4>
                      <div className="crop-card-tags">
                        <span className={`crop-tag-chip ${isUrgentTag ? 'tag-coral' : 'tag-green'}`}>
                          {tag1}
                        </span>
                        <span className="crop-tag-chip tag-soft-green">
                          {tag2}
                        </span>
                      </div>
                      {c.market_trend && (
                        <div style={{ fontSize: '11px', color: '#166534', fontWeight: 600, marginTop: '4px' }}>
                          📈 {c.market_trend}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Why These Crops Callout Box */}
            <div className="why-crops-callout">
              <div className="callout-icon-col">
                <Lightbulb size={20} className="lightbulb-icon" />
              </div>
              <div className="callout-body">
                <strong>Why these crops?</strong>
                <p>{whyExplanation}</p>
                {aiSuggestionStatus.marketOutlook && (
                  <p style={{ marginTop: '8px', fontSize: '12px', color: '#166534', fontWeight: 600 }}>
                    💡 <strong>Market Outlook:</strong> {aiSuggestionStatus.marketOutlook}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ── MODULE 2: Already Growing a Crop? ── */}
        <div className="decision-panel panel-already-growing">
          <div className="panel-header">
            <div className="panel-title-wrap">
              <span className="panel-number-badge">2</span>
              <div>
                <h2>Already Growing a Crop?</h2>
                <p className="panel-subtitle">
                  Select the crop you want to grow and get complete guidance
                </p>
              </div>
            </div>
          </div>

          {/* Crop Search, Input & Selector */}
          <div className="already-growing-select-row" style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <div style={{ flex: 1, display: 'flex', gap: '8px' }}>
              <input
                type="text"
                className="crop-dropdown-big"
                value={selectedCrop}
                onChange={(e) => {
                  setSelectedCrop(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    fetchMarketRates(selectedCrop, selectedState);
                  }
                }}
                placeholder="Type any crop (e.g. Wheat, Sugarcane, Garlic, Tomato, Cotton)..."
                list="mandi-crops-datalist"
                style={{ flex: 1, fontWeight: 600 }}
              />
              <datalist id="mandi-crops-datalist">
                {CROP_CATALOG.map((cr) => (
                  <option key={cr} value={cr} />
                ))}
              </datalist>

              <button
                type="button"
                className="btn-forest-green"
                onClick={() => fetchMarketRates(selectedCrop, selectedState)}
                style={{ whiteSpace: 'nowrap', padding: '0 18px' }}
              >
                <Search size={16} />
                <span>Update</span>
              </button>
            </div>

            <button
              type="button"
              className="btn-forest-green"
              onClick={() => handleOpenGrowingGuide(selectedCrop, 'guide')}
            >
              <Leaf size={18} />
              <span>Full Growing Guide</span>
            </button>
          </div>

          {/* Quick Popular Crop Pills */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', margin: '12px 0 16px' }}>
            {['Wheat', 'Rice (Paddy)', 'Tomato', 'Chilli', 'Cotton', 'Onion', 'Potato', 'Maize', 'Groundnut', 'Sugarcane', 'Soybean', 'Garlic'].map((cr) => {
              const isSelected = selectedCrop.toLowerCase().includes(cr.toLowerCase().split(' ')[0]);
              return (
                <button
                  key={cr}
                  type="button"
                  onClick={() => {
                    setSelectedCrop(cr);
                    fetchMarketRates(cr, selectedState);
                  }}
                  style={{
                    border: isSelected ? '1.5px solid #15803d' : '1px solid #d1d5db',
                    background: isSelected ? '#dcfce7' : '#ffffff',
                    color: isSelected ? '#14532d' : '#475569',
                    borderRadius: '999px',
                    padding: '5px 12px',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {cr}
                </button>
              );
            })}
          </div>

          {/* Crop Photo & Checklist Grid */}
          <div className="crop-guide-preview-box">
            <div className="preview-top-row">
              <h3 className="preview-guide-title">
                Complete Guide for <span>{selectedCrop}</span>
              </h3>
              <div className="crop-preview-thumb">
                <img
                  key={selectedCrop}
                  src={activeCropPhoto}
                  alt={selectedCrop}
                  onError={(e) => {
                    const cropKey = resolveCropKey(selectedCrop);
                    e.currentTarget.src = `/assets/crops/${cropKey}_default.svg`;
                  }}
                />
              </div>
            </div>

            {/* Animated Mitra Farmer Mascot Advisory Callout */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                background: 'linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%)',
                border: '1.5px solid #86efac',
                borderRadius: '12px',
                padding: '10px 14px',
                margin: '10px 0 14px',
              }}
            >
              <div style={{ position: 'relative', flexShrink: 0 }}>
                <img
                  src={farmerMascot}
                  alt="Agri Mitra Mascot"
                  style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '50%',
                    objectFit: 'cover',
                    border: '2px solid #22c55e',
                    animation: 'amLeafFloat 4s ease-in-out infinite',
                  }}
                />
                <span
                  style={{
                    position: 'absolute',
                    bottom: '-1px',
                    right: '-1px',
                    width: '11px',
                    height: '11px',
                    borderRadius: '50%',
                    background: '#22c55e',
                    border: '2px solid #ffffff',
                  }}
                />
              </div>
              <div style={{ fontSize: '12.5px', color: '#166534', lineHeight: 1.45 }}>
                <strong>Mitra Farmer Advisor:</strong> Click any agronomic question below to get the direct, scientific ICAR answer specifically for <strong>{selectedCrop}</strong>!
              </div>
            </div>

            <div className="guide-topics-grid">
              <div className="guide-topic-item" onClick={() => handleOpenGrowingGuide(selectedCrop, 'soil_preparation')}>
                <span className="topic-emoji">🌱</span>
                <span>Soil preparation</span>
              </div>
              <div className="guide-topic-item" onClick={() => handleOpenGrowingGuide(selectedCrop, 'pest_disease_control')}>
                <span className="topic-emoji">🐛</span>
                <span>Pest & disease control</span>
              </div>
              <div className="guide-topic-item" onClick={() => handleOpenGrowingGuide(selectedCrop, 'seeds_varieties')}>
                <span className="topic-emoji">🌾</span>
                <span>Seeds/Varieties</span>
              </div>
              <div className="guide-topic-item" onClick={() => handleOpenGrowingGuide(selectedCrop, 'stages')}>
                <span className="topic-emoji">🌿</span>
                <span>Growth stages with images</span>
              </div>
              <div className="guide-topic-item" onClick={() => handleOpenGrowingGuide(selectedCrop, 'best_sowing_season')}>
                <span className="topic-emoji">📅</span>
                <span>Best sowing season</span>
              </div>
              <div className="guide-topic-item" onClick={() => handleOpenGrowingGuide(selectedCrop, 'expected_yield')}>
                <span className="topic-emoji">⚖️</span>
                <span>Expected yield</span>
              </div>
              <div className="guide-topic-item" onClick={() => handleOpenGrowingGuide(selectedCrop, 'fertilizer_schedule')}>
                <span className="topic-emoji">🧪</span>
                <span>Fertilizer & nutrients</span>
              </div>
              <div className="guide-topic-item" onClick={() => handleOpenGrowingGuide(selectedCrop, 'harvesting_tips')}>
                <span className="topic-emoji">✂️</span>
                <span>Harvesting tips</span>
              </div>
              <div className="guide-topic-item" onClick={() => handleOpenGrowingGuide(selectedCrop, 'irrigation_schedule')}>
                <span className="topic-emoji">💧</span>
                <span>Irrigation schedule</span>
              </div>
              <div className="guide-topic-item" onClick={() => handleOpenGrowingGuide(selectedCrop, 'price_trends')}>
                <span className="topic-emoji">📈</span>
                <span>Market price trends</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          BOTTOM 3-COLUMN SECTION:
          Section 3: Real-time Mandi Prices (38%)
          Section 4: Price Trend & Forecast (34%)
          Section 5: Nearby Mandis on Map (28%)
          ───────────────────────────────────────────────────────────── */}
      <section className="bottom-market-row" id="realtime-mandi-section">
        {/* ── MODULE 3: Real-time Mandi Prices ── */}
        <div className="decision-panel panel-mandi-table">
          <div className="panel-header-with-action">
            <div className="panel-title-wrap">
              <Store size={22} className="market-store-icon" />
              <div>
                <h2>3. Real-time Market Prices</h2>
                <p className="panel-subtitle">Check current market prices from nearby mandis</p>
              </div>
            </div>
            <button
              type="button"
              className="text-link-action"
              onClick={() => {
                const el = document.getElementById('price-trend-section');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              <span>View Price Trends</span>
              <ArrowRight size={14} />
            </button>
          </div>

          {/* Filter Bar */}
          <div className="mandi-filter-bar">
            <select
              value={selectedCrop}
              onChange={(e) => setSelectedCrop(e.target.value)}
              className="mandi-filter-select"
            >
              {CROP_CATALOG.map((cr) => (
                <option key={cr} value={cr}>
                  {cr}
                </option>
              ))}
            </select>

            <select
              value={selectedState}
              onChange={(e) => setSelectedState(e.target.value)}
              className="mandi-filter-select"
            >
              {STATES_LIST.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          {/* Table Container */}
          <div className="mandi-table-container">
            {loadingRates ? (
              <div className="table-loading-wrap">
                <Loading message="Fetching live mandi prices..." />
              </div>
            ) : ratesError ? (
              <div className="table-error-wrap">
                <AlertTriangle size={20} />
                <span>{ratesError}</span>
              </div>
            ) : (
              <>
                {marketRates?.mandis && marketRates.mandis.length > 0 && mandiAnalysis.bestProfitMandi && (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                      gap: '12px',
                      marginBottom: '14px',
                      padding: '12px 14px',
                      background: 'linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%)',
                      border: '1.5px solid #86efac',
                      borderRadius: '12px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '10px',
                          background: '#15803d',
                          color: '#ffffff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '18px',
                          flexShrink: 0,
                        }}
                      >
                        🏆
                      </div>
                      <div>
                        <div
                          style={{
                            fontSize: '10.5px',
                            textTransform: 'uppercase',
                            letterSpacing: '0.04em',
                            fontWeight: 800,
                            color: '#166534',
                          }}
                        >
                          Best Selling · Highest Profit
                        </div>
                        <div style={{ fontSize: '14.5px', fontWeight: 800, color: '#14532d' }}>
                          {mandiAnalysis.bestProfitMandi.name}
                        </div>
                        <div style={{ fontSize: '11.5px', color: '#15803d' }}>
                          Net Return: <strong>₹{mandiAnalysis.bestProfitMandi.netPerQuintal?.toLocaleString('en-IN')}/Q</strong> (after ₹{mandiAnalysis.bestProfitMandi.estTransportCost} transport)
                        </div>
                      </div>
                    </div>

                    {mandiAnalysis.nearestMandi && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div
                          style={{
                            width: '36px',
                            height: '36px',
                            borderRadius: '10px',
                            background: '#0284c7',
                            color: '#ffffff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '18px',
                            flexShrink: 0,
                          }}
                        >
                          📍
                        </div>
                        <div>
                          <div
                            style={{
                              fontSize: '10.5px',
                              textTransform: 'uppercase',
                              letterSpacing: '0.04em',
                              fontWeight: 800,
                              color: '#0369a1',
                            }}
                          >
                            Nearest Mandi · Lowest Transit
                          </div>
                          <div style={{ fontSize: '14.5px', fontWeight: 800, color: '#0c4a6e' }}>
                            {mandiAnalysis.nearestMandi.name}
                          </div>
                          <div style={{ fontSize: '11.5px', color: '#0369a1' }}>
                            Distance: <strong>{mandiAnalysis.nearestMandi.distance_km} km</strong> · Price: ₹{mandiAnalysis.nearestMandi.max_price?.toLocaleString('en-IN')}/Q
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <table className="mandi-data-table">
                  <thead>
                    <tr>
                      <th>Mandi Name</th>
                      <th>Min Price (₹/Quintal)</th>
                      <th>Max Price (₹/Quintal)</th>
                      <th>Last Updated</th>
                    </tr>
                  </thead>
                  <tbody>
                    {marketRates?.mandis && marketRates.mandis.length > 0 ? (
                      marketRates.mandis.map((m, idx) => {
                        const isBestProfit = mandiAnalysis.bestProfitMandi?.name === m.name;
                        const isNearest = mandiAnalysis.nearestMandi?.name === m.name;
                        return (
                          <tr key={m.name || idx}>
                            <td className="mandi-name-cell">
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                <strong>{m.name}</strong>
                                {isBestProfit && (
                                  <span
                                    style={{
                                      background: '#16a34a',
                                      color: '#ffffff',
                                      fontSize: '10px',
                                      fontWeight: 800,
                                      padding: '2px 8px',
                                      borderRadius: '999px',
                                    }}
                                  >
                                    🏆 Highest Profit
                                  </span>
                                )}
                                {isNearest && (
                                  <span
                                    style={{
                                      background: '#0284c7',
                                      color: '#ffffff',
                                      fontSize: '10px',
                                      fontWeight: 800,
                                      padding: '2px 8px',
                                      borderRadius: '999px',
                                    }}
                                  >
                                    📍 Nearest Mandi
                                  </span>
                                )}
                              </div>
                              <span className="mandi-dist-tag">{m.distance_km} km away</span>
                            </td>
                            <td className="price-min-cell">₹ {m.min_price?.toLocaleString('en-IN')}</td>
                            <td className="price-max-cell">₹ {m.max_price?.toLocaleString('en-IN')}</td>
                            <td className="time-cell">{m.last_updated}</td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={4} className="no-data-cell">
                          No mandi rate reports available for this filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </>
            )}
          </div>
        </div>

        {/* ── MODULE 4: Price Trend & Forecast ── */}
        <div className="decision-panel panel-price-trend" id="price-trend-section">
          <div className="panel-header">
            <div className="panel-title-wrap">
              <TrendingUp size={22} className="trend-chart-icon" />
              <div>
                <h2>4. Price Trend & Forecast</h2>
                <p className="panel-subtitle">Market price trend for last 7 days</p>
              </div>
            </div>
          </div>

          {/* Chart Legend */}
          <div className="chart-legend-row">
            <div className="legend-item">
              <span className="legend-dot dot-min" />
              <span>Min Price</span>
            </div>
            <div className="legend-item">
              <span className="legend-dot dot-max" />
              <span>Max Price</span>
            </div>
          </div>

          {/* SVG Trend Chart */}
          <div className="svg-chart-wrapper">
            {marketRates?.trend_7d && marketRates.trend_7d.length > 0 ? (
              <svg viewBox="0 0 380 200" className="trend-svg" preserveAspectRatio="none">
                {/* Horizontal Grid lines */}
                <line x1="40" y1="30" x2="360" y2="30" stroke="#e8ede4" strokeDasharray="3 3" />
                <line x1="40" y1="70" x2="360" y2="70" stroke="#e8ede4" strokeDasharray="3 3" />
                <line x1="40" y1="110" x2="360" y2="110" stroke="#e8ede4" strokeDasharray="3 3" />
                <line x1="40" y1="150" x2="360" y2="150" stroke="#e8ede4" strokeDasharray="3 3" />

                {/* Y-Axis Labels */}
                <text x="32" y="34" className="chart-axis-label" textAnchor="end">2,000</text>
                <text x="32" y="74" className="chart-axis-label" textAnchor="end">1,500</text>
                <text x="32" y="114" className="chart-axis-label" textAnchor="end">1,000</text>
                <text x="32" y="154" className="chart-axis-label" textAnchor="end">500</text>

                {/* Compute Points for 7 items */}
                {(() => {
                  const pts = marketRates.trend_7d;
                  const xStep = (360 - 45) / (pts.length - 1 || 1);
                  // Scale: 0 to 2200 maps to y = 170 down to y = 20
                  const scaleY = (v) => 170 - (Math.min(2200, Math.max(0, v)) / 2200) * 150;

                  const minPoints = pts.map((p, i) => `${45 + i * xStep},${scaleY(p.min_price)}`).join(' ');
                  const maxPoints = pts.map((p, i) => `${45 + i * xStep},${scaleY(p.max_price)}`).join(' ');

                  return (
                    <>
                      {/* Max Price Line (Coral Orange) */}
                      <polyline
                        fill="none"
                        stroke="#e76f51"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={maxPoints}
                      />
                      {/* Min Price Line (Forest Green) */}
                      <polyline
                        fill="none"
                        stroke="#2e6b45"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={minPoints}
                      />

                      {/* Circles on Points */}
                      {pts.map((p, i) => {
                        const cx = 45 + i * xStep;
                        const cyMax = scaleY(p.max_price);
                        const cyMin = scaleY(p.min_price);
                        return (
                          <g key={p.date}>
                            <circle cx={cx} cy={cyMax} r="4" fill="#e76f51" stroke="#fff" strokeWidth="1.5" />
                            <circle cx={cx} cy={cyMin} r="4" fill="#2e6b45" stroke="#fff" strokeWidth="1.5" />
                            <text x={cx} y="185" className="chart-date-label" textAnchor="middle">
                              {p.date}
                            </text>
                          </g>
                        );
                      })}
                    </>
                  );
                })()}
              </svg>
            ) : (
              <div className="chart-empty">Loading price trends...</div>
            )}
          </div>

          {/* Agri Mitra Agent Live Market Intelligence Advisory */}
          <div className="mandi-ai-advisory-card">
            <div className="advisory-card-header">
              <div className="advisory-title-row">
                <Sparkles size={16} className="sparkle-gold" />
                <span className="advisory-heading">Agri Mitra Agent Market Advisory</span>
              </div>
              <span
                className={`advisory-status-badge ${
                  aiMarketIntel?.status === 'live' ? 'badge-live' : 'badge-fallback'
                }`}
              >
                {aiMarketIntel?.status === 'live'
                  ? '✨ Live AI Sentiment'
                  : '⚠️ Agri Mitra Agent Offline (Historical)'}
              </span>
            </div>

            {loadingIntel ? (
              <div className="advisory-loading">
                <RefreshCw size={15} className="spin-icon" />
                <span>Consulting Agri Mitra Agent live price trends...</span>
              </div>
            ) : (
              <>
                {aiMarketIntel?.status !== 'live' && aiMarketIntel?.error_message && (
                  <div className="advisory-error-notice">
                    <AlertTriangle size={14} />
                    <span>{aiMarketIntel.error_message}</span>
                  </div>
                )}

                <div className="advisory-action-row">
                  <span
                    className={`advisory-pill ${
                      (aiMarketIntel?.advisory_badge || 'GRADUAL HARVEST')
                        .toLowerCase()
                        .replace(/\s+/g, '-') === 'sell-now'
                        ? 'pill-sell-now'
                        : (aiMarketIntel?.advisory_badge || '')
                            .toLowerCase()
                            .replace(/\s+/g, '-') === 'hold-produce'
                        ? 'pill-hold-produce'
                        : 'pill-gradual-harvest'
                    }`}
                  >
                    {aiMarketIntel?.advisory_badge || 'GRADUAL HARVEST'}
                  </span>
                  <span className="advisory-trend-pred">
                    {aiMarketIntel?.price_trend_prediction || 'Stable (±2%)'}
                  </span>
                </div>

                <p className="advisory-rationale">
                  {aiMarketIntel?.advisory_rationale ||
                    `Steady price trend expected for ${selectedCrop}. Consider staggered harvesting.`}
                </p>

                <div className="advisory-meta-grid">
                  <div className="advisory-meta-item">
                    <span className="meta-label">7-Day Projected Range</span>
                    <span className="meta-value">
                      {aiMarketIntel?.projected_range_7d || '₹1,300 - ₹1,550 / Q'}
                    </span>
                  </div>
                  <div className="advisory-meta-item">
                    <span className="meta-label">Best Selling Window</span>
                    <span className="meta-value">
                      {aiMarketIntel?.best_selling_window || 'Morning 08:30 - 11:30 AM'}
                    </span>
                  </div>
                </div>

                {aiMarketIntel?.quality_premium_tip && (
                  <div className="advisory-tip-box">
                    <Lightbulb size={14} />
                    <span>
                      <strong>Premium Tip:</strong> {aiMarketIntel.quality_premium_tip}
                    </span>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* ── MODULE 5: Nearby Mandis on Map ── */}
        <div className="decision-panel panel-nearby-map">
          <div className="panel-header">
            <div className="panel-title-wrap">
              <MapPin size={22} className="map-panel-icon" />
              <div>
                <h2>5. Nearby Mandis on Map</h2>
                <p className="panel-subtitle">Find nearest mandis and get directions</p>
              </div>
            </div>
          </div>

          {/* Stylized Visual Map Card */}
          <div className="map-view-card">
            {/* Map Background SVG with Roads & Topography */}
            <svg viewBox="0 0 320 200" className="map-vector-bg">
              <rect width="320" height="200" fill="#e5f0dc" />
              {/* Regional Terrain & Waterway paths */}
              <path d="M 0,90 Q 90,60 160,110 T 320,130" fill="none" stroke="#d2e3c3" strokeWidth="16" />
              <path d="M 40,200 Q 120,120 180,90 T 290,0" fill="none" stroke="#fffaed" strokeWidth="8" />
              <path d="M 0,40 Q 140,80 200,140 T 320,170" fill="none" stroke="#fff" strokeWidth="6" />
              <path d="M 120,0 L 160,200" fill="none" stroke="#fff9e6" strokeWidth="5" />
            </svg>

            {/* Geographical Markers */}
            <div className="map-markers-layer">
              {/* Center City Pin */}
              <div className="map-center-pin" style={{ left: '52%', top: '56%' }}>
                <span className="pulsing-radar" />
                <MapPin size={22} className="center-pin-icon" />
                <span className="center-pin-label">{locationName.split(',')[0]}</span>
              </div>

              {/* Nelamangala Marker */}
              <div className="mandi-map-pin pin-nelamangala" style={{ left: '16%', top: '28%' }}>
                <div className="mandi-pin-bubble">
                  <span className="pin-title">Nelamangala Mandi</span>
                  <span className="pin-price">
                    ₹{marketRates?.mandis?.[1]?.max_price?.toLocaleString('en-IN') || '1,450'}
                  </span>
                </div>
              </div>

              {/* Chintamani Marker */}
              <div className="mandi-map-pin pin-chintamani" style={{ left: '72%', top: '22%' }}>
                <div className="mandi-pin-bubble">
                  <span className="pin-title">Chintamani Mandi</span>
                  <span className="pin-price">
                    ₹{marketRates?.mandis?.[2]?.max_price?.toLocaleString('en-IN') || '1,500'}
                  </span>
                </div>
              </div>

              {/* Mysuru Marker */}
              <div className="mandi-map-pin pin-mysuru" style={{ left: '12%', top: '74%' }}>
                <div className="mandi-pin-bubble">
                  <span className="pin-title">Mysuru Mandi</span>
                  <span className="pin-price">
                    ₹{marketRates?.mandis?.[3]?.max_price?.toLocaleString('en-IN') || '1,300'}
                  </span>
                </div>
              </div>

              {/* K.R. Market Marker */}
              <div className="mandi-map-pin pin-krmarket" style={{ left: '70%', top: '68%' }}>
                <div className="mandi-pin-bubble highlight-best">
                  <span className="pin-title">K.R. Market</span>
                  <span className="pin-price">
                    ₹{marketRates?.mandis?.[0]?.max_price?.toLocaleString('en-IN') || '1,600'}
                  </span>
                </div>
              </div>
            </div>

            {/* Google Maps External Action Button */}
            <div className="map-action-footer">
              <a
                href={`https://www.google.com/maps/search/APMC+Mandi+near+${encodeURIComponent(locationName)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-google-maps"
              >
                <Compass size={16} />
                <span>View on Google Maps</span>
                <ExternalLink size={14} />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          COMPREHENSIVE AGRI MITRA AGENT GROWING GUIDE MODAL
          ───────────────────────────────────────────────────────────── */}
      {showGuideModal && (
        <div className="modal-backdrop-overlay" onClick={() => setShowGuideModal(false)}>
          <div className="modal-content-container" onClick={(e) => e.stopPropagation()}>
            {/* Modal Header */}
            <div className="modal-top-header">
              <div className="modal-header-left">
                <img
                  key={selectedCrop}
                  src={activeCropPhoto}
                  alt={selectedCrop}
                  className="modal-crop-avatar"
                  onError={(e) => {
                    const cropKey = resolveCropKey(selectedCrop);
                    e.currentTarget.src = `/assets/crops/${cropKey}_default.svg`;
                  }}
                />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <h2 className="modal-crop-title" style={{ margin: 0 }}>
                      Complete Agronomic Growing Guide: <span>{selectedCrop}</span>
                    </h2>
                    <span
                      className={`modal-ai-status-pill ${
                        growingGuide?.is_ai_generated ? 'status-live' : 'status-fallback'
                      }`}
                    >
                      {growingGuide?.is_ai_generated
                        ? '✨ Live Agri Mitra Agent Guide'
                        : '⚠️ Agri Mitra Agent Offline (Baseline Package)'}
                    </span>
                  </div>
                  <p className="modal-crop-subtitle">
                    Personalized for {locationName} · {soilType} · {areaAcres} Acre(s)
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setShowGuideModal(false)}
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Tab Navigation */}
            <div className="modal-tabs-bar">
              <button
                type="button"
                className={`modal-tab ${activeGuideTab === 'guide' ? 'active' : ''}`}
                onClick={() => setActiveGuideTab('guide')}
              >
                <Leaf size={16} />
                <span>Agronomic Guide</span>
              </button>
              <button
                type="button"
                className={`modal-tab ${activeGuideTab === 'stages' ? 'active' : ''}`}
                onClick={() => setActiveGuideTab('stages')}
              >
                <Layers size={16} />
                <span>Growth Stages Timeline</span>
              </button>
              <button
                type="button"
                className={`modal-tab ${activeGuideTab === 'profit' ? 'active' : ''}`}
                onClick={() => setActiveGuideTab('profit')}
              >
                <DollarSign size={16} />
                <span>Profit Calculator</span>
              </button>
              <button
                type="button"
                className={`modal-tab ${activeGuideTab === 'selling' ? 'active' : ''}`}
                onClick={() => setActiveGuideTab('selling')}
              >
                <Store size={16} />
                <span>Mandi Selling Intelligence</span>
              </button>
            </div>

            {/* Modal Body Content */}
            <div className="modal-body-scrollable">
              {loadingGuide ? (
                <div className="guide-loading-box">
                  <RefreshCw size={28} className="spin-icon" />
                  <h3>Consulting Agri Mitra Agent Agricultural Knowledge Base...</h3>
                  <p>Generating personalized agronomic recommendations for {selectedCrop} in your soil.</p>
                </div>
              ) : (
                <>
                  {/* Alert banner when offline/baseline fallback is used */}
                  {!growingGuide?.is_ai_generated && (
                    <div className="modal-ai-offline-notice">
                      <AlertTriangle size={16} />
                      <span>
                        <strong>Agri Mitra Agent Unavailable:</strong> {growingGuide?.error_message || 'Agri Mitra Agent is temporarily unreachable. Displaying verified ICAR agronomic baseline package.'}
                      </span>
                    </div>
                  )}

                  {/* TAB 1: Agronomic Guide */}
                  {activeGuideTab === 'guide' && (
                    <div className="tab-pane-guide">
                      {/* Overview Box */}
                      <div className="guide-overview-card">
                        <Info size={20} className="info-icon" />
                        <div>
                          <strong>Agro-Climatic Overview for {selectedCrop}</strong>
                          <p>
                            {growingGuide?.overview ||
                              `Growing ${selectedCrop} in ${soilType} offers high commercial potential with balanced nutrition and proper crop protection.`}
                          </p>
                        </div>
                      </div>

                      {/* Focused Agronomic Answer Banner when a question was clicked */}
                      {highlightTopic && highlightTopic !== 'all' && highlightTopic !== 'guide' && (
                        <div
                          className="focused-topic-banner"
                          style={{
                            background: 'linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%)',
                            border: '2px solid #16a34a',
                            borderRadius: '14px',
                            padding: '16px 20px',
                            marginBottom: '18px',
                            boxShadow: '0 6px 20px rgba(22, 163, 74, 0.15)',
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              marginBottom: '10px',
                              flexWrap: 'wrap',
                              gap: '8px',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span style={{ fontSize: '22px' }}>🎯</span>
                              <div>
                                <span
                                  style={{
                                    fontSize: '11px',
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.05em',
                                    fontWeight: 800,
                                    color: '#15803d',
                                  }}
                                >
                                  Direct Question Answer
                                </span>
                                <h4 style={{ margin: 0, fontSize: '15.5px', color: '#14532d', fontWeight: 800 }}>
                                  {selectedCrop}: {getTopicTitle(highlightTopic)}
                                </h4>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setHighlightTopic('all')}
                              style={{
                                background: '#ffffff',
                                color: '#15803d',
                                border: '1.5px solid #86efac',
                                padding: '4px 12px',
                                borderRadius: '999px',
                                fontSize: '11.5px',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              Show All Topics ✕
                            </button>
                          </div>
                          <ul style={{ margin: 0, paddingLeft: '22px', color: '#166534', fontSize: '14px', lineHeight: 1.6 }}>
                            {getTopicContent(highlightTopic, growingGuide, selectedCrop).map((pt, i) => (
                              <li key={i} style={{ marginBottom: '6px' }}>
                                <strong>{pt}</strong>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Quick Topic Filter Selector */}
                      <div
                        style={{
                          display: 'flex',
                          gap: '8px',
                          overflowX: 'auto',
                          paddingBottom: '10px',
                          marginBottom: '16px',
                        }}
                      >
                        {[
                          { id: 'all', label: 'All Topics', icon: '📋' },
                          { id: 'soil_preparation', label: 'Soil Preparation', icon: '🌱' },
                          { id: 'pest_disease_control', label: 'Pest & Disease Control', icon: '🐛' },
                          { id: 'seeds_varieties', label: 'Seeds & Varieties', icon: '🌾' },
                          { id: 'best_sowing_season', label: 'Sowing Season', icon: '📅' },
                          { id: 'fertilizer_schedule', label: 'Fertilizer Schedule', icon: '🧪' },
                          { id: 'irrigation_schedule', label: 'Water Management', icon: '💧' },
                          { id: 'harvesting_tips', label: 'Harvesting Tips', icon: '✂️' },
                        ].map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setHighlightTopic(t.id)}
                            style={{
                              padding: '6px 12px',
                              borderRadius: '999px',
                              border: highlightTopic === t.id ? '1.5px solid #16a34a' : '1px solid #d1d5db',
                              background: highlightTopic === t.id ? '#dcfce7' : '#ffffff',
                              color: highlightTopic === t.id ? '#15803d' : '#4b5563',
                              fontWeight: highlightTopic === t.id ? 700 : 500,
                              fontSize: '12px',
                              cursor: 'pointer',
                              whiteSpace: 'nowrap',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                            }}
                          >
                            <span>{t.icon}</span>
                            <span>{t.label}</span>
                          </button>
                        ))}
                      </div>

                      <div className="guide-sections-grid">
                        {/* 1. Soil Preparation */}
                        {(highlightTopic === 'all' || highlightTopic === 'soil_preparation') && (
                          <div
                            className="guide-section-card"
                            style={
                              highlightTopic === 'soil_preparation'
                                ? {
                                    border: '2px solid #16a34a',
                                    boxShadow: '0 0 0 3px rgba(34,197,94,0.25)',
                                    background: '#f0fdf4',
                                  }
                                : {}
                            }
                          >
                            <div className="sec-title-row">
                              <span className="sec-emoji">🌱</span>
                              <h4>Soil Preparation & Tilth</h4>
                              {highlightTopic === 'soil_preparation' && (
                                <span style={{ marginLeft: 'auto', fontSize: '10.5px', background: '#16a34a', color: '#fff', padding: '2px 8px', borderRadius: '999px', fontWeight: 700 }}>
                                  🎯 Active Focus
                                </span>
                              )}
                            </div>
                            <ul>
                              {getTopicContent('soil_preparation', growingGuide, selectedCrop).map((pt, i) => (
                                <li key={i}>{pt}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* 2. Seeds & Varieties */}
                        {(highlightTopic === 'all' || highlightTopic === 'seeds_varieties') && (
                          <div
                            className="guide-section-card"
                            style={
                              highlightTopic === 'seeds_varieties'
                                ? {
                                    border: '2px solid #16a34a',
                                    boxShadow: '0 0 0 3px rgba(34,197,94,0.25)',
                                    background: '#f0fdf4',
                                  }
                                : {}
                            }
                          >
                            <div className="sec-title-row">
                              <span className="sec-emoji">🌾</span>
                              <h4>High-Yield Varieties & Seed Treatment</h4>
                              {highlightTopic === 'seeds_varieties' && (
                                <span style={{ marginLeft: 'auto', fontSize: '10.5px', background: '#16a34a', color: '#fff', padding: '2px 8px', borderRadius: '999px', fontWeight: 700 }}>
                                  🎯 Active Focus
                                </span>
                              )}
                            </div>
                            <ul>
                              {getTopicContent('seeds_varieties', growingGuide, selectedCrop).map((pt, i) => (
                                <li key={i}>{pt}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* 3. Sowing Season & Climate */}
                        {(highlightTopic === 'all' || highlightTopic === 'best_sowing_season') && (
                          <div
                            className="guide-section-card"
                            style={
                              highlightTopic === 'best_sowing_season'
                                ? {
                                    border: '2px solid #16a34a',
                                    boxShadow: '0 0 0 3px rgba(34,197,94,0.25)',
                                    background: '#f0fdf4',
                                  }
                                : {}
                            }
                          >
                            <div className="sec-title-row">
                              <span className="sec-emoji">📅</span>
                              <h4>Optimal Sowing Window & Crop Duration</h4>
                              {highlightTopic === 'best_sowing_season' && (
                                <span style={{ marginLeft: 'auto', fontSize: '10.5px', background: '#16a34a', color: '#fff', padding: '2px 8px', borderRadius: '999px', fontWeight: 700 }}>
                                  🎯 Active Focus
                                </span>
                              )}
                            </div>
                            <ul>
                              {getTopicContent('best_sowing_season', growingGuide, selectedCrop).map((pt, i) => (
                                <li key={i}>{pt}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* 4. Fertilizer Schedule */}
                        {(highlightTopic === 'all' || highlightTopic === 'fertilizer_schedule') && (
                          <div
                            className="guide-section-card"
                            style={
                              highlightTopic === 'fertilizer_schedule'
                                ? {
                                    border: '2px solid #16a34a',
                                    boxShadow: '0 0 0 3px rgba(34,197,94,0.25)',
                                    background: '#f0fdf4',
                                  }
                                : {}
                            }
                          >
                            <div className="sec-title-row">
                              <span className="sec-emoji">🧪</span>
                              <h4>Balanced Fertilizer & Nutrient Management</h4>
                              {highlightTopic === 'fertilizer_schedule' && (
                                <span style={{ marginLeft: 'auto', fontSize: '10.5px', background: '#16a34a', color: '#fff', padding: '2px 8px', borderRadius: '999px', fontWeight: 700 }}>
                                  🎯 Active Focus
                                </span>
                              )}
                            </div>
                            <ul>
                              {getTopicContent('fertilizer_schedule', growingGuide, selectedCrop).map((pt, i) => (
                                <li key={i}>{pt}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* 5. Irrigation Schedule */}
                        {(highlightTopic === 'all' || highlightTopic === 'irrigation_schedule') && (
                          <div
                            className="guide-section-card"
                            style={
                              highlightTopic === 'irrigation_schedule'
                                ? {
                                    border: '2px solid #16a34a',
                                    boxShadow: '0 0 0 3px rgba(34,197,94,0.25)',
                                    background: '#f0fdf4',
                                  }
                                : {}
                            }
                          >
                            <div className="sec-title-row">
                              <span className="sec-emoji">💧</span>
                              <h4>Water Management & Irrigation</h4>
                              {highlightTopic === 'irrigation_schedule' && (
                                <span style={{ marginLeft: 'auto', fontSize: '10.5px', background: '#16a34a', color: '#fff', padding: '2px 8px', borderRadius: '999px', fontWeight: 700 }}>
                                  🎯 Active Focus
                                </span>
                              )}
                            </div>
                            <ul>
                              {getTopicContent('irrigation_schedule', growingGuide, selectedCrop).map((pt, i) => (
                                <li key={i}>{pt}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* 6. Pest & Disease Prevention */}
                        {(highlightTopic === 'all' || highlightTopic === 'pest_disease_control') && (
                          <div
                            className="guide-section-card full-width"
                            style={
                              highlightTopic === 'pest_disease_control'
                                ? {
                                    border: '2px solid #16a34a',
                                    boxShadow: '0 0 0 3px rgba(34,197,94,0.25)',
                                    background: '#f0fdf4',
                                  }
                                : {}
                            }
                          >
                            <div className="sec-title-row">
                              <span className="sec-emoji">🐛</span>
                              <h4>Pest & Disease Prevention Protocol</h4>
                              {highlightTopic === 'pest_disease_control' && (
                                <span style={{ marginLeft: 'auto', fontSize: '10.5px', background: '#16a34a', color: '#fff', padding: '2px 8px', borderRadius: '999px', fontWeight: 700 }}>
                                  🎯 Active Focus
                                </span>
                              )}
                            </div>
                            <ul>
                              {getTopicContent('pest_disease_control', growingGuide, selectedCrop).map((pt, i) => (
                                <li key={i}>{pt}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* 7. Harvesting & Post-Harvest Handling */}
                        {(highlightTopic === 'all' || highlightTopic === 'harvesting_tips') && (
                          <div
                            className="guide-section-card full-width"
                            style={
                              highlightTopic === 'harvesting_tips'
                                ? {
                                    border: '2px solid #16a34a',
                                    boxShadow: '0 0 0 3px rgba(34,197,94,0.25)',
                                    background: '#f0fdf4',
                                  }
                                : {}
                            }
                          >
                            <div className="sec-title-row">
                              <span className="sec-emoji">✂️</span>
                              <h4>Harvesting Protocol & Post-Harvest Value Addition</h4>
                              {highlightTopic === 'harvesting_tips' && (
                                <span style={{ marginLeft: 'auto', fontSize: '10.5px', background: '#16a34a', color: '#fff', padding: '2px 8px', borderRadius: '999px', fontWeight: 700 }}>
                                  🎯 Active Focus
                                </span>
                              )}
                            </div>
                            <ul>
                              {getTopicContent('harvesting_tips', growingGuide, selectedCrop).map((pt, i) => (
                                <li key={i}>{pt}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* TAB 2: Growth Stages Timeline */}
                  {activeGuideTab === 'stages' && (
                    <div className="tab-pane-stages">
                      <p className="stages-intro">
                        Track your crop's biological journey from nursery to harvest. Mark tasks as completed as you progress:
                      </p>

                      <div className="timeline-stages-wrapper">
                        {(growingGuide?.growth_stages || [
                          { stage: 'Nursery & Sowing', days: 'Days 1-25', task: 'Raise sturdy seedlings in pro-trays with coco-peat; treat seeds with bio-fungicide.' },
                          { stage: 'Vegetative Growth & Trellising', days: 'Days 26-55', task: 'Transplant to main field; install bamboo stakes or trellis wires; apply first weeding.' },
                          { stage: 'Flowering & Fruit Setting', days: 'Days 56-85', task: 'Maintain consistent soil moisture; spray Boron (1g/L) for higher flower retention.' },
                          { stage: 'Maturity & Harvesting', days: 'Days 86-120', task: 'Pick fruits at breaker stage in early morning; grade by size for premium APMC mandi rates.' },
                        ]).map((stg, idx) => {
                          const isDone = completedStages.has(idx);
                          return (
                            <div key={stg.stage} className={`stage-step-card ${isDone ? 'completed-step' : ''}`}>
                              <div className="step-badge-col">
                                <span className="step-num">{idx + 1}</span>
                                <div className="step-connecting-line" />
                              </div>
                              <div className="step-main-card">
                                <div className="step-top-line">
                                  <div className="step-names">
                                    <h4>{stg.stage}</h4>
                                    <span className="step-days-pill">{stg.days}</span>
                                  </div>
                                  <button
                                    type="button"
                                    className={`btn-stage-check ${isDone ? 'checked' : ''}`}
                                    onClick={() => toggleStageCompleted(idx)}
                                  >
                                    <CheckCircle2 size={16} />
                                    <span>{isDone ? 'Completed' : 'Mark Done'}</span>
                                  </button>
                                </div>
                                <p className="step-task-desc">{stg.task}</p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* TAB 3: Interactive Profit Calculator */}
                  {activeGuideTab === 'profit' && (
                    <div className="tab-pane-profit">
                      <div className="profit-inputs-card">
                        <h3>Input Assumptions for {selectedCrop}</h3>
                        <p className="sub-p">Customize figures based on your field's exact conditions</p>

                        <div className="calc-fields-grid">
                          <div className="calc-field">
                            <label>Land Area (Acres)</label>
                            <input
                              type="number"
                              min="0.25"
                              step="0.25"
                              value={calcInputs.area}
                              onChange={(e) =>
                                setCalcInputs({ ...calcInputs, area: parseFloat(e.target.value) || 1 })
                              }
                            />
                          </div>

                          <div className="calc-field">
                            <label>Expected Yield (Quintals/Acre)</label>
                            <input
                              type="number"
                              value={calcInputs.yieldQ}
                              onChange={(e) =>
                                setCalcInputs({ ...calcInputs, yieldQ: parseFloat(e.target.value) || 0 })
                              }
                            />
                          </div>

                          <div className="calc-field">
                            <label>Selling Price (₹ / Quintal)</label>
                            <input
                              type="number"
                              value={calcInputs.priceQ}
                              onChange={(e) =>
                                setCalcInputs({ ...calcInputs, priceQ: parseFloat(e.target.value) || 0 })
                              }
                            />
                          </div>

                          <div className="calc-field">
                            <label>Seeds / Seedlings (₹/Acre)</label>
                            <input
                              type="number"
                              value={calcInputs.seeds}
                              onChange={(e) =>
                                setCalcInputs({ ...calcInputs, seeds: parseFloat(e.target.value) || 0 })
                              }
                            />
                          </div>

                          <div className="calc-field">
                            <label>Fertilizers & Nutrients (₹/Acre)</label>
                            <input
                              type="number"
                              value={calcInputs.fertilizer}
                              onChange={(e) =>
                                setCalcInputs({ ...calcInputs, fertilizer: parseFloat(e.target.value) || 0 })
                              }
                            />
                          </div>

                          <div className="calc-field">
                            <label>Labor & Weeding (₹/Acre)</label>
                            <input
                              type="number"
                              value={calcInputs.labor}
                              onChange={(e) =>
                                setCalcInputs({ ...calcInputs, labor: parseFloat(e.target.value) || 0 })
                              }
                            />
                          </div>

                          <div className="calc-field">
                            <label>Irrigation & Electricity (₹/Acre)</label>
                            <input
                              type="number"
                              value={calcInputs.irrigation}
                              onChange={(e) =>
                                setCalcInputs({ ...calcInputs, irrigation: parseFloat(e.target.value) || 0 })
                              }
                            />
                          </div>

                          <div className="calc-field">
                            <label>Harvest & Transport (₹/Acre)</label>
                            <input
                              type="number"
                              value={calcInputs.transport}
                              onChange={(e) =>
                                setCalcInputs({ ...calcInputs, transport: parseFloat(e.target.value) || 0 })
                              }
                            />
                          </div>
                        </div>
                      </div>

                      {/* Economics Summary Cards */}
                      <div className="profit-results-grid">
                        <div className="econ-stat-card">
                          <span className="econ-stat-label">Total Expected Revenue</span>
                          <strong className="econ-stat-val text-green">
                            ₹ {profitCalculations.baseRevenue.toLocaleString('en-IN')}
                          </strong>
                          <span className="econ-stat-sub">From {calcInputs.yieldQ * calcInputs.area} Quintals</span>
                        </div>

                        <div className="econ-stat-card">
                          <span className="econ-stat-label">Total Cultivation Cost</span>
                          <strong className="econ-stat-val text-coral">
                            ₹ {profitCalculations.totalExpenses.toLocaleString('en-IN')}
                          </strong>
                          <span className="econ-stat-sub">Across {calcInputs.area} Acre(s)</span>
                        </div>

                        <div className="econ-stat-card highlight-profit">
                          <span className="econ-stat-label">Estimated Net Profit</span>
                          <strong className="econ-stat-val text-forest">
                            ₹ {profitCalculations.baseNet.toLocaleString('en-IN')}
                          </strong>
                          <span className="econ-stat-sub">Profit Margin: {profitCalculations.margin}%</span>
                        </div>
                      </div>

                      {/* 3-Scenario Comparison */}
                      <div className="scenarios-comparison-card">
                        <h4>Multi-Scenario Sensitivity Analysis</h4>
                        <div className="scenarios-bars">
                          <div className="scenario-item">
                            <div className="scenario-meta">
                              <span>Conservative (80% Yield / Market Slump)</span>
                              <strong>₹ {Math.round(profitCalculations.conservativeNet).toLocaleString('en-IN')}</strong>
                            </div>
                            <div className="scenario-track">
                              <div className="scenario-fill fill-amber" style={{ width: '60%' }} />
                            </div>
                          </div>

                          <div className="scenario-item">
                            <div className="scenario-meta">
                              <span>Moderate (100% Target Plan)</span>
                              <strong>₹ {Math.round(profitCalculations.baseNet).toLocaleString('en-IN')}</strong>
                            </div>
                            <div className="scenario-track">
                              <div className="scenario-fill fill-green" style={{ width: '85%' }} />
                            </div>
                          </div>

                          <div className="scenario-item">
                            <div className="scenario-meta">
                              <span>Optimistic (120% Premium Grade + Peak Price)</span>
                              <strong>₹ {Math.round(profitCalculations.optimisticNet).toLocaleString('en-IN')}</strong>
                            </div>
                            <div className="scenario-track">
                              <div className="scenario-fill fill-forest" style={{ width: '100%' }} />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 4: Mandi Selling Intelligence */}
                  {activeGuideTab === 'selling' && (
                    <div className="tab-pane-selling">
                      <div className="selling-intro-box">
                        <Store size={22} className="store-icon" />
                        <div>
                          <strong>Nearby Mandi Realization Comparison</strong>
                          <p>
                            Factoring in transport fuel costs (₹15/km per vehicle load), here is which market yields the highest in-hand profit for {selectedCrop}:
                          </p>
                        </div>
                      </div>

                      {/* Mandi Profit vs Distance Comparative Callout */}
                      {mandiAnalysis.bestProfitMandi && (
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                            gap: '12px',
                            marginBottom: '16px',
                          }}
                        >
                          <div
                            style={{
                              background: '#f0fdf4',
                              border: '1.5px solid #86efac',
                              borderRadius: '12px',
                              padding: '12px 14px',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#166534', fontWeight: 800, fontSize: '12px' }}>
                              <span>🏆</span> Best Selling · Highest Net Profit
                            </div>
                            <div style={{ fontSize: '15px', fontWeight: 800, color: '#14532d', marginTop: '4px' }}>
                              {mandiAnalysis.bestProfitMandi.name}
                            </div>
                            <div style={{ fontSize: '12px', color: '#15803d', marginTop: '2px' }}>
                              Net Return: <strong>₹{mandiAnalysis.bestProfitMandi.netPerQuintal?.toLocaleString('en-IN')}/Q</strong> (after ₹{mandiAnalysis.bestProfitMandi.estTransportCost} transport)
                            </div>
                          </div>

                          {mandiAnalysis.nearestMandi && (
                            <div
                              style={{
                                background: '#f0f9ff',
                                border: '1.5px solid #7dd3fc',
                                borderRadius: '12px',
                                padding: '12px 14px',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#0369a1', fontWeight: 800, fontSize: '12px' }}>
                                <span>📍</span> Nearest Mandi · Lowest Transit
                              </div>
                              <div style={{ fontSize: '15px', fontWeight: 800, color: '#0c4a6e', marginTop: '4px' }}>
                                {mandiAnalysis.nearestMandi.name}
                              </div>
                              <div style={{ fontSize: '12px', color: '#0369a1', marginTop: '2px' }}>
                                Distance: <strong>{mandiAnalysis.nearestMandi.distance_km} km</strong> · Price: ₹{mandiAnalysis.nearestMandi.max_price?.toLocaleString('en-IN')}/Q
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {aiMarketIntel && (
                        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '12px', padding: '12px 14px', marginBottom: '16px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                            <strong style={{ color: '#166534', fontSize: '13px' }}>
                              ✨ Agri Mitra Agent Market Strategy & Selling Window:
                            </strong>
                            <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#15803d', background: '#dcfce7', padding: '2px 8px', borderRadius: '999px' }}>
                              {aiMarketIntel.best_selling_window || 'Peak morning auctions'}
                            </span>
                          </div>
                          <p style={{ margin: 0, fontSize: '12.5px', color: '#1f2937', lineHeight: 1.45 }}>
                            {aiMarketIntel.advisory_rationale}
                          </p>
                        </div>
                      )}

                      <div className="selling-mandis-list">
                        {(marketRates?.mandis || []).map((m, i) => {
                          const estTransportCost = (m.distance_km || 20) * 15;
                          const netPerQuintal = m.max_price - Math.round(estTransportCost / 10);
                          const isBestProfit = mandiAnalysis.bestProfitMandi?.name === m.name;
                          const isNearest = mandiAnalysis.nearestMandi?.name === m.name;

                          return (
                            <div key={m.name} className={`mandi-selling-card ${isBestProfit ? 'top-earner' : ''}`}>
                              <div className="mandi-sell-meta">
                                <div>
                                  <h4 className="mandi-sell-name">{m.name}</h4>
                                  <span className="mandi-sell-dist">
                                    {m.distance_km} km away · {m.district}
                                  </span>
                                </div>
                                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                  {isBestProfit && <span className="best-price-pill">🏆 Highest Profit Mandi</span>}
                                  {isNearest && (
                                    <span
                                      style={{
                                        background: '#0284c7',
                                        color: '#ffffff',
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        padding: '3px 9px',
                                        borderRadius: '999px',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                      }}
                                    >
                                      📍 Nearest Mandi
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="mandi-sell-nums">
                                <div className="sell-num-item">
                                  <span>Market Price</span>
                                  <strong>₹ {m.max_price} / Q</strong>
                                </div>
                                <div className="sell-num-item">
                                  <span>Est. Transport</span>
                                  <span className="text-coral">- ₹ {estTransportCost}</span>
                                </div>
                                <div className="sell-num-item">
                                  <span>Net in-Hand Value</span>
                                  <strong className="text-green">₹ {netPerQuintal} / Q</strong>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          LOCATION CHANGE MODAL
          ───────────────────────────────────────────────────────────── */}
      {showLocationModal && (
        <div className="modal-backdrop-overlay" onClick={() => setShowLocationModal(false)}>
          <div className="location-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-top-header">
              <h3>Select Farm or Custom Location</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setShowLocationModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="location-modal-body">
              {farms.length > 0 && (
                <div className="saved-farms-list">
                  <label>Your Registered Farms:</label>
                  {farms.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className={`saved-farm-btn ${selectedFarmId === String(f.id) ? 'active' : ''}`}
                      onClick={() => {
                        setSelectedFarmId(String(f.id));
                        const name = `${f.district || f.farm_name || 'Bengaluru'}, ${f.state || 'Karnataka'}`;
                        setLocationName(name);
                        if (f.soil_type) setSoilType(f.soil_type);
                        if (f.area_acres) setAreaAcres(Number(f.area_acres) || 1);
                        setShowLocationModal(false);
                      }}
                    >
                      <MapPin size={16} />
                      <div className="farm-btn-info">
                        <strong>{f.farm_name}</strong>
                        <span>{f.district || 'District'}, {f.state || 'State'} · {f.area_acres || 1} acres</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              <div className="custom-location-form">
                <label htmlFor="custom-loc-input">Or enter a city / district:</label>
                <input
                  id="custom-loc-input"
                  type="text"
                  value={customLocationInput}
                  onChange={(e) => setCustomLocationInput(e.target.value)}
                  placeholder="e.g. Mysuru, Karnataka"
                />
                <button
                  type="button"
                  className="btn-primary-green"
                  onClick={() => {
                    if (customLocationInput.trim()) {
                      setLocationName(customLocationInput.trim());
                    }
                    setShowLocationModal(false);
                  }}
                >
                  Apply Location
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}