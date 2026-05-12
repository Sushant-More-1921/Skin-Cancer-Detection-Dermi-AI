import React, { useState, useCallback, useRef } from 'react';
import axios from 'axios';
import './App.css';

const RISK_COLORS = {
  'Low':       { bg: '#f0fdf4', border: '#86efac', text: '#166534', dot: '#22c55e' },
  'Medium':    { bg: '#fffbeb', border: '#fcd34d', text: '#92400e', dot: '#f59e0b' },
  'High':      { bg: '#fff1f2', border: '#fca5a5', text: '#991b1b', dot: '#ef4444' },
  'Very High': { bg: '#fff1f2', border: '#f87171', text: '#7f1d1d', dot: '#dc2626' },
};

function UploadZone({ onFile, isDragging, setIsDragging }) {
  const inputRef = useRef();

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) onFile(file);
  }, [onFile, setIsDragging]);

  const handleDragOver = (e) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = () => setIsDragging(false);

  return (
    <div
      className={`upload-zone ${isDragging ? 'dragging' : ''}`}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onClick={() => inputRef.current.click()}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => e.target.files[0] && onFile(e.target.files[0])}
      />
      <div className="upload-icon">
        <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
          <rect width="48" height="48" rx="12" fill="#f0f9ff"/>
          <path d="M24 14v12M18 20l6-6 6 6" stroke="#0284c7" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
          <path d="M14 34h20M14 30c0-2.2 1.8-4 4-4h12c2.2 0 4 1.8 4 4" stroke="#0284c7" strokeWidth="2" strokeLinecap="round"/>
        </svg>
      </div>
      <p className="upload-title">Drop your skin lesion image here</p>
      <p className="upload-sub">or click to browse — JPG, PNG, BMP supported</p>
      <div className="upload-badge">Max 10MB</div>
    </div>
  );
}

function ProbabilityBar({ item, index }) {
  return (
    <div className="prob-row" style={{ animationDelay: `${index * 60}ms` }}>
      <div className="prob-label">
        <span className="prob-dot" style={{ background: item.color }} />
        <span className="prob-name">{item.class}</span>
        <span className="prob-risk" style={{
          background: RISK_COLORS[item.risk]?.bg || '#f9fafb',
          color: RISK_COLORS[item.risk]?.text || '#374151',
          border: `1px solid ${RISK_COLORS[item.risk]?.border || '#e5e7eb'}`
        }}>{item.risk}</span>
      </div>
      <div className="prob-bar-wrap">
        <div
          className="prob-bar-fill"
          style={{
            width: `${item.probability}%`,
            background: item.color,
            animationDelay: `${index * 60 + 200}ms`
          }}
        />
      </div>
      <span className="prob-pct">{item.probability.toFixed(1)}%</span>
    </div>
  );
}

function ResultCard({ result }) {
  const risk = RISK_COLORS[result.risk_level] || RISK_COLORS['Low'];
  return (
    <div className="result-card fade-in">
      <div className="result-top">
        <div className="result-image-wrap">
          <img src={result.image_data} alt="Analyzed lesion" className="result-image" />
          <div className="result-image-label">Analyzed image</div>
        </div>

        <div className="result-main">
          <div className="result-header">
            <span className="result-label">Prediction</span>
            <div className="risk-badge" style={{
              background: risk.bg,
              color: risk.text,
              border: `1.5px solid ${risk.border}`
            }}>
              <span className="risk-dot" style={{ background: risk.dot }} />
              {result.risk_level} Risk
            </div>
          </div>

          <h2 className="result-class">{result.prediction}</h2>

          <div className="confidence-block">
            <span className="conf-label">Confidence</span>
            <span className="conf-value">{result.confidence.toFixed(1)}%</span>
          </div>
          <div className="conf-bar-outer">
            <div
              className="conf-bar-inner"
              style={{
                width: `${result.confidence}%`,
                background: result.risk_color
              }}
            />
          </div>

          <p className="result-desc">{result.description}</p>

          <div className="disclaimer">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <circle cx="7" cy="7" r="6.5" stroke="#f59e0b"/>
              <path d="M7 4v3M7 9.5v.5" stroke="#f59e0b" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
            This is an AI prediction only. Always consult a qualified dermatologist for medical diagnosis.
          </div>
        </div>
      </div>

      <div className="prob-section">
        <h3 className="prob-title">All class probabilities</h3>
        <div className="prob-list">
          {result.all_probabilities.map((item, i) => (
            <ProbabilityBar key={item.class} item={item} index={i} />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [file, setFile]           = useState(null);
  const [preview, setPreview]     = useState(null);
  const [result, setResult]       = useState(null);
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFile = useCallback((f) => {
    setFile(f);
    setResult(null);
    setError(null);
    const reader = new FileReader();
    reader.onload = (e) => setPreview(e.target.result);
    reader.readAsDataURL(f);
  }, []);

  const handlePredict = async () => {
    if (!file) return;
    setLoading(true);
    setError(null);
    setResult(null);

    const formData = new FormData();
    formData.append('image', file);

    try {
      const res = await axios.post('/predict', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setResult(res.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Something went wrong. Make sure the Flask server is running.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setFile(null);
    setPreview(null);
    setResult(null);
    setError(null);
  };

  return (
    <div className="app">
      <header className="header">
        <div className="header-inner">
          <div className="logo">
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
              <rect width="32" height="32" rx="8" fill="#0f172a"/>
              <path d="M16 7c-4.97 0-9 4.03-9 9s4.03 9 9 9 9-4.03 9-9-4.03-9-9-9z" fill="none" stroke="#38bdf8" strokeWidth="1.5"/>
              <circle cx="16" cy="16" r="3" fill="#38bdf8"/>
              <path d="M16 10v2M16 20v2M10 16h2M20 16h2" stroke="#38bdf8" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
            <span className="logo-text">DermAI</span>
          </div>
          <div className="header-tag">Skin Cancer Detection · EfficientNetB3 · 84%+ Accuracy</div>
        </div>
      </header>

      <main className="main">
        <div className="hero">
          <h1 className="hero-title">Skin Lesion Analysis</h1>
          <p className="hero-sub">
            Upload a dermoscopy image and our AI model will classify it into one of 7 skin lesion categories from the HAM10000 dataset.
          </p>
        </div>

        <div className="content">
          {!result ? (
            <div className="upload-section">
              {!preview ? (
                <UploadZone
                  onFile={handleFile}
                  isDragging={isDragging}
                  setIsDragging={setIsDragging}
                />
              ) : (
                <div className="preview-wrap">
                  <img src={preview} alt="Preview" className="preview-img" />
                  <div className="preview-info">
                    <span className="preview-filename">{file.name}</span>
                    <span className="preview-size">{(file.size / 1024).toFixed(0)} KB</span>
                  </div>
                  <button className="btn-change" onClick={handleReset}>
                    Change image
                  </button>
                </div>
              )}

              {error && (
                <div className="error-box">
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                    <circle cx="8" cy="8" r="7.5" stroke="#ef4444"/>
                    <path d="M8 4v4M8 10.5v.5" stroke="#ef4444" strokeWidth="1.5" strokeLinecap="round"/>
                  </svg>
                  {error}
                </div>
              )}

              <button
                className={`btn-predict ${loading ? 'loading' : ''} ${!file ? 'disabled' : ''}`}
                onClick={handlePredict}
                disabled={!file || loading}
              >
                {loading ? (
                  <>
                    <span className="spinner" />
                    Analyzing image...
                  </>
                ) : (
                  <>
                    <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                      <path d="M9 2a7 7 0 100 14A7 7 0 009 2z" stroke="currentColor" strokeWidth="1.5"/>
                      <path d="M12 9H6M9 6l3 3-3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                    Analyze Image
                  </>
                )}
              </button>
            </div>
          ) : (
            <div>
              <ResultCard result={result} />
              <button className="btn-new" onClick={handleReset}>
                Analyze another image
              </button>
            </div>
          )}
        </div>

        <div className="classes-section">
          <h3 className="classes-title">Detectable conditions</h3>
          <div className="classes-grid">
            {[
              { name: 'Melanocytic nevi', risk: 'Low', abbr: 'NV' },
              { name: 'Melanoma', risk: 'Very High', abbr: 'MEL' },
              { name: 'Benign keratosis', risk: 'Low', abbr: 'BKL' },
              { name: 'Basal cell carcinoma', risk: 'High', abbr: 'BCC' },
              { name: 'Actinic keratoses', risk: 'Medium', abbr: 'AKIEC' },
              { name: 'Vascular lesions', risk: 'Low', abbr: 'VASC' },
              { name: 'Dermatofibroma', risk: 'Low', abbr: 'DF' },
            ].map((c) => (
              <div key={c.name} className="class-chip">
                <span className="chip-abbr">{c.abbr}</span>
                <span className="chip-name">{c.name}</span>
                <span className="chip-risk" style={{
                  background: RISK_COLORS[c.risk]?.bg,
                  color: RISK_COLORS[c.risk]?.text
                }}>{c.risk}</span>
              </div>
            ))}
          </div>
        </div>
      </main>

      <footer className="footer">
        <p>Built with EfficientNetB3 · Trained on HAM10000 dataset · For educational purposes only</p>
      </footer>
    </div>
  );
}
