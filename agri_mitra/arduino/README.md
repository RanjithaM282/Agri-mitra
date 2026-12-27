# Arduino Sensor Node

The USB serial sensor sketch is `sensor_node/sensor_node.ino`. It reads a DHT11
and an analog soil-moisture sensor and prints one JSON reading every two seconds.

## Setup

1. In Arduino IDE, install the `DHT sensor library` and its `Adafruit Unified
   Sensor` dependency.
2. Connect the DHT11 data pin to digital pin 3 and the soil sensor analog output
   to A0. Connect sensor power and ground to the board as appropriate.
3. Select the board and its USB port in Arduino IDE, then upload the sketch.
4. Close Arduino IDE's Serial Monitor. Only one program can own the USB serial
   port at a time.
5. In `backend/.env`, set `ARDUINO_PORT` to the board's port (for example,
   `COM3`) and `ARDUINO_BAUD_RATE=9600`.
6. Install the backend dependencies with `pip install -r requirements.txt` and
   start the Flask backend. With `ARDUINO_AUTO_START=1` (the default), it opens
   the serial connection, retries if the board is not initially available,
   prints readings in the backend terminal, and saves them for each farm.

The dashboard polls saved readings and displays the latest values. If the
terminal reports that the port cannot be opened, verify the selected COM port
in Arduino IDE's **Tools > Port**, close the Serial Monitor, and restart the
backend. Set `ARDUINO_AUTO_START=0` only when using the standalone sensor
bridge instead of the backend's USB serial reader.

The sketch currently uses a provisional soil calibration: raw `383` is treated
as dry air (0%), and raw `330` as wet soil (100%). It also reports `soil_raw`
in each JSON line for checking the sensor. For better accuracy, measure the raw
value with the probe in dry soil and then in thoroughly wet soil, and update
`SOIL_DRY_VALUE` and `SOIL_WET_VALUE` to those readings before uploading again.
