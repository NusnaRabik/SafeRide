#include "GpsSensor.h"
#include "Gyroscopesensor.h"
#include "Touchsensor.h"
#include <Arduino.h>
#include <FirebaseESP32.h>
#include <addons/TokenHelper.h>
#include <WiFi.h>
#include <Wire.h>
#if !__has_include("DeviceAuth.h")
#error "Run python setup_firebase.py in iot before building. Firebase device login is missing."
#else
#include "DeviceAuth.h"
#endif


// Wi-Fi Network Credentials
#define WIFI_SSID "Dialog 4G 815"
#define WIFI_PASSWORD "bd7cAe60"

// Firebase Database Credentials
#define FIREBASE_HOST "https://saferide-60b37-default-rtdb.asia-southeast1.firebasedatabase.app"
#define FIREBASE_AUTH "AIzaSyDm-YYjzWncOF2W3UT5D21x8OLngY7bEQY"

// Instantiate Objects
MotionDetector bikeSensor(1.0); // MPU6050 vibration threshold
TouchDetector leftTouch(4);     // Left Handle Touch Sensor on GPIO 4
TouchDetector rightTouch(5);    // Right Handle Touch Sensor on GPIO 5
GpsSensor
    gpsTracker(Serial2); // GPS Module connected to Serial2 (RX: 16, TX: 17)

// Firebase Data Object
FirebaseData fbdo;
FirebaseAuth auth;
FirebaseConfig config;
bool firebaseStarted = false;

// Start after DHCP, even if the access point was unavailable during boot.
void connectFirebase() {
  if (firebaseStarted || WiFi.status() != WL_CONNECTED) return;
  config.database_url = FIREBASE_HOST;
  config.api_key = FIREBASE_AUTH;
  config.token_status_callback = tokenStatusCallback;
  auth.user.email = HELMET_EMAIL;
  auth.user.password = HELMET_PASSWORD;
  Firebase.reconnectWiFi(true);
  Firebase.begin(&config, &auth);
  firebaseStarted = true;
}

void setup() {
  Serial.begin(115200);
  Wire.begin();

  // Connect to Wi-Fi network
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting to Wi-Fi");
  WiFi.setAutoReconnect(true);
  const uint32_t wifiStart = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - wifiStart < 15000UL) {
    delay(500);
    Serial.print(".");
  }
  Serial.println(WiFi.status() == WL_CONNECTED ? "\nWi-Fi connected" : "\nWi-Fi offline; check SSID and password");

  connectFirebase();

  // Give a small delay for handshake
  delay(2000);

  // Initialize GPS communication
  gpsTracker.begin(9600);

  // Initialize MPU6050 gyroscope sensor
  if (!bikeSensor.initSensor()) {
    Serial.println("Error: MPU6050 Sensor not found! Check wiring.");
    while (1) {
      delay(10);
    }
  }

  Serial.println(
      "System Initialized Successfully! MPU6050, Touch & GY-GPS6MV2 Ready.");
}

// A single atomic record per fix prevents mixing coordinates across samples.
static String eventId;
static bool initialPending = false;
static uint32_t startedAt, lastAttempt;
static uint32_t lastImpact;

void publishEmergency(bool detected, bool ready) {
  const uint32_t now = millis();
  if (eventId.length() && now - startedAt >= 600000UL) eventId = "";
  const bool newImpact = detected && (!eventId.length() || now - lastImpact > 30000UL);
  if (detected) lastImpact = now;
  if (newImpact && (!eventId.length() || !initialPending)) {
    Serial.println("Impact detected; emergency packet pending");
    eventId = String(esp_random(), HEX) + "-" + String(esp_random(), HEX);
    startedAt = now;
    initialPending = true;
    lastAttempt = now - 5000UL;
  }
  if (!ready) return;
  if (!eventId.length() || now - lastAttempt < 5000UL) return;
  lastAttempt = now;
  const bool fix = gpsTracker.isLocationValid();
  if (!initialPending && !fix) return;
  FirebaseJson packet;
  packet.set("EventId", eventId);
  packet.set("Status", initialPending ? "ACCIDENT DETECTED" : "LOCATION");
  packet.set("ElapsedMs", now - startedAt);
  packet.set("Timestamp/.sv", "timestamp");
  if (fix) {
    packet.set("Latitude", gpsTracker.getLatitude());
    packet.set("Longitude", gpsTracker.getLongitude());
  }
  if (Firebase.setJSON(fbdo, "/SafeRide/AccidentAlert", packet)) {
    initialPending = false;
    Serial.printf("Firebase acknowledged /SafeRide/AccidentAlert HTTP=%d GPS=%d\n", fbdo.httpCode(), fix);
  } else {
    Serial.printf("Firebase write failed (%d): %s\n", fbdo.httpCode(), fbdo.errorReason().c_str());
  }
}

void loop() {
  // Continuously update GPS data in the background
  gpsTracker.update();

  // 1. Read both touch sensors state
  bool leftTouched = leftTouch.isTouched();
  bool rightTouched = rightTouch.isTouched();

  // 2. Read vibration sensor state
  bool vibrationDetected = bikeSensor.isVibrationDetected();

  // 3. Accident Condition:
  // Both touch sensors are NOT touched (!leftTouched && !rightTouched)
  // AND sudden vibration/impact is detected.
  static uint32_t lastReconnect;
  if (WiFi.status() != WL_CONNECTED && millis() - lastReconnect >= 15000UL) {
    lastReconnect = millis();
    WiFi.reconnect();
  }
  connectFirebase();
  const bool ready = firebaseStarted && Firebase.ready() && WiFi.status() == WL_CONNECTED;
  publishEmergency(!leftTouched && !rightTouched && vibrationDetected, ready);
  // Keep presence separate from the emergency packet and prioritize pending alerts.
  static uint32_t lastHeartbeat = millis() - 10000UL;
  if (ready && !initialPending && millis() - lastHeartbeat >= 10000UL) {
    lastHeartbeat = millis();
    if (!Firebase.setTimestampAsync(fbdo, "/SafeRide/Heartbeat")) {
      Serial.printf("Heartbeat failed: %s\n", fbdo.errorReason().c_str());
    }
  }
  static uint32_t lastLog;
  if (millis() - lastLog >= 5000UL) {
    lastLog = millis();
    Serial.printf("WiFi=%d FirebaseReady=%d GPS=%d Left=%d Right=%d Impact=%d Pending=%d\n",
                  WiFi.status() == WL_CONNECTED, ready, gpsTracker.isLocationValid(),
                  leftTouched, rightTouched, vibrationDetected, initialPending);
  }
  delay(100);
}
