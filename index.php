<?php
/**
 * Meta Browser & Web FCM Push Notification PWA - Proof of Concept
 */

$isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || $_SERVER['SERVER_PORT'] == 443;
$isLocalhost = in_array($_SERVER['HTTP_HOST'] ?? '', ['localhost', '127.0.0.1', '::1']);
$serviceAccountExists = file_exists(__DIR__ . '/service-account.json');
$opensslLoaded = extension_loaded('openssl');
$curlLoaded = extension_loaded('curl');
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <meta name="theme-color" content="#0f172a">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
  <meta name="apple-mobile-web-app-title" content="MetaPushPWA">
  
  <title>Meta Browser Push Notification PWA (PoC)</title>
  
  <!-- PWA Manifest -->
  <link rel="manifest" href="manifest.json">
  <link rel="icon" type="image/png" href="icons/icon-192.png">
  <link rel="apple-touch-icon" href="icons/icon-192.png">
  
  <!-- Google Fonts -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;700&display=swap" rel="stylesheet">
  
  <!-- Main Stylesheet -->
  <link rel="stylesheet" href="style.css">
  
  <!-- Firebase Compat Scripts -->
  <script src="https://www.gstatic.com/firebasejs/9.23.0/firebase-app-compat.js"></script>
  <script src="https://www.gstatic.com/firebasejs/9.23.0/firebase-messaging-compat.js"></script>
  
  <!-- Firebase Config -->
  <script src="firebase-config.js"></script>
</head>
<body>

<div class="container">

  <!-- Header -->
  <header class="app-header">
    <div class="brand-badge">⚡ Meta Browser PWA • Firebase Cloud Messaging</div>
    <h1 class="app-title">Web Push Notification PoC</h1>
    <p class="app-subtitle">Proof of concept Progressive Web App testing Web Push notifications on Meta Quest Browser, Mobile, and Desktop.</p>
  </header>

  <!-- HTTPS / Meta Browser Notice -->
  <?php if (!$isHttps && !$isLocalhost): ?>
  <div class="info-callout" style="border-color: rgba(239, 68, 68, 0.4); background: rgba(239, 68, 68, 0.1);">
    <div class="info-callout-icon">⚠️</div>
    <div>
      <strong style="color: #f87171;">HTTPS Required for Push Notifications:</strong>
      <p style="margin-top: 4px; font-size: 0.85rem; color: #cbd5e1;">
        Browsers (including Meta Quest Browser) strictly require <strong>HTTPS</strong> for Service Workers and Push Notifications when accessed over the network/LAN. 
        You can use tools like <code style="color:#38bdf8;">ngrok http 80</code>, Cloudflare Tunnel, or WAMP SSL to provide an HTTPS tunnel to your local WAMP.
      </p>
    </div>
  </div>
  <?php endif; ?>

  <div class="grid-layout">
    
    <!-- Left Column: Status & Token Card -->
    <div class="card">
      <div class="card-header">
        <div class="card-title">
          <span>🔔</span> Permission & Device Token
        </div>
        <div id="perm-badge" class="status-badge status-prompt">
          <span class="status-dot"></span> Checking...
        </div>
      </div>

      <p id="perm-text" style="font-size: 0.9rem; color: var(--text-secondary); margin-bottom: 16px;">
        Checking browser notification capabilities...
      </p>

      <div class="btn-group" style="margin-bottom: 18px;">
        <button id="btn-request-perm" class="btn btn-primary">
          🔔 Enable Push Notifications
        </button>
        <button id="btn-test-local" class="btn btn-secondary">
          🧪 Test Local Alert
        </button>
        <button id="btn-install-pwa" class="btn btn-success" style="display: none;">
          📲 Install PWA App
        </button>
      </div>

      <!-- Token Box -->
      <div class="form-group">
        <label class="form-label" style="display: flex; justify-content: space-between;">
          <span>FCM Registration Token:</span>
          <span id="token-status" style="font-size: 0.8rem; color: var(--text-muted);">Not generated yet</span>
        </label>
        <div class="token-container">
          <div id="token-display" class="token-box">Click "Enable Push Notifications" or "Fetch Token" below to generate your device registration token.</div>
        </div>
        <div class="btn-group">
          <button id="btn-copy-token" class="btn btn-secondary" disabled>
            📋 Copy Token
          </button>
          <button id="btn-get-token" class="btn btn-secondary">
            🔄 Refresh Token
          </button>
        </div>
      </div>

      <!-- System Environment Diagnostics -->
      <div style="margin-top: 20px; padding-top: 14px; border-top: 1px solid var(--border-color); font-size: 0.82rem; color: var(--text-muted);">
        <div><strong>Backend Diagnostics:</strong></div>
        <div style="margin-top: 4px; display: flex; flex-direction: column; gap: 4px;">
          <span>PHP OpenSSL: <?= $opensslLoaded ? '<span style="color:#34d399">✓ Loaded</span>' : '<span style="color:#f87171">✗ Missing</span>' ?></span>
          <span>PHP cURL: <?= $curlLoaded ? '<span style="color:#34d399">✓ Loaded</span>' : '<span style="color:#f87171">✗ Missing</span>' ?></span>
          <span>Service Account JSON: <?= $serviceAccountExists ? '<span style="color:#34d399">✓ service-account.json found</span>' : '<span style="color:#fbbf24">⚠️ Not uploaded yet (see example)</span>' ?></span>
        </div>
      </div>
    </div>

    <!-- Right Column: Trigger Push Notification Form -->
    <div class="card">
      <div class="card-header">
        <div class="card-title">
          <span>🚀</span> Trigger Push via PHP Backend
        </div>
      </div>

      <form id="push-form">
        <div class="form-group">
          <label class="form-label" for="target-token">Target Device Token</label>
          <input type="text" id="target-token" class="form-input" placeholder="Device FCM token will be auto-filled here" required>
        </div>

        <div class="form-group">
          <label class="form-label" for="push-title">Notification Title</label>
          <input type="text" id="push-title" class="form-input" value="Meta Quest Test Notification" required>
        </div>

        <div class="form-group">
          <label class="form-label" for="push-body">Notification Message Body</label>
          <textarea id="push-body" class="form-textarea" required>Hello! This is a test push notification received on Meta Browser.</textarea>
        </div>

        <div class="form-group">
          <label class="form-label" for="push-image">Image URL (Optional)</label>
          <input type="url" id="push-image" class="form-input" placeholder="https://example.com/banner.jpg">
        </div>

        <button type="submit" id="btn-send-push" class="btn btn-primary btn-block">
          🚀 Send Push via PHP Backend
        </button>
      </form>

      <div id="send-result" style="display: none; margin-top: 14px; padding: 12px; border-radius: var(--radius-sm); background: rgba(0,0,0,0.3); border: 1px solid var(--border-color);"></div>
    </div>

    <!-- Full Width: Firebase Web Configuration Editor -->
    <div class="card grid-full">
      <div class="card-header">
        <div class="card-title">
          <span>⚙️</span> Firebase Web Configuration
        </div>
      </div>

      <p style="font-size: 0.88rem; color: var(--text-secondary); margin-bottom: 12px;">
        You can customize your Firebase project keys directly in <code style="color:#818cf8;">firebase-config.js</code> or configure them right here in the browser:
      </p>

      <details class="config-section">
        <summary>Click to view / customize Firebase Web Keys</summary>
        <div class="config-body">
          <div class="grid-layout">
            <div class="form-group">
              <label class="form-label">API Key</label>
              <input type="text" id="cfg-api-key" class="form-input" placeholder="AIzaSy...">
            </div>
            <div class="form-group">
              <label class="form-label">Auth Domain</label>
              <input type="text" id="cfg-auth-domain" class="form-input" placeholder="your-project.firebaseapp.com">
            </div>
            <div class="form-group">
              <label class="form-label">Project ID</label>
              <input type="text" id="cfg-project-id" class="form-input" placeholder="your-project-id">
            </div>
            <div class="form-group">
              <label class="form-label">Messaging Sender ID</label>
              <input type="text" id="cfg-sender-id" class="form-input" placeholder="123456789012">
            </div>
            <div class="form-group">
              <label class="form-label">App ID</label>
              <input type="text" id="cfg-app-id" class="form-input" placeholder="1:1234567890:web:abcdef">
            </div>
            <div class="form-group">
              <label class="form-label">Public VAPID Key (Web Push Key pair)</label>
              <input type="text" id="cfg-vapid-key" class="form-input" placeholder="BAbc123xyz...">
            </div>
          </div>
          <div class="btn-group">
            <button id="btn-save-config" class="btn btn-primary">💾 Save & Apply Keys</button>
            <button id="btn-reset-config" class="btn btn-secondary">🔄 Reset to Defaults</button>
          </div>
        </div>
      </details>
    </div>

    <!-- Full Width: Real-time Event Logs & Diagnostics -->
    <div class="card grid-full">
      <div class="card-header">
        <div class="card-title">
          <span>📜</span> Real-time Event Log & Debug Console
        </div>
        <button id="btn-clear-logs" class="btn btn-secondary" style="padding: 4px 10px; font-size: 0.78rem;">
          Clear Logs
        </button>
      </div>
      <div id="event-logs" class="log-box"></div>
    </div>

  </div>

  <footer style="text-align: center; margin-top: 36px; color: var(--text-muted); font-size: 0.85rem;">
    PHP + Firebase Cloud Messaging PWA PoC • Compatible with Meta Quest Browser, Chrome, Edge, Safari & Android
  </footer>

</div>

<!-- Client App Script -->
<script src="app.js"></script>

</body>
</html>
