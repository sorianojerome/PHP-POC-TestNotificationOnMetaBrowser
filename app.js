/**
 * Meta PWA & Firebase Cloud Messaging Client Logic
 */

// State
let swRegistration = null;
let messaging = null;
let currentToken = null;
let deferredInstallPrompt = null;

// DOM Elements
const elements = {
  permBadge: document.getElementById('perm-badge'),
  permText: document.getElementById('perm-text'),
  btnRequestPerm: document.getElementById('btn-request-perm'),
  btnGetToken: document.getElementById('btn-get-token'),
  btnTestLocal: document.getElementById('btn-test-local'),
  btnCopyToken: document.getElementById('btn-copy-token'),
  tokenDisplay: document.getElementById('token-display'),
  tokenStatus: document.getElementById('token-status'),
  pushForm: document.getElementById('push-form'),
  targetTokenInput: document.getElementById('target-token'),
  pushTitleInput: document.getElementById('push-title'),
  pushBodyInput: document.getElementById('push-body'),
  pushImageInput: document.getElementById('push-image'),
  btnSendPush: document.getElementById('btn-send-push'),
  sendResult: document.getElementById('send-result'),
  eventLogs: document.getElementById('event-logs'),
  btnClearLogs: document.getElementById('btn-clear-logs'),
  btnInstallPwa: document.getElementById('btn-install-pwa'),
  // Config form elements
  cfgApiKey: document.getElementById('cfg-api-key'),
  cfgAuthDomain: document.getElementById('cfg-auth-domain'),
  cfgProjectId: document.getElementById('cfg-project-id'),
  cfgSenderId: document.getElementById('cfg-sender-id'),
  cfgAppId: document.getElementById('cfg-app-id'),
  cfgVapidKey: document.getElementById('cfg-vapid-key'),
  btnSaveConfig: document.getElementById('btn-save-config'),
  btnResetConfig: document.getElementById('btn-reset-config')
};

// Logging Utility
function log(message, type = 'info') {
  const time = new Date().toLocaleTimeString();
  const entry = document.createElement('div');
  entry.className = `log-entry log-${type}`;
  entry.innerHTML = `<span class="log-time">[${time}]</span> <span class="log-msg">${escapeHtml(message)}</span>`;
  elements.eventLogs.appendChild(entry);
  elements.eventLogs.scrollTop = elements.eventLogs.scrollHeight;
  console.log(`[PWA Log - ${type.toUpperCase()}]`, message);
}

function escapeHtml(str) {
  if (typeof str !== 'string') return JSON.stringify(str);
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Show In-App Toast
function showToast(title, body, icon) {
  const container = document.getElementById('toast-container') || createToastContainer();
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = `
    <div style="font-size: 1.5rem;">🔔</div>
    <div class="toast-content">
      <div class="toast-title">${escapeHtml(title)}</div>
      <div class="toast-body">${escapeHtml(body)}</div>
    </div>
  `;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 300);
  }, 5000);
}

function createToastContainer() {
  const c = document.createElement('div');
  c.id = 'toast-container';
  c.className = 'toast-container';
  document.body.appendChild(c);
  return c;
}

// Update Notification Permission UI
function updatePermissionStatus() {
  if (!('Notification' in window)) {
    elements.permBadge.className = 'status-badge status-denied';
    elements.permBadge.innerHTML = '<span class="status-dot"></span> Unsupported';
    elements.permText.innerText = 'Browser does not support the Notification API.';
    elements.btnRequestPerm.disabled = true;
    log('Notification API is not supported on this browser/environment.', 'error');
    return;
  }

  const permission = Notification.permission;
  if (permission === 'granted') {
    elements.permBadge.className = 'status-badge status-granted';
    elements.permBadge.innerHTML = '<span class="status-dot"></span> Permission Granted';
    elements.permText.innerText = 'Notification permission is active. Ready to receive push alerts.';
    elements.btnRequestPerm.innerText = 'Permission Granted ✓';
    elements.btnRequestPerm.disabled = true;
  } else if (permission === 'denied') {
    elements.permBadge.className = 'status-badge status-denied';
    elements.permBadge.innerHTML = '<span class="status-dot"></span> Permission Blocked';
    elements.permText.innerText = 'Notifications are blocked. Please enable them in browser site settings.';
    elements.btnRequestPerm.innerText = 'Permission Blocked';
    elements.btnRequestPerm.disabled = true;
  } else {
    elements.permBadge.className = 'status-badge status-prompt';
    elements.permBadge.innerHTML = '<span class="status-dot"></span> Permission Required';
    elements.permText.innerText = 'Click "Enable Notifications" to grant push permission.';
    elements.btnRequestPerm.disabled = false;
  }
}

// Initialize Service Worker
async function initServiceWorker() {
  if (!('serviceWorker' in navigator)) {
    log('Service Worker is not supported in this browser.', 'error');
    return null;
  }

  try {
    log('Registering Service Worker (firebase-messaging-sw.js)...');
    const registration = await navigator.serviceWorker.register('./firebase-messaging-sw.js', {
      scope: './'
    });
    swRegistration = registration;
    log('Service Worker registered successfully with scope: ' + registration.scope, 'success');

    // Inform SW with current Firebase Config
    const config = getFirebaseConfig();
    if (registration.active) {
      registration.active.postMessage({
        type: 'INITIALIZE_FIREBASE',
        config: config
      });
    }

    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data && event.data.type === 'NOTIFICATION_CLICKED') {
        log('User clicked notification: ' + event.data.title, 'info');
        showToast('Notification Clicked', event.data.title);
      }
    });

    return registration;
  } catch (err) {
    log('Service Worker registration failed: ' + err.message, 'error');
    console.error(err);
    return null;
  }
}

// Initialize Firebase App
function initFirebase() {
  const config = getFirebaseConfig();
  if (!config || !config.apiKey || config.apiKey === 'YOUR_FIREBASE_API_KEY') {
    log('Firebase config not filled yet. Click "Firebase Web Settings" below to paste keys or edit firebase-config.js.', 'warning');
    return false;
  }

  try {
    if (!firebase.apps.length) {
      firebase.initializeApp(config);
      log('Firebase client SDK initialized successfully for project: ' + config.projectId, 'success');
    }
    
    messaging = firebase.messaging();

    // Setup Foreground message listener
    messaging.onMessage((payload) => {
      log('Foreground push notification received: ' + JSON.stringify(payload), 'success');
      const title = payload.notification?.title || payload.data?.title || 'Push Received';
      const body = payload.notification?.body || payload.data?.body || 'New message arrived.';
      const icon = payload.notification?.icon || payload.data?.icon || './icons/icon-192.png';
      
      showToast(title, body, icon);
    });

    return true;
  } catch (err) {
    log('Firebase initialization failed: ' + err.message, 'error');
    console.error(err);
    return false;
  }
}

// Request Notification Permission and Fetch Token
async function requestPermissionAndGetToken() {
  try {
    log('Requesting browser notification permission...');
    const permission = await Notification.requestPermission();
    updatePermissionStatus();

    if (permission !== 'granted') {
      log('Notification permission was rejected: ' + permission, 'warning');
      return;
    }

    log('Permission granted! Initializing Firebase & retrieving registration token...');
    await getFCMToken();
  } catch (err) {
    log('Error requesting permission: ' + err.message, 'error');
  }
}

// Retrieve FCM Device Registration Token
async function getFCMToken() {
  if (!swRegistration) {
    swRegistration = await initServiceWorker();
  }

  if (!messaging) {
    const initialized = initFirebase();
    if (!initialized) {
      elements.tokenStatus.innerHTML = '<span style="color:#f87171">⚠️ Please configure Firebase keys first</span>';
      return;
    }
  }

  const vapidKey = getVapidKey();
  if (!vapidKey || vapidKey === 'YOUR_PUBLIC_VAPID_KEY_HERE') {
    log('Missing VAPID Key! Provide your Web Push Certificate key pair from Firebase Console.', 'warning');
    elements.tokenStatus.innerHTML = '<span style="color:#fbbf24">⚠️ Missing VAPID Key (Web Push Key pair)</span>';
  }

  try {
    elements.tokenStatus.innerText = 'Requesting token from FCM servers...';
    
    const tokenOptions = {
      serviceWorkerRegistration: swRegistration
    };
    if (vapidKey && vapidKey !== 'YOUR_PUBLIC_VAPID_KEY_HERE') {
      tokenOptions.vapidKey = vapidKey;
    }

    const token = await messaging.getToken(tokenOptions);

    if (token) {
      currentToken = token;
      elements.tokenDisplay.innerText = token;
      elements.targetTokenInput.value = token;
      elements.btnCopyToken.disabled = false;
      elements.tokenStatus.innerHTML = '<span style="color:#34d399">✓ Device Token active and ready</span>';
      log('FCM Device Token retrieved successfully!', 'success');
      log('Token: ' + token, 'info');
    } else {
      elements.tokenStatus.innerHTML = '<span style="color:#f87171">No registration token available. Request permission to generate one.</span>';
      log('No token returned from Firebase.', 'warning');
    }
  } catch (err) {
    elements.tokenStatus.innerHTML = '<span style="color:#f87171">Error fetching token: ' + escapeHtml(err.message) + '</span>';
    log('Failed to obtain FCM registration token: ' + err.message, 'error');
    console.error(err);
  }
}

// Test Local Notification
async function testLocalNotification() {
  if (!('Notification' in window)) {
    alert('Notification API is not supported in this browser.');
    return;
  }

  if (Notification.permission !== 'granted') {
    const perm = await Notification.requestPermission();
    updatePermissionStatus();
    if (perm !== 'granted') {
      alert('Cannot trigger test notification without permission.');
      return;
    }
  }

  log('Triggering instant local notification test...');
  try {
    if (swRegistration && 'showNotification' in swRegistration) {
      await swRegistration.showNotification('Meta Local Notification Test', {
        body: 'Local notification test via Service Worker passed!',
        icon: './icons/icon-192.png',
        badge: './icons/icon-192.png',
        vibrate: [200, 100, 200],
        tag: 'local-test-' + Date.now(),
        data: { click_action: window.location.href }
      });
      log('Local Service Worker notification triggered.', 'success');
    } else {
      new Notification('Meta Local Notification Test', {
        body: 'Local notification test passed!',
        icon: './icons/icon-192.png'
      });
      log('Local window notification triggered.', 'success');
    }
  } catch (err) {
    log('Local notification failed: ' + err.message, 'error');
  }
}

// Send Push Notification via PHP Backend
async function sendPushNotification(e) {
  e.preventDefault();

  const token = elements.targetTokenInput.value.trim();
  const title = elements.pushTitleInput.value.trim();
  const body = elements.pushBodyInput.value.trim();
  const image = elements.pushImageInput.value.trim();

  if (!token) {
    alert('Please enter or fetch a Device FCM Token first.');
    return;
  }

  elements.btnSendPush.disabled = true;
  elements.btnSendPush.innerText = 'Sending Push via PHP...';
  elements.sendResult.style.display = 'block';
  elements.sendResult.innerHTML = '<span style="color:#94a3b8">Contacting send-notification.php backend...</span>';
  log(`Sending push notification request to PHP backend for token: ${token.substring(0, 15)}...`);

  try {
    const response = await fetch('./send-notification.php', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        token: token,
        title: title || 'Meta PWA Notification',
        body: body || 'Test push notification from PHP',
        image: image || undefined,
        click_action: window.location.href
      })
    });

    const result = await response.json();

    if (response.ok && result.success) {
      elements.sendResult.innerHTML = `
        <div style="color: #34d399; font-weight: 600;">✓ ${escapeHtml(result.message)}</div>
        <div style="font-size: 0.78rem; color: #94a3b8; margin-top: 4px;">FCM ID: ${escapeHtml(result.fcm_message_name || 'N/A')}</div>
      `;
      log('PHP Backend Response: ' + JSON.stringify(result), 'success');
    } else {
      const errorMsg = result.error || ('HTTP Error ' + response.status);
      elements.sendResult.innerHTML = `
        <div style="color: #f87171; font-weight: 600;">✗ Push Failed: ${escapeHtml(errorMsg)}</div>
        ${result.details ? `<pre style="font-size: 0.75rem; color: #cbd5e1; margin-top: 4px;">${escapeHtml(JSON.stringify(result.details, null, 2))}</pre>` : ''}
      `;
      log('Push dispatch failed: ' + errorMsg, 'error');
    }
  } catch (err) {
    elements.sendResult.innerHTML = `<div style="color: #f87171; font-weight: 600;">✗ Network or Server Error: ${escapeHtml(err.message)}</div>`;
    log('Failed to contact send-notification.php: ' + err.message, 'error');
  } finally {
    elements.btnSendPush.disabled = false;
    elements.btnSendPush.innerText = '🚀 Send Push via PHP Backend';
  }
}

// Copy Token to Clipboard
function copyTokenToClipboard() {
  if (!currentToken) return;
  navigator.clipboard.writeText(currentToken).then(() => {
    const origText = elements.btnCopyToken.innerHTML;
    elements.btnCopyToken.innerHTML = '✓ Copied!';
    setTimeout(() => {
      elements.btnCopyToken.innerHTML = origText;
    }, 2000);
    log('Token copied to clipboard.', 'info');
  }).catch((err) => {
    log('Could not copy token: ' + err.message, 'error');
  });
}

// PWA Install Prompt Handler
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  if (elements.btnInstallPwa) {
    elements.btnInstallPwa.style.display = 'inline-flex';
    log('PWA is ready to install! "Install App" button is now visible.', 'info');
  }
});

async function installPwa() {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  const choice = await deferredInstallPrompt.userChoice;
  log(`User PWA install response: ${choice.outcome}`, 'info');
  deferredInstallPrompt = null;
  elements.btnInstallPwa.style.display = 'none';
}

// UI Configuration Editor Handlers
function loadConfigIntoForm() {
  const cfg = getFirebaseConfig();
  const vapid = getVapidKey();
  if (elements.cfgApiKey) elements.cfgApiKey.value = cfg.apiKey || '';
  if (elements.cfgAuthDomain) elements.cfgAuthDomain.value = cfg.authDomain || '';
  if (elements.cfgProjectId) elements.cfgProjectId.value = cfg.projectId || '';
  if (elements.cfgSenderId) elements.cfgSenderId.value = cfg.messagingSenderId || '';
  if (elements.cfgAppId) elements.cfgAppId.value = cfg.appId || '';
  if (elements.cfgVapidKey) elements.cfgVapidKey.value = vapid || '';
}

function saveConfigFromForm(e) {
  e.preventDefault();
  const customConfig = {
    apiKey: elements.cfgApiKey.value.trim(),
    authDomain: elements.cfgAuthDomain.value.trim(),
    projectId: elements.cfgProjectId.value.trim(),
    storageBucket: `${elements.cfgProjectId.value.trim()}.appspot.com`,
    messagingSenderId: elements.cfgSenderId.value.trim(),
    appId: elements.cfgAppId.value.trim()
  };
  const vapidKey = elements.cfgVapidKey.value.trim();

  localStorage.setItem('fcm_custom_config', JSON.stringify(customConfig));
  localStorage.setItem('fcm_custom_vapid_key', vapidKey);

  log('Custom Firebase configuration saved to browser storage! Re-initializing...', 'success');
  alert('Configuration saved! Page will reload to apply changes.');
  window.location.reload();
}

function resetConfig() {
  if (confirm('Reset to default values defined in firebase-config.js?')) {
    localStorage.removeItem('fcm_custom_config');
    localStorage.removeItem('fcm_custom_vapid_key');
    window.location.reload();
  }
}

// Initial Boot Sequence
document.addEventListener('DOMContentLoaded', async () => {
  log('Initializing Meta FCM PWA Application...');
  loadConfigIntoForm();
  updatePermissionStatus();

  // Attach Event Listeners
  elements.btnRequestPerm.addEventListener('click', requestPermissionAndGetToken);
  elements.btnGetToken.addEventListener('click', getFCMToken);
  elements.btnTestLocal.addEventListener('click', testLocalNotification);
  elements.btnCopyToken.addEventListener('click', copyTokenToClipboard);
  elements.pushForm.addEventListener('submit', sendPushNotification);
  elements.btnClearLogs.addEventListener('click', () => { elements.eventLogs.innerHTML = ''; });
  
  if (elements.btnInstallPwa) {
    elements.btnInstallPwa.addEventListener('click', installPwa);
  }
  if (elements.btnSaveConfig) {
    elements.btnSaveConfig.addEventListener('click', saveConfigFromForm);
  }
  if (elements.btnResetConfig) {
    elements.btnResetConfig.addEventListener('click', resetConfig);
  }

  // Register SW and Initialize Firebase
  await initServiceWorker();
  const initialized = initFirebase();

  // If permission is already granted, auto-fetch token
  if ('Notification' in window && Notification.permission === 'granted' && initialized) {
    log('Notification permission already granted. Fetching device token automatically...');
    await getFCMToken();
  }
});
