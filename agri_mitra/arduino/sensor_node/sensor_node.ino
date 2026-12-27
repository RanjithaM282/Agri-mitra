#include <DHT.h>

// ===== DHT SETTINGS =====
#define DHTPIN 3
#define DHTTYPE DHT11

// ===== SOIL SENSOR =====
#define SOIL_PIN A0

// ===== SOIL CALIBRATION =====
// Provisional calibration from the observed out-of-soil reading (383)
// and the existing wet-soil reference (around 330). Recalibrate for
// accurate percentages using this sensor and soil.

#define SOIL_DRY_VALUE 383
#define SOIL_WET_VALUE 330

DHT dht(DHTPIN, DHTTYPE);

void setup() {
  Serial.begin(9600);
  dht.begin();
  delay(1000);
}

void loop() {

  // ===== READ DHT11 =====
  float temperature = dht.readTemperature();
  float humidity = dht.readHumidity();

  // ===== READ SOIL SENSOR =====
  int soilRaw = analogRead(SOIL_PIN);

  // ===== CALCULATE SOIL MOISTURE =====
  int soilMoisture;

  if (soilRaw >= SOIL_DRY_VALUE) {
    soilMoisture = 0;
  }
  else if (soilRaw <= SOIL_WET_VALUE) {
    soilMoisture = 100;
  }
  else {
    soilMoisture = map(
      soilRaw,
      SOIL_DRY_VALUE,
      SOIL_WET_VALUE,
      0,
      100
    );
  }

  // Safety limit
  soilMoisture = constrain(soilMoisture, 0, 100);

  // ===== VALIDATE DHT DATA =====
  boolean dhtValid =
    !isnan(temperature) &&
    !isnan(humidity);

  // ===== OUTPUT JSON =====

  Serial.print("{");

  Serial.print("\"temperature\":");

  if (dhtValid) {
    Serial.print(temperature);
  } else {
    Serial.print("null");
  }

  Serial.print(",");

  Serial.print("\"humidity\":");

  if (dhtValid) {
    Serial.print(humidity);
  } else {
    Serial.print("null");
  }

  Serial.print(",");

  Serial.print("\"soil_moisture\":");
  Serial.print(soilMoisture);

  Serial.print(",");

  Serial.print("\"soil_raw\":");
  Serial.print(soilRaw);

  Serial.print(",");

  Serial.print("\"dht_valid\":");
  Serial.print(dhtValid ? "true" : "false");

  Serial.print(",");

  Serial.print("\"timestamp\":");
  Serial.print(millis());

  Serial.println("}");

  // ===== NEXT READING =====
  delay(2000);
}