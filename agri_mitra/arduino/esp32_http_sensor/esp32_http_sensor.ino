#include <WiFi.h>
#include <HTTPClient.h>
#include <DHT.h>

// ===== WIFI =====
const char* WIFI_SSID     = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";

// ===== BACKEND =====
const char* SERVER_HOST = "192.168.1.50";
const int SERVER_PORT = 5000;
const char* SENSOR_KEY = "change-me-shared-secret";
const int FARM_ID = 1; // Update to the farm_id that should receive this sensor data

// ===== SENSORS =====
#define DHTPIN 4
#define DHTTYPE DHT11
#define SOIL_PIN 34

DHT dht(DHTPIN, DHTTYPE);

void setup() {
  Serial.begin(115200);
  dht.begin();

  Serial.println();
  Serial.print("Connecting to WiFi");

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  unsigned long started = millis();

  while (WiFi.status() != WL_CONNECTED &&
         millis() - started < 20000) {
    delay(500);
    Serial.print(".");
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println();
    Serial.print("Connected. IP: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println();
    Serial.println("WiFi failed — restarting in 10s.");
    delay(10000);
    ESP.restart();
  }
}

void loop() {

  if (WiFi.status() != WL_CONNECTED) {
    delay(5000);
    return;
  }

  float hum = dht.readHumidity();
  float temp = dht.readTemperature();

  // Read soil sensor
  int soilValue = analogRead(SOIL_PIN);

  // Your actual readings:
  // Dry air  : 660+
  // Wet soil : around 330
  //
  // Convert raw value to percentage
  int moisturePct = map(soilValue, 660, 330, 0, 100);

  // Keep value between 0 and 100
  moisturePct = constrain(moisturePct, 0, 100);

  // Show values in Serial Monitor to make real-time updates visible every 2s
  Serial.print("[Arduino] ");
  Serial.print(millis());
  Serial.print(" ms | Temp: ");
  Serial.print(temp);
  Serial.print("C | Humidity: ");
  Serial.print(hum);
  Serial.print("% | Soil Moisture: ");
  Serial.print(moisturePct);
  Serial.println("%");

  // Only send when DHT reading is valid
  if (!isnan(hum) && !isnan(temp)) {

    char body[220];

    snprintf(
      body,
      sizeof(body),
      "{\"temperature\":%.1f,\"humidity\":%.1f,\"soil_moisture\":%d,\"farm_id\":%d}",
      temp,
      hum,
      moisturePct,
      FARM_ID
    );

    HTTPClient http;

    http.begin(
      String("http://") +
      SERVER_HOST +
      ":" +
      SERVER_PORT +
      "/api/sensors/arduino/sensor-data"
    );

    http.addHeader(
      "Content-Type",
      "application/json"
    );

    http.addHeader(
      "X-Sensor-Key",
      SENSOR_KEY
    );

    int code = http.POST(body);

    Serial.print("HTTP ");
    Serial.print(code);

    if (code == 200) {
      Serial.println(" -> reading accepted");
    } else {
      Serial.print(" -> ");
      Serial.println(http.getString());
    }

    http.end();
  }

  delay(2000);
}