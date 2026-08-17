<?php
/**
 * Firebase PHP Backend Configuration
 * 
 * Instructions:
 * 1. Download your Firebase Service Account JSON file:
 *    Firebase Console -> Project Settings -> Service accounts -> Generate new private key.
 * 2. Place the JSON file in this directory and name it `service-account.json` (or set the path below).
 * 3. Ensure your project_id matches your Firebase project.
 */

return [
    // Path to your Firebase service account JSON key file
    'service_account_path' => __DIR__ . '/service-account.json',

    // Fallback: If you prefer to define project ID directly if not read from service account
    'project_id' => 'YOUR_PROJECT_ID',

    // Default notification settings
    'default_title' => 'Meta PWA Notification',
    'default_body' => 'Hello from Firebase & PHP on Meta Browser!',
    'default_icon' => 'icons/icon-192.png',
    'default_click_action' => './',
];
