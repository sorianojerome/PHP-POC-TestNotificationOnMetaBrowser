<?php
/**
 * Firebase Cloud Messaging (FCM HTTP v1) Notification Sender in Pure PHP
 * 
 * Supports sending push notifications using Google Service Account (OAuth 2.0).
 * No third-party composer dependencies required.
 */

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

$config = file_exists(__DIR__ . '/config.php') ? require(__DIR__ . '/config.php') : [];

// Function to base64url encode
function base64UrlEncode($data) {
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

/**
 * Obtain Google OAuth2 Access Token from Service Account JSON
 */
function getGoogleAccessToken($serviceAccount) {
    if (empty($serviceAccount['client_email']) || empty($serviceAccount['private_key'])) {
        throw new Exception("Service account JSON missing 'client_email' or 'private_key'.");
    }

    $header = json_encode(['alg' => 'RS256', 'typ' => 'JWT']);
    $now = time();
    $claim = json_encode([
        'iss' => $serviceAccount['client_email'],
        'scope' => 'https://www.googleapis.com/auth/firebase.messaging',
        'aud' => 'https://oauth2.googleapis.com/token',
        'exp' => $now + 3600,
        'iat' => $now
    ]);

    $base64Header = base64UrlEncode($header);
    $base64Claim = base64UrlEncode($claim);
    $signaturePayload = "$base64Header.$base64Claim";

    $binarySignature = '';
    $privateKey = $serviceAccount['private_key'];

    if (!openssl_sign($signaturePayload, $binarySignature, $privateKey, OPENSSL_ALGO_SHA256)) {
        throw new Exception("Failed to sign JWT with private key. Ensure OpenSSL is enabled in PHP.");
    }

    $base64Signature = base64UrlEncode($binarySignature);
    $jwt = "$signaturePayload.$base64Signature";

    // Request OAuth2 Token
    $ch = curl_init('https://oauth2.googleapis.com/token');
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_POSTFIELDS, http_build_query([
        'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        'assertion' => $jwt
    ]));
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false); // For local WAMP compatibility

    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlError = curl_error($ch);
    curl_close($ch);

    if ($curlError) {
        throw new Exception("cURL Error requesting OAuth2 token: " . $curlError);
    }

    $tokenData = json_decode($response, true);
    if ($httpCode !== 200 || empty($tokenData['access_token'])) {
        $errorMsg = isset($tokenData['error_description']) ? $tokenData['error_description'] : ($tokenData['error'] ?? $response);
        throw new Exception("Google OAuth2 Error (HTTP $httpCode): " . $errorMsg);
    }

    return $tokenData['access_token'];
}

// Handle GET request for quick server status check
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $serviceAccountPath = $config['service_account_path'] ?? (__DIR__ . '/service-account.json');
    $hasServiceAccount = file_exists($serviceAccountPath);

    echo json_encode([
        'status' => 'ready',
        'message' => 'FCM Push Server Endpoint is online.',
        'php_version' => PHP_VERSION,
        'openssl_loaded' => extension_loaded('openssl'),
        'curl_loaded' => extension_loaded('curl'),
        'service_account_file_found' => $hasServiceAccount,
        'service_account_path' => $serviceAccountPath
    ], JSON_PRETTY_PRINT);
    exit;
}

// Handle POST request to send notification
try {
    // Read input data (JSON or Form POST)
    $input = file_get_contents('php://input');
    $data = json_decode($input, true);

    if (!$data) {
        $data = $_POST;
    }

    $deviceToken = trim($data['token'] ?? '');
    $title = trim($data['title'] ?? ($config['default_title'] ?? 'Meta PWA Notification'));
    $body = trim($data['body'] ?? ($config['default_body'] ?? 'Test notification triggered from PHP backend.'));
    $imageUrl = trim($data['image'] ?? '');
    $clickAction = trim($data['click_action'] ?? ($config['default_click_action'] ?? './'));

    if (empty($deviceToken)) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Device FCM Token is required. Obtain the token from the web page first.'
        ]);
        exit;
    }

    // Determine Service Account credentials
    $serviceAccount = null;
    if (!empty($data['service_account_json'])) {
        $serviceAccount = is_array($data['service_account_json']) 
            ? $data['service_account_json'] 
            : json_decode($data['service_account_json'], true);
    }

    if (!$serviceAccount) {
        $saPath = $config['service_account_path'] ?? (__DIR__ . '/service-account.json');
        if (file_exists($saPath)) {
            $saContent = file_get_contents($saPath);
            $serviceAccount = json_decode($saContent, true);
        }
    }

    if (!$serviceAccount) {
        throw new Exception(
            "Service Account JSON not found! Please place 'service-account.json' in this folder or provide it in the request. See service-account.json.example."
        );
    }

    $projectId = $serviceAccount['project_id'] ?? ($config['project_id'] ?? null);
    if (empty($projectId) || $projectId === 'YOUR_PROJECT_ID') {
        throw new Exception("Invalid or missing project_id in Service Account credentials.");
    }

    // 1. Get OAuth2 Token
    $accessToken = getGoogleAccessToken($serviceAccount);

    // 2. Build FCM HTTP v1 Message Payload
    $message = [
        'message' => [
            'token' => $deviceToken,
            'notification' => [
                'title' => $title,
                'body' => $body
            ],
            'data' => [
                'title' => $title,
                'body' => $body,
                'click_action' => $clickAction,
                'timestamp' => (string)time()
            ],
            'webpush' => [
                'headers' => [
                    'Urgency' => 'high'
                ],
                'notification' => [
                    'title' => $title,
                    'body' => $body,
                    'icon' => './icons/icon-192.png',
                    'badge' => './icons/icon-192.png',
                    'tag' => 'pwa-push-' . time()
                ],
                'fcm_options' => [
                    'link' => $clickAction
                ]
            ]
        ]
    ];

    if (!empty($imageUrl)) {
        $message['message']['notification']['image'] = $imageUrl;
        $message['message']['webpush']['notification']['image'] = $imageUrl;
        $message['message']['data']['image'] = $imageUrl;
    }

    // 3. Send message via FCM v1 REST API
    $fcmEndpoint = "https://fcm.googleapis.com/v1/projects/{$projectId}/messages:send";
    
    $ch = curl_init($fcmEndpoint);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_HTTPHEADER, [
        'Authorization: Bearer ' . $accessToken,
        'Content-Type: application/json; UTF-8'
    ]);
    curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($message));
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);

    $fcmResponse = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlError = curl_error($ch);
    curl_close($ch);

    if ($curlError) {
        throw new Exception("cURL Error sending FCM request: " . $curlError);
    }

    $responseData = json_decode($fcmResponse, true);

    if ($httpCode === 200) {
        echo json_encode([
            'success' => true,
            'message' => 'Notification dispatched successfully to device!',
            'fcm_message_name' => $responseData['name'] ?? null,
            'raw_response' => $responseData,
            'timestamp' => date('Y-m-d H:i:s')
        ]);
    } else {
        http_response_code($httpCode);
        echo json_encode([
            'success' => false,
            'error' => 'FCM API Error (HTTP ' . $httpCode . ')',
            'details' => $responseData,
            'raw_response' => $fcmResponse
        ]);
    }

} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}
