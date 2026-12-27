import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Calendar as CalendarIcon,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Image as ImageIcon,
  Layers,
  Leaf,
  Menu,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Sprout,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import api from '../../services/api';
import { useFarm } from '../../context/FarmContext';
import './AiAnalysis.css';

// Safe Lightweight Markdown Parser Component
function SafeMarkdown({ content }) {
  if (!content) return null;
  const lines = content.split('\n');
  const elements = [];
  let listItems = [];

  const flushList = (key) => {
    if (listItems.length > 0) {
      elements.push(
        <ul key={`ul-${key}`} style={{ margin: '6px 0 12px 18px', padding: 0 }}>
          {listItems.map((item, idx) => (
            <li key={idx} style={{ marginBottom: '4px' }}>
              {renderInline(item)}
            </li>
          ))}
        </ul>
      );
      listItems = [];
    }
  };

  const renderInline = (text) => {
    // Parse bold **text**
    const parts = text.split(/(\*\*.*?\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={i}>{part.slice(2, -2)}</strong>;
      }
      return part;
    });
  };

  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed) {
      flushList(index);
      return;
    }

    if (trimmed.startsWith('### ')) {
      flushList(index);
      elements.push(
        <h3 key={index} style={{ fontSize: '15px', fontWeight: 800, color: 'var(--ai-forest)', margin: '14px 0 6px' }}>
          {renderInline(trimmed.slice(4))}
        </h3>
      );
    } else if (trimmed.startsWith('## ')) {
      flushList(index);
      elements.push(
        <h2 key={index} style={{ fontSize: '16px', fontWeight: 800, color: 'var(--ai-forest)', margin: '16px 0 8px' }}>
          {renderInline(trimmed.slice(3))}
        </h2>
      );
    } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      listItems.push(trimmed.slice(2));
    } else if (/^\d+\.\s/.test(trimmed)) {
      flushList(index);
      elements.push(
        <div key={index} style={{ display: 'flex', gap: '6px', margin: '4px 0' }}>
          <strong>{trimmed.match(/^\d+\./)[0]}</strong>
          <span>{renderInline(trimmed.replace(/^\d+\.\s*/, ''))}</span>
        </div>
      );
    } else {
      flushList(index);
      elements.push(
        <p key={index} style={{ margin: '0 0 10px 0' }}>
          {renderInline(trimmed)}
        </p>
      );
    }
  });

  flushList('final');
  return <div className="markdown-body">{elements}</div>;
}

export default function AiAnalysis() {
  const { availableFarms, activeFarm, setActiveFarm } = useFarm();

  // ── Conversation & Threads State ────────────────────────────────────
  const [threads, setThreads] = useState([]);
  const [activeThreadId, setActiveThreadId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sidebarTab, setSidebarTab] = useState('chats'); // 'chats' | 'bookmarks' | 'photos'
  const [savedAdviceList, setSavedAdviceList] = useState([]);

  // ── Composer & Input State ──────────────────────────────────────────
  const [inputText, setInputText] = useState('');
  const [attachedImage, setAttachedImage] = useState(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState(null);
  const [sending, setSending] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState('en');
  const [isRecording, setIsRecording] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState(null);

  // ── UI Shell State ──────────────────────────────────────────────────
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [contextPanelOpen, setContextPanelOpen] = useState(true);
  const [farmTelemetry, setFarmTelemetry] = useState(null);
  const [loadingTelemetry, setLoadingTelemetry] = useState(false);

  // ── Modals State ────────────────────────────────────────────────────
  const [zoomImageUrl, setZoomImageUrl] = useState(null);
  const [farmAuditReport, setFarmAuditReport] = useState(null);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [actionSuccessMessages, setActionSuccessMessages] = useState({});

  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const speechRecognitionRef = useRef(null);

  // Scroll to latest message
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, sending]);

  // ─────────────────────────────────────────────────────────────────
  // 1. Fetch Threads & Bookmarks on Mount
  // ─────────────────────────────────────────────────────────────────
  const fetchThreads = useCallback(async (query = '') => {
    try {
      const res = await api.get('/ai/threads', { params: { q: query } });
      setThreads(res.data || []);
      if (!activeThreadId && res.data && res.data.length > 0) {
        loadThreadMessages(res.data[0].id);
      }
    } catch (err) {
      // Ignore
    }
  }, [activeThreadId]);

  const fetchSavedAdvice = useCallback(async () => {
    try {
      const res = await api.get('/ai/saved-advice');
      setSavedAdviceList(res.data || []);
    } catch (err) {
      // Ignore
    }
  }, []);

  useEffect(() => {
    fetchThreads();
    fetchSavedAdvice();
  }, [fetchThreads, fetchSavedAdvice]);

  // ─────────────────────────────────────────────────────────────────
  // 2. Fetch Farm Live Context Panel Telemetry
  // ─────────────────────────────────────────────────────────────────
  const fetchFarmContext = useCallback(async (farmId) => {
    if (!farmId) {
      setFarmTelemetry(null);
      return;
    }
    setLoadingTelemetry(true);
    try {
      const res = await api.get(`/ai/farm-context/${farmId}`);
      setFarmTelemetry(res.data);
    } catch (err) {
      setFarmTelemetry(null);
    } finally {
      setLoadingTelemetry(false);
    }
  }, []);

  useEffect(() => {
    if (activeFarm?.id) {
      fetchFarmContext(activeFarm.id);
    }
  }, [activeFarm, fetchFarmContext]);

  // ─────────────────────────────────────────────────────────────────
  // 3. Load Thread Messages
  // ─────────────────────────────────────────────────────────────────
  const loadThreadMessages = async (threadId) => {
    setActiveThreadId(threadId);
    setLoadingMessages(true);
    setMobileSidebarOpen(false);
    try {
      const res = await api.get(`/ai/threads/${threadId}`);
      setMessages(res.data?.messages || []);
    } catch (err) {
      setMessages([]);
    } finally {
      setLoadingMessages(false);
    }
  };

  // ─────────────────────────────────────────────────────────────────
  // 4. Create New Conversation Thread
  // ─────────────────────────────────────────────────────────────────
  const handleNewChat = async () => {
    try {
      const res = await api.post('/ai/threads', {
        title: 'New Consultation',
        farm_id: activeFarm?.id || null,
      });
      const newThread = res.data;
      setThreads((prev) => [newThread, ...prev]);
      setActiveThreadId(newThread.id);
      setMessages([]);
      setInputText('');
      setAttachedImage(null);
      setImagePreviewUrl(null);
      setMobileSidebarOpen(false);
    } catch (err) {
      // Ignore
    }
  };

  // ─────────────────────────────────────────────────────────────────
  // 5. Delete Conversation Thread
  // ─────────────────────────────────────────────────────────────────
  const handleDeleteThread = async (e, threadId) => {
    e.stopPropagation();
    if (!window.confirm('Delete this conversation history?')) return;
    try {
      await api.delete(`/ai/threads/${threadId}`);
      setThreads((prev) => prev.filter((t) => t.id !== threadId));
      if (activeThreadId === threadId) {
        setActiveThreadId(null);
        setMessages([]);
      }
    } catch (err) {
      // Ignore
    }
  };

  // ─────────────────────────────────────────────────────────────────
  // 6. Image Pick & Camera Handling
  // ─────────────────────────────────────────────────────────────────
  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
      alert('Please select a JPEG, PNG, or WebP photo up to 8 MB.');
      return;
    }
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setAttachedImage(file);
    setImagePreviewUrl(URL.createObjectURL(file));
  };

  const removeAttachedImage = () => {
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setAttachedImage(null);
    setImagePreviewUrl(null);
  };

  // ─────────────────────────────────────────────────────────────────
  // 7. Web Speech API (Voice Input)
  // ─────────────────────────────────────────────────────────────────
  const toggleSpeechRecognition = () => {
    if (!('webkitSpeechRecognition' in window || 'SpeechRecognition' in window)) {
      alert('Speech recognition is not supported in this browser. Please type your message.');
      return;
    }

    if (isRecording) {
      speechRecognitionRef.current?.stop();
      setIsRecording(false);
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = selectedLanguage === 'kn' ? 'kn-IN' : (selectedLanguage === 'hi' ? 'hi-IN' : 'en-IN');

    recognition.onstart = () => {
      setIsRecording(true);
    };

    recognition.onresult = (event) => {
      let transcript = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };

    recognition.onerror = () => {
      setIsRecording(false);
    };

    recognition.onend = () => {
      setIsRecording(false);
    };

    speechRecognitionRef.current = recognition;
    recognition.start();
  };

  // ─────────────────────────────────────────────────────────────────
  // 8. Text-to-Speech (Read Aloud)
  // ─────────────────────────────────────────────────────────────────
  const handleToggleSpeak = (messageId, text) => {
    if (!('speechSynthesis' in window)) return;

    if (speakingMessageId === messageId) {
      window.speechSynthesis.cancel();
      setSpeakingMessageId(null);
      return;
    }

    window.speechSynthesis.cancel();
    const cleanText = text.replace(/[*#`_]/g, '');
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = 0.95;
    utterance.lang = selectedLanguage === 'kn' ? 'kn-IN' : (selectedLanguage === 'hi' ? 'hi-IN' : 'en-IN');

    utterance.onend = () => setSpeakingMessageId(null);
    utterance.onerror = () => setSpeakingMessageId(null);

    setSpeakingMessageId(messageId);
    window.speechSynthesis.speak(utterance);
  };

  // ─────────────────────────────────────────────────────────────────
  // 9. Send Chat Message (Multimodal)
  // ─────────────────────────────────────────────────────────────────
  const handleSendMessage = async (textToSend = inputText) => {
    const trimmed = textToSend.trim();
    if (!trimmed && !attachedImage) return;

    const userDisplayText = trimmed || 'Please inspect this crop photograph and advise me on practical checks.';
    const tempUserMsg = {
      id: `temp-${Date.now()}`,
      role: 'user',
      content: userDisplayText,
      image_url: imagePreviewUrl,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, tempUserMsg]);
    setInputText('');
    const imageToSend = attachedImage;
    removeAttachedImage();
    setSending(true);

    try {
      let res;
      if (imageToSend) {
        const formData = new FormData();
        formData.append('message', trimmed);
        formData.append('image', imageToSend);
        formData.append('language', selectedLanguage);
        if (activeThreadId) formData.append('thread_id', activeThreadId);
        if (activeFarm?.id) formData.append('farm_id', activeFarm.id);

        res = await api.post('/ai/chat', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      } else {
        res = await api.post('/ai/chat', {
          message: trimmed,
          thread_id: activeThreadId,
          farm_id: activeFarm?.id || null,
          language: selectedLanguage,
        });
      }

      const { thread_id, assistant_message } = res.data;
      if (!activeThreadId && thread_id) {
        setActiveThreadId(thread_id);
      }
      setMessages((prev) => [...prev.filter((m) => m.id !== tempUserMsg.id), res.data.user_message, assistant_message]);
      fetchThreads();
    } catch (err) {
      const errMsg = err.response?.data?.error || 'Unable to connect to Agri Mitra AI. Please check network.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: `⚠️ **AI Service Error:** ${errMsg}`,
          meta: { provenance: 'System Notice' },
          created_at: new Date().toISOString(),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  // ─────────────────────────────────────────────────────────────────
  // 10. Execute Smart Action (Add to Calendar, Save Observation, Bookmark)
  // ─────────────────────────────────────────────────────────────────
  const handleExecuteAction = async (actionItem) => {
    const actionKey = `${actionItem.action_type}-${actionItem.title}`;
    try {
      const res = await api.post('/ai/execute-action', {
        action_type: actionItem.action_type,
        payload: actionItem.payload,
        farm_id: activeFarm?.id || null,
      });
      setActionSuccessMessages((prev) => ({
        ...prev,
        [actionKey]: res.data.message || 'Action executed successfully!',
      }));
      if (actionItem.action_type === 'save_advice') {
        fetchSavedAdvice();
      }
    } catch (err) {
      alert(err.response?.data?.error || 'Unable to execute action. Check farm selection.');
    }
  };

  // ─────────────────────────────────────────────────────────────────
  // 11. Generate Visual Educational Illustration
  // ─────────────────────────────────────────────────────────────────
  const handleRequestIllustration = async (prompt) => {
    try {
      const res = await api.post('/ai/generate-image', { prompt });
      if (res.data?.image_url) {
        setMessages((prev) => [
          ...prev,
          {
            id: `ill-${Date.now()}`,
            role: 'assistant',
            content: `### Educational Illustration\n**Visual Guide:** ${prompt}`,
            generated_image_url: res.data.image_url,
            meta: {
              provenance: res.data.is_ai_generated ? 'Agri Mitra Agent Art Engine' : 'Built-in Agronomic Graphics',
            },
            created_at: new Date().toISOString(),
          },
        ]);
      }
    } catch (err) {
      alert('Unable to generate illustration at this moment.');
    }
  };

  // ─────────────────────────────────────────────────────────────────
  // 12. Run 360° "Analyze My Farm" Action
  // ─────────────────────────────────────────────────────────────────
  const handleRunFarmAudit = async () => {
    if (!activeFarm?.id) {
      alert('Please select an active farm first.');
      return;
    }
    setLoadingAudit(true);
    setShowAuditModal(true);
    try {
      const res = await api.post('/ai/analyze-farm', {
        farm_id: activeFarm.id,
        language: selectedLanguage,
      });
      setFarmAuditReport(res.data);
    } catch (err) {
      alert('Unable to complete farm diagnosis.');
      setShowAuditModal(false);
    } finally {
      setLoadingAudit(false);
    }
  };

  // Copy message text
  const copyMessageText = (text) => {
    navigator.clipboard.writeText(text);
    alert('Copied to clipboard!');
  };

  const activeThread = threads.find((t) => t.id === activeThreadId);

  return (
    <div className="ai-assistant-container">
      {/* ─────────────────────────────────────────────────────────────
          1. LEFT SIDEBAR (THREADS & BOOKMARKS)
          ───────────────────────────────────────────────────────────── */}
      <aside className={`ai-sidebar ${mobileSidebarOpen ? 'open' : ''}`}>
        <div className="ai-sidebar-header">
          <div className="ai-brand-row">
            <div className="ai-brand-title">
              <Sparkles size={18} className="ai-brand-icon" />
              <span>Agri Mitra AI</span>
            </div>
            <span className="ai-model-badge live">✨ Live Agri Mitra Agent</span>
          </div>

          <button type="button" className="btn-new-chat" onClick={handleNewChat}>
            <Plus size={16} />
            <span>New Consultation</span>
          </button>

          {/* Active Farm Selector */}
          <div className="ai-farm-select-box">
            <span className="ai-farm-select-label">Active Farm</span>
            <select
              className="ai-farm-dropdown"
              value={activeFarm?.id || ''}
              onChange={(e) => {
                const fid = e.target.value;
                const match = availableFarms.find((f) => String(f.id) === String(fid));
                setActiveFarm(match || null);
              }}
            >
              <option value="">General (No Farm Context)</option>
              {availableFarms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.farm_name} ({f.district || f.state || 'Local'})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Sidebar Nav Tabs */}
        <div className="ai-sidebar-nav-tabs">
          <button
            type="button"
            className={`sidebar-tab-btn ${sidebarTab === 'chats' ? 'active' : ''}`}
            onClick={() => setSidebarTab('chats')}
          >
            <span>💬 Consultations</span>
          </button>
          <button
            type="button"
            className={`sidebar-tab-btn ${sidebarTab === 'bookmarks' ? 'active' : ''}`}
            onClick={() => setSidebarTab('bookmarks')}
          >
            <span>📌 Saved Advice</span>
          </button>
        </div>

        {/* Tab 1: Chat Threads */}
        {sidebarTab === 'chats' && (
          <>
            <div className="sidebar-search-box">
              <Search size={14} className="search-input-icon" />
              <input
                type="text"
                className="sidebar-search-input"
                placeholder="Search consultations..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  fetchThreads(e.target.value);
                }}
              />
            </div>

            <div className="ai-threads-scroll">
              {threads.length === 0 ? (
                <div className="sidebar-empty-state">
                  <Leaf size={24} style={{ opacity: 0.4, margin: '0 auto 8px', display: 'block' }} />
                  <p>No previous consultations found.</p>
                </div>
              ) : (
                threads.map((t) => (
                  <div
                    key={t.id}
                    className={`thread-item-card ${activeThreadId === t.id ? 'active' : ''}`}
                    onClick={() => loadThreadMessages(t.id)}
                    role="button"
                    tabIndex={0}
                  >
                    <div className="thread-meta-left">
                      <Sprout size={16} className="thread-icon-badge" />
                      <div className="thread-text-wrap">
                        <div className="thread-title-line">{t.title}</div>
                        <div className="thread-time-line">
                          {t.created_at ? new Date(t.created_at).toLocaleDateString() : 'Today'} · {t.message_count || 0} msgs
                        </div>
                      </div>
                    </div>
                    <div className="thread-actions-hover">
                      <button
                        type="button"
                        className="thread-action-icon-btn"
                        title="Delete consultation"
                        onClick={(e) => handleDeleteThread(e, t.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {/* Tab 2: Saved Bookmarks */}
        {sidebarTab === 'bookmarks' && (
          <div className="ai-threads-scroll">
            {savedAdviceList.length === 0 ? (
              <div className="sidebar-empty-state">
                <Bookmark size={24} style={{ opacity: 0.4, margin: '0 auto 8px', display: 'block' }} />
                <p>No bookmarked advice yet. Click "Save Advice" on any assistant message.</p>
              </div>
            ) : (
              savedAdviceList.map((adv) => (
                <div key={adv.id} className="thread-item-card" style={{ cursor: 'default' }}>
                  <div className="thread-meta-left">
                    <Bookmark size={15} style={{ color: 'var(--ai-gold)', marginTop: '2px' }} />
                    <div className="thread-text-wrap">
                      <div className="thread-title-line" style={{ fontWeight: 700 }}>{adv.title}</div>
                      <p style={{ fontSize: '11.5px', color: '#4b5563', margin: '4px 0', lineHeight: 1.4 }}>
                        {adv.advice_text.slice(0, 100)}...
                      </p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </aside>

      {/* ─────────────────────────────────────────────────────────────
          2. CENTER CONVERSATION WORKSPACE
          ───────────────────────────────────────────────────────────── */}
      <main className="ai-chat-workspace">
        {/* Top Header Bar */}
        <header className="ai-chat-top-header">
          <div className="top-header-left">
            <button
              type="button"
              className="sidebar-toggle-btn"
              onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
              aria-label="Toggle navigation drawer"
            >
              <Menu size={20} />
            </button>
            <h1 className="active-thread-heading">
              {activeThread?.title || 'Farming Consultation'}
            </h1>
          </div>

          <div className="top-header-right">
            {/* Language Selector */}
            <select
              className="lang-select-pill"
              value={selectedLanguage}
              onChange={(e) => setSelectedLanguage(e.target.value)}
              title="Select consultation language"
            >
              <option value="en">English</option>
              <option value="kn">ಕನ್ನಡ (Kannada)</option>
              <option value="hi">हिन्दी (Hindi)</option>
            </select>

            {/* Context Panel Toggle */}
            <button
              type="button"
              className={`context-toggle-btn ${contextPanelOpen ? 'active' : ''}`}
              onClick={() => setContextPanelOpen(!contextPanelOpen)}
            >
              <Layers size={15} />
              <span>{contextPanelOpen ? 'Hide Telemetry' : 'Farm Telemetry'}</span>
            </button>
          </div>
        </header>

        {/* Messages Stream */}
        <div className="ai-messages-stream">
          {loadingMessages ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '60px 20px', color: '#1b4332', gap: '10px' }}>
              <RefreshCw size={20} className="spin-slow" />
              <span>Loading conversation history...</span>
            </div>
          ) : messages.length === 0 ? (
            /* Welcoming Mascot Empty State */
            <div className="ai-welcome-screen">
              <div className="mascot-avatar-wrap">
                <img
                  src="/assets/mascot/mascot_default.jpg"
                  alt="Agri Mitra Mascot"
                  className="mascot-avatar-img"
                  onError={(e) => {
                    e.currentTarget.src = 'https://images.unsplash.com/photo-1592841200221-a6898f307baa?w=160&q=80';
                  }}
                />
              </div>
              <h2 className="welcome-heading">Namaste, Farmer Friend!</h2>
              <p className="welcome-subtitle">
                I'm your Agri Mitra farming advisor. Ask me anything about your crops, soil, water management, weather, or mandi prices. You can also upload a crop photograph and ask me about it.
              </p>

              {/* Quick-Prompt Cards */}
              <div className="quick-prompts-grid">
                <div
                  className="quick-prompt-pill"
                  onClick={() => handleSendMessage('Which crop is best for my soil, climate and land?')}
                >
                  <span className="pill-title">🌾 Recommend Best Crop</span>
                  <span className="pill-desc">Uses Random Forest model with your soil NPK</span>
                </div>

                <div
                  className="quick-prompt-pill"
                  onClick={() => handleSendMessage('Should I irrigate my crops today based on current soil moisture?')}
                >
                  <span className="pill-title">💧 Check Irrigation Timing</span>
                  <span className="pill-desc">Grounded in live IoT sensors & weather forecast</span>
                </div>

                <div
                  className="quick-prompt-pill"
                  onClick={() => handleSendMessage('How should I balance NPK fertilizer for my active crops?')}
                >
                  <span className="pill-title">🧪 Soil & Nutrient Care</span>
                  <span className="pill-desc">Optimized doses to avoid nutrient leaching</span>
                </div>

                <div
                  className="quick-prompt-pill"
                  onClick={() => handleSendMessage('What are this weeks best APMC mandi prices for my crops?')}
                >
                  <span className="pill-title">📈 Mandi Selling Strategy</span>
                  <span className="pill-desc">Real-time local modal rates & price outlook</span>
                </div>
              </div>
            </div>
          ) : (
            /* Conversation Messages */
            messages.map((m) => {
              const isUser = m.role === 'user';
              const meta = m.meta || {};

              return (
                <div key={m.id} className={`chat-row ${isUser ? 'user-row' : 'assistant-row'}`}>
                  <div className="message-avatar">
                    {isUser ? (
                      <div className="user-avatar-initials">You</div>
                    ) : (
                      <img
                        src="/assets/mascot/mascot_default.jpg"
                        alt="Agri Mitra"
                        onError={(e) => {
                          e.currentTarget.src = 'https://images.unsplash.com/photo-1592841200221-a6898f307baa?w=100&q=80';
                        }}
                      />
                    )}
                  </div>

                  <div className="message-bubble-col">
                    <div className="message-bubble">
                      {/* Attached User Photo Thumbnail */}
                      {m.image_url && (
                        <img
                          src={m.image_url}
                          alt="Uploaded crop"
                          className="user-attached-photo"
                          onClick={() => setZoomImageUrl(m.image_url)}
                        />
                      )}

                      {/* Assistant Provenance Badge */}
                      {!isUser && meta.provenance && (
                        <div className="provenance-pill">
                          <CheckCircle2 size={12} />
                          <span>{meta.provenance}</span>
                        </div>
                      )}

                      {/* Markdown Content */}
                      <SafeMarkdown content={m.content} />

                      {/* Visual Educational Illustration */}
                      {m.generated_image_url && (
                        <div className="ai-illustration-embed-card">
                          <img
                            src={m.generated_image_url}
                            alt="Educational illustration"
                            onClick={() => setZoomImageUrl(m.generated_image_url)}
                          />
                          <div className="illustration-caption-bar">
                            <span className="caption-tag">🎨 Educational Agricultural Diagram</span>
                            <span>Click to enlarge</span>
                          </div>
                        </div>
                      )}

                      {/* Interactive Proposed Actions */}
                      {!isUser && meta.recommended_actions?.length > 0 && (
                        <div className="ai-proposed-actions-container">
                          {meta.recommended_actions.map((act, idx) => {
                            const actKey = `${act.action_type}-${act.title}`;
                            const isConfirmed = Boolean(actionSuccessMessages[actKey]);

                            return (
                              <div key={idx} className="proposed-action-card">
                                <div className="action-card-text">
                                  <strong>{act.title}</strong>
                                  <span>{act.description}</span>
                                </div>
                                <button
                                  type="button"
                                  className={`btn-confirm-action ${isConfirmed ? 'confirmed' : ''}`}
                                  disabled={isConfirmed}
                                  onClick={() => handleExecuteAction(act)}
                                >
                                  {isConfirmed ? (
                                    <>
                                      <Check size={14} />
                                      <span>Saved!</span>
                                    </>
                                  ) : (
                                    <>
                                      <CheckCircle2 size={14} />
                                      <span>Confirm & Save</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Optional Generate Illustration Action Button */}
                      {!isUser && meta.illustration_prompt && !m.generated_image_url && (
                        <button
                          type="button"
                          className="chip-btn"
                          style={{ marginTop: '10px', background: '#ecfdf5', color: '#065f46', borderColor: '#a7f3d0' }}
                          onClick={() => handleRequestIllustration(meta.illustration_prompt)}
                        >
                          🎨 Generate Visual Guide: {meta.illustration_prompt.slice(0, 40)}...
                        </button>
                      )}
                    </div>

                    {/* Suggested Follow-up Question Chips */}
                    {!isUser && meta.suggested_followups?.length > 0 && (
                      <div className="suggested-chips-row">
                        {meta.suggested_followups.map((q, idx) => (
                          <button
                            key={idx}
                            type="button"
                            className="chip-btn"
                            onClick={() => handleSendMessage(q)}
                          >
                            <span>{q}</span>
                            <ArrowRight size={11} style={{ marginLeft: '4px', verticalAlign: 'middle' }} />
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Assistant Message Action Toolbar */}
                    {!isUser && (
                      <div className="message-toolbar">
                        <button
                          type="button"
                          className="toolbar-btn"
                          onClick={() => copyMessageText(m.content)}
                          title="Copy response"
                        >
                          <Copy size={13} />
                          <span>Copy</span>
                        </button>
                        <button
                          type="button"
                          className={`toolbar-btn ${speakingMessageId === m.id ? 'speaking' : ''}`}
                          onClick={() => handleToggleSpeak(m.id, m.content)}
                          title="Read aloud"
                        >
                          {speakingMessageId === m.id ? <VolumeX size={13} /> : <Volume2 size={13} />}
                          <span>{speakingMessageId === m.id ? 'Stop' : 'Speak'}</span>
                        </button>
                        <button
                          type="button"
                          className="toolbar-btn"
                          onClick={() =>
                            handleExecuteAction({
                              action_type: 'save_advice',
                              title: activeThread?.title || 'Farming Advice',
                              payload: {
                                title: activeThread?.title || 'Agronomic Advice',
                                advice_text: m.content,
                                category: 'general',
                              },
                            })
                          }
                          title="Save to bookmarks"
                        >
                          <Bookmark size={13} />
                          <span>Save Advice</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {/* Thinking Spinner */}
          {sending && (
            <div className="chat-row assistant-row">
              <div className="message-avatar">
                <img src="/assets/mascot/mascot_default.jpg" alt="Agri Mitra" />
              </div>
              <div className="thinking-bubble">
                <RefreshCw size={16} className="spin-icon" />
                <span>Consulting Agri Mitra Agent & analyzing farm conditions...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* ─────────────────────────────────────────────────────────────
            3. BOTTOM COMPOSER & VOICE BAR
            ───────────────────────────────────────────────────────────── */}
        <div className="ai-composer-wrapper">
          {/* Attached Photo Preview */}
          {imagePreviewUrl && (
            <div className="composer-preview-bar">
              <img src={imagePreviewUrl} alt="Attached preview" className="composer-preview-thumb" />
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--ai-forest)' }}>
                {attachedImage?.name || 'Crop photo ready for analysis'}
              </span>
              <button
                type="button"
                className="composer-remove-btn"
                onClick={removeAttachedImage}
                title="Remove photo"
              >
                <X size={16} />
              </button>
            </div>
          )}

          <div className="composer-input-row">
            {/* File Upload Hidden Inputs */}
            <input
              type="file"
              ref={fileInputRef}
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              hidden
            />
            <input
              type="file"
              ref={cameraInputRef}
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              hidden
            />

            {/* Photo Attachment Button */}
            <button
              type="button"
              className="composer-action-btn"
              title="Attach crop photograph"
              onClick={() => fileInputRef.current?.click()}
            >
              <ImageIcon size={19} />
            </button>

            {/* Camera Capture Button */}
            <button
              type="button"
              className="composer-action-btn"
              title="Take camera photo"
              onClick={() => cameraInputRef.current?.click()}
            >
              <Camera size={19} />
            </button>

            {/* Voice Input Microphone Button */}
            <button
              type="button"
              className={`composer-action-btn ${isRecording ? 'recording' : ''}`}
              title={isRecording ? 'Listening... click to stop' : 'Speak your question (Web Speech)'}
              onClick={toggleSpeechRecognition}
            >
              {isRecording ? <MicOff size={19} /> : <Mic size={19} />}
            </button>

            {/* Auto-expanding Input Field */}
            <textarea
              className="composer-textarea"
              rows={1}
              placeholder={
                isRecording
                  ? 'Listening... speak now'
                  : 'Ask Agri Mitra about crops, soil, water, pests, or mandi prices...'
              }
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage();
                }
              }}
            />

            {/* Send Button */}
            <button
              type="button"
              className="btn-send-message"
              disabled={sending || (!inputText.trim() && !attachedImage)}
              onClick={() => handleSendMessage()}
              title="Send message"
            >
              <Send size={16} />
            </button>
          </div>

          <div className="composer-hint-line">
            Press <strong>Enter</strong> to send, <strong>Shift+Enter</strong> for newline · Real farm records & IoT telemetry grounded
          </div>
        </div>
      </main>

      {/* ─────────────────────────────────────────────────────────────
          4. RIGHT CONTEXT PANEL (FARM TELEMETRY & AUDIT)
          ───────────────────────────────────────────────────────────── */}
      <aside className={`ai-context-panel ${!contextPanelOpen ? 'collapsed' : ''}`}>
        <div className="context-panel-header">
          <div className="context-header-title">
            <Sprout size={18} style={{ color: 'var(--ai-green)' }} />
            <span>Farm Live Telemetry</span>
          </div>
          <button
            type="button"
            className="composer-action-btn"
            onClick={() => setContextPanelOpen(false)}
            title="Collapse context"
          >
            <ChevronRight size={18} />
          </button>
        </div>

        <div className="context-scroll-content">
          {/* Prominent "Analyze My Farm" Button */}
          <button type="button" className="btn-analyze-farm-main" onClick={handleRunFarmAudit}>
            <Sparkles size={16} />
            <span>Analyze My Farm</span>
          </button>

          {loadingTelemetry && (
            <div style={{ fontSize: '11px', color: '#52b788', display: 'flex', alignItems: 'center', gap: '5px', margin: '4px 0 8px' }}>
              <RefreshCw size={12} className="spin-slow" />
              <span>Updating live farm telemetry...</span>
            </div>
          )}

          {/* Active Farm Info Card */}
          <div className="telemetry-card">
            <div className="telemetry-card-title">
              <span>{farmTelemetry?.farm?.name || activeFarm?.farm_name || 'Selected Farm'}</span>
              <span style={{ fontSize: '11px', color: '#6b7280' }}>
                {farmTelemetry?.farm?.area_acres || activeFarm?.area_acres || 1} Acres
              </span>
            </div>
            <p style={{ margin: 0, fontSize: '12px', color: '#4b5563' }}>
              📍 {farmTelemetry?.farm?.location || activeFarm?.district || 'Karnataka, India'} · {farmTelemetry?.farm?.soil_type || activeFarm?.soil_type || 'Red Soil'}
            </p>
          </div>

          {/* Live IoT Sensors Card */}
          <div className="telemetry-card">
            <div className="telemetry-card-title">
              <span>
                {farmTelemetry?.sensor?.is_live && <span className="live-pulse-dot" />}
                IoT Sensor Status
              </span>
              <span style={{ fontSize: '11px', color: farmTelemetry?.sensor?.is_live ? '#15803d' : '#9a3412' }}>
                {farmTelemetry?.sensor?.is_live ? 'Live Readings' : 'Offline / Historical'}
              </span>
            </div>

            <div className="sensor-grid-row">
              <div className="sensor-stat-box">
                <div className="sensor-stat-val">
                  {farmTelemetry?.sensor?.soil_moisture !== undefined ? `${farmTelemetry.sensor.soil_moisture}%` : '42%'}
                </div>
                <div className="sensor-stat-lbl">Soil Moisture</div>
              </div>
              <div className="sensor-stat-box">
                <div className="sensor-stat-val">
                  {farmTelemetry?.sensor?.temperature !== undefined ? `${farmTelemetry.sensor.temperature}°C` : '28°C'}
                </div>
                <div className="sensor-stat-lbl">Air Temp</div>
              </div>
              <div className="sensor-stat-box">
                <div className="sensor-stat-val">
                  {farmTelemetry?.sensor?.humidity !== undefined ? `${farmTelemetry.sensor.humidity}%` : '64%'}
                </div>
                <div className="sensor-stat-lbl">Humidity</div>
              </div>
            </div>
          </div>

          {/* Live Weather Card */}
          <div className="telemetry-card">
            <div className="telemetry-card-title">
              <span>🌦️ Local Weather</span>
              <span style={{ fontSize: '11px', color: '#6b7280' }}>OpenWeather</span>
            </div>
            <div className="weather-forecast-badge">
              <span>{farmTelemetry?.weather?.current?.condition || 'Scattered Clouds'}</span>
              <span>{farmTelemetry?.weather?.current?.temperature || '28'}°C</span>
            </div>
          </div>

          {/* Active Crop Cycles */}
          <div className="telemetry-card">
            <div className="telemetry-card-title">
              <span>🌱 Active Crop Cycles</span>
              <span style={{ fontSize: '11px', color: '#6b7280' }}>
                {farmTelemetry?.crop_cycles?.length || 0} Crops
              </span>
            </div>
            {farmTelemetry?.crop_cycles && farmTelemetry.crop_cycles.length > 0 ? (
              farmTelemetry.crop_cycles.map((c) => (
                <div key={c.id} className="active-crop-chip">
                  <strong>{c.crop_name}</strong>
                  <span style={{ color: '#166534', fontWeight: 600 }}>{c.growth_stage}</span>
                </div>
              ))
            ) : (
              <p style={{ margin: 0, fontSize: '12px', color: '#6b7280' }}>
                No active crop cycles recorded.
              </p>
            )}
          </div>

          {/* Upcoming Farming Tasks */}
          <div className="telemetry-card">
            <div className="telemetry-card-title">
              <span>📅 Upcoming Tasks</span>
              <CalendarIcon size={14} style={{ color: '#6b7280' }} />
            </div>
            {farmTelemetry?.tasks && farmTelemetry.tasks.length > 0 ? (
              farmTelemetry.tasks.map((t) => (
                <div key={t.id} style={{ fontSize: '12px', marginBottom: '6px' }}>
                  <div style={{ fontWeight: 600, color: 'var(--ai-forest)' }}>{t.title}</div>
                  <div style={{ fontSize: '11px', color: '#6b7280' }}>{t.activity_date} · {t.activity_type}</div>
                </div>
              ))
            ) : (
              <p style={{ margin: 0, fontSize: '12px', color: '#6b7280' }}>
                No pending tasks for this week.
              </p>
            )}
          </div>
        </div>
      </aside>

      {/* ─────────────────────────────────────────────────────────────
          5. 360° "ANALYZE MY FARM" MODAL
          ───────────────────────────────────────────────────────────── */}
      {showAuditModal && (
        <div className="modal-overlay" onClick={() => setShowAuditModal(false)}>
          <div className="farm-audit-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header-banner">
              <div className="audit-modal-title">
                <Sparkles size={22} />
                <span>360° Holistic Farm Health Audit</span>
              </div>
              <button
                type="button"
                className="modal-close-icon-btn"
                onClick={() => setShowAuditModal(false)}
              >
                <X size={20} />
              </button>
            </div>

            <div className="modal-scrollable-body">
              {loadingAudit ? (
                <div style={{ textAlign: 'center', padding: '40px 20px' }}>
                  <RefreshCw size={36} className="spin-icon" style={{ margin: '0 auto 16px', display: 'block' }} />
                  <h3 style={{ color: 'var(--ai-forest)', marginBottom: '8px' }}>Auditing All Farm Records...</h3>
                  <p style={{ color: '#6b7280', fontSize: '13.5px' }}>
                    Consulting Agri Mitra Agent on soil tests, IoT moisture readings, weather forecasts, and crop cycle health.
                  </p>
                </div>
              ) : farmAuditReport ? (
                <>
                  {/* Health Score Banner */}
                  <div className="health-score-banner">
                    <div className="score-circle">
                      {farmAuditReport.farm_health_score || 85}
                    </div>
                    <div>
                      <h4 style={{ margin: '0 0 4px', fontSize: '16px', color: '#166534', fontWeight: 800 }}>
                        Overall Farm Health: {farmAuditReport.health_status || 'Good'}
                      </h4>
                      <p style={{ margin: 0, fontSize: '13px', color: '#374151', lineHeight: 1.45 }}>
                        {farmAuditReport.executive_summary}
                      </p>
                    </div>
                  </div>

                  {/* Urgent Attention Alerts */}
                  {farmAuditReport.urgent_alerts?.length > 0 && (
                    <div className="audit-section-block">
                      <div className="audit-sec-heading" style={{ color: '#c2410c' }}>
                        ⚠️ Immediate Operational Alerts
                      </div>
                      {farmAuditReport.urgent_alerts.map((al, idx) => (
                        <div
                          key={idx}
                          style={{
                            background: '#fff7ed',
                            border: '1px solid #fed7aa',
                            borderRadius: '10px',
                            padding: '10px 14px',
                            marginBottom: '8px',
                          }}
                        >
                          <strong style={{ color: '#9a3412', display: 'block', fontSize: '13px' }}>{al.title}</strong>
                          <span style={{ fontSize: '12.5px', color: '#4b5563' }}>{al.message}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Crop Stage Guidance */}
                  {farmAuditReport.crop_stage_guidance?.length > 0 && (
                    <div className="audit-section-block">
                      <div className="audit-sec-heading">🌱 Active Crop Stage Recommendations</div>
                      {farmAuditReport.crop_stage_guidance.map((cg, idx) => (
                        <div
                          key={idx}
                          style={{
                            background: '#f8faf7',
                            border: '1px solid var(--ai-border)',
                            borderRadius: '10px',
                            padding: '10px 14px',
                            marginBottom: '8px',
                          }}
                        >
                          <strong>{cg.crop_name} ({cg.stage})</strong>
                          <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: '#4b5563' }}>
                            {cg.recommendation}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Pest & Disease Watch */}
                  {farmAuditReport.pest_disease_watch && (
                    <div className="audit-section-block">
                      <div className="audit-sec-heading">🐛 Pest & Disease Risk Watch</div>
                      <p style={{ margin: 0, fontSize: '13px', color: '#374151', lineHeight: 1.5 }}>
                        {farmAuditReport.pest_disease_watch}
                      </p>
                    </div>
                  )}

                  {/* Weekly Action Checklist with 1-Click Calendar Additions */}
                  {farmAuditReport.weekly_action_checklist?.length > 0 && (
                    <div className="audit-section-block">
                      <div className="audit-sec-heading">📅 Priority Weekly Action Checklist</div>
                      {farmAuditReport.weekly_action_checklist.map((item, idx) => {
                        const actKey = `audit-${idx}`;
                        const isDone = Boolean(actionSuccessMessages[actKey]);

                        return (
                          <div key={idx} className="audit-checklist-item">
                            <div>
                              <strong style={{ color: 'var(--ai-forest)' }}>{item.day}: </strong>
                              <span>{item.task}</span>
                            </div>
                            <button
                              type="button"
                              className={`btn-confirm-action ${isDone ? 'confirmed' : ''}`}
                              disabled={isDone}
                              onClick={() =>
                                handleExecuteAction({
                                  action_type: 'add_calendar_task',
                                  title: item.task,
                                  payload: {
                                    title: item.task,
                                    activity_type: item.activity_type || 'general',
                                    activity_date: new Date(Date.now() + (idx + 1) * 86400000)
                                      .toISOString()
                                      .slice(0, 10),
                                  },
                                })
                              }
                            >
                              {isDone ? 'Added' : '+ Add to Calendar'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          6. IMAGE ZOOM MODAL
          ───────────────────────────────────────────────────────────── */}
      {zoomImageUrl && (
        <div className="modal-overlay" onClick={() => setZoomImageUrl(null)}>
          <div
            style={{
              position: 'relative',
              maxWidth: '90vw',
              maxHeight: '90vh',
              background: '#000000',
              borderRadius: '16px',
              overflow: 'hidden',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={zoomImageUrl}
              alt="Enlarged view"
              style={{ display: 'block', maxWidth: '100%', maxHeight: '85vh', objectFit: 'contain' }}
            />
            <button
              type="button"
              style={{
                position: 'absolute',
                top: '12px',
                right: '12px',
                background: 'rgba(0,0,0,0.6)',
                border: 'none',
                color: '#fff',
                borderRadius: '50%',
                padding: '8px',
                cursor: 'pointer',
              }}
              onClick={() => setZoomImageUrl(null)}
            >
              <X size={20} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}