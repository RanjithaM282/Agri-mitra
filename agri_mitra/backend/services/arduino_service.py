"""Arduino sensor integration service.

Manages serial communication with Arduino sensor node and validates/stores readings.
"""

import json
import logging
import os
import re
import threading
import time
from datetime import datetime, timedelta
from typing import Callable, Optional

try:
    import serial
    import serial.tools.list_ports
    HAS_SERIAL = True
except ImportError:
    HAS_SERIAL = False

log = logging.getLogger(__name__)

# Arduino connection state enum
class ConnectionState:
    CONNECTED = "connected"
    WAITING = "waiting"
    DISCONNECTED = "disconnected"
    ERROR = "error"


class ArduinoSensor:
    """Manages Arduino serial connection and sensor data reading."""

    def __init__(
        self,
        port: Optional[str] = None,
        baud_rate: int = 9600,
        timeout: float = 2.0,
        on_reading: Optional[Callable[[dict], None]] = None,
    ):
        """Initialize Arduino sensor connection.

        Args:
            port: Serial port (e.g. "COM3" or "/dev/ttyUSB0"). If None, auto-discover.
            baud_rate: Baud rate for serial communication (default 9600).
            timeout: Serial read timeout in seconds.
        """
        self.port = port
        self.baud_rate = baud_rate
        self.timeout = timeout
        
        self._ser = None
        self._state = ConnectionState.DISCONNECTED
        self._last_reading = None
        self._last_reading_time = None
        self._last_serial_line = None
        self._last_serial_line_time = None
        self._dht_error = None
        self._last_error = None
        self._lock = threading.Lock()
        self._connect_lock = threading.Lock()
        self._reader_thread = None
        self._stop_event = threading.Event()
        self._line_buffer = ""
        self._on_reading = on_reading
        self._pending_reading = {
            "temperature": None,
            "humidity": None,
            "soil_moisture": None,
        }

    def connect(self) -> bool:
        """Establish serial connection to Arduino.

        Returns:
            True if connection successful, False otherwise.
        """
        if not HAS_SERIAL:
            self._state = ConnectionState.ERROR
            self._last_error = "pyserial not installed. Install: pip install pyserial"
            log.error(self._last_error)
            return False

        with self._connect_lock:
            if self._ser and self._ser.is_open:
                if not self._reader_thread or not self._reader_thread.is_alive():
                    self._start_reader()
                return True

            try:
                target_port = self.port or self._auto_discover_port()
                if not target_port:
                    self._state = ConnectionState.WAITING
                    self._last_error = (
                        "No Arduino port found. Connect Arduino and check ARDUINO_PORT config."
                    )
                    log.warning(self._last_error)
                    return False

                try:
                    self._ser = serial.Serial(target_port, self.baud_rate, timeout=self.timeout)
                    self.port = target_port
                except Exception as port_err:
                    # Fallback to auto-discovery if configured port moved
                    discovered = self._auto_discover_port()
                    if discovered and discovered != target_port:
                        self._ser = serial.Serial(discovered, self.baud_rate, timeout=self.timeout)
                        self.port = discovered
                    else:
                        raise port_err

                time.sleep(1)

                self._state = ConnectionState.WAITING
                self._last_error = None
                log.info(f"Connected to Arduino on {self.port} at {self.baud_rate} baud")
                print(
                    f"[Arduino] Connected on {self.port} at {self.baud_rate} baud.",
                    flush=True,
                )
                self._start_reader()
                return True
            except Exception as e:
                self._state = ConnectionState.ERROR
                self._last_error = str(e)
                log.error(f"Failed to connect to Arduino: {e}")
                return False

    def _start_reader(self):
        if self._reader_thread and self._reader_thread.is_alive():
            return
        self._stop_event.clear()
        self._reader_thread = threading.Thread(target=self._reader_loop, daemon=True)
        self._reader_thread.start()

    def set_reading_callback(self, on_reading: Callable[[dict], None]):
        """Set a callback for validated readings."""
        self._on_reading = on_reading

    def disconnect(self):
        """Disconnect from Arduino."""
        self._stop_event.set()
        if self._reader_thread:
            self._reader_thread.join(timeout=2)
        
        if self._ser and self._ser.is_open:
            self._ser.close()
        
        self._state = ConnectionState.DISCONNECTED
        log.info("Disconnected from Arduino")

    def reconnect(self) -> bool:
        """Attempt to reconnect to Arduino."""
        self.disconnect()
        time.sleep(1)
        return self.connect()

    def get_latest_reading(self) -> Optional[dict]:
        """Get the most recent sensor reading.

        Returns:
            Dict with temperature, humidity, soil_moisture, or None if no valid reading.
        """
        with self._lock:
            return self._last_reading.copy() if self._last_reading else None

    def get_status(self) -> dict:
        """Get current connection status.

        Returns:
            Dict with connection state, last reading time, and any error.
        """
        with self._lock:
            fresh = bool(
                self._last_reading_time
                and datetime.utcnow() - self._last_reading_time <= timedelta(seconds=30)
            )
            port_connected = bool(self._ser and self._ser.is_open)
            return {
                "connected": fresh,
                "port_connected": port_connected,
                "fresh": fresh,
                "status": ConnectionState.CONNECTED if fresh else ConnectionState.WAITING,
                "reading": self._last_reading.copy() if fresh and self._last_reading else None,
                "last_reading_at": self._last_reading_time.isoformat() if self._last_reading_time else None,
                "last_serial_line": self._last_serial_line,
                "last_serial_line_at": (
                    self._last_serial_line_time.isoformat()
                    if self._last_serial_line_time else None
                ),
                "dht_error": self._dht_error,
                "last_error": self._last_error,
                "port": self.port,
                "baud_rate": self.baud_rate,
            }

    def _auto_discover_port(self) -> Optional[str]:
        """Auto-discover Arduino port by checking available serial ports."""
        try:
            ports = serial.tools.list_ports.comports()
            for port in ports:
                # Look for Arduino (common USB VID/PID or port description)
                if any(name in port.description.lower() for name in ["arduino", "ch340", "ftdi"]):
                    log.info(f"Auto-discovered Arduino on {port.device}")
                    return port.device
            # Fallback: return first available port
            if ports:
                log.warning(f"No Arduino-specific port found. Using {ports[0].device}")
                return ports[0].device
        except Exception as e:
            log.warning(f"Auto-discovery failed: {e}")
        return None

    def _reader_loop(self):
        """Background thread that reads serial data and processes readings."""
        reconnect_delay = 5
        while not self._stop_event.is_set():
            if not self._ser or not self._ser.is_open:
                with self._lock:
                    was_connected = self._state == ConnectionState.CONNECTED
                    self._state = ConnectionState.WAITING
                if was_connected:
                    log.warning(f"Serial connection lost. Attempting reconnect in {reconnect_delay}s...")
                time.sleep(reconnect_delay)
                if self.connect():
                    reconnect_delay = 3  # Reset delay on success
                else:
                    reconnect_delay = 3  # Retry quickly after USB reconnect
                continue

            try:
                if self._ser.in_waiting:
                    # Read available bytes
                    data = self._ser.read(self._ser.in_waiting).decode('utf-8', errors='ignore')
                    self._line_buffer += data

                    # Process complete lines
                    while '\n' in self._line_buffer:
                        line, self._line_buffer = self._line_buffer.split('\n', 1)
                        line = line.strip()
                        if line:
                            with self._lock:
                                self._last_serial_line = line[:200]
                                self._last_serial_line_time = datetime.utcnow()
                            print(f"[Arduino Serial] {line[:200]}", flush=True)
                            self._process_line(line)
                else:
                    time.sleep(0.1)  # Small sleep to prevent busy-wait
            except Exception as e:
                with self._lock:
                    self._state = ConnectionState.WAITING
                    self._last_error = str(e)
                log.error(f"Serial read error: {e}")
                try:
                    self._ser.close()
                except Exception:
                    log.exception("Failed to close serial port after a read error")
                time.sleep(reconnect_delay)

    def _process_line(self, line: str):
        """Process a single line from Arduino.

        Expected format: JSON object with temperature, humidity, soil_moisture.
        """
        try:
            data = json.loads(line)
            if not isinstance(data, dict):
                self._process_labeled_line(line)
                return

            # Validate and extract sensor values
            temp = data.get("temperature")
            humidity = data.get("humidity")
            soil_moisture = data.get("soil_moisture")
            dht_valid = data.get("dht_valid", temp is not None and humidity is not None)
            dht_error = None
            if not dht_valid or temp is None or humidity is None:
                dht_error = (
                    "DHT sensor returned no temperature/humidity. Check DHT11 "
                    "power, ground, data wiring, and the configured data pin."
                )
            with self._lock:
                previous_dht_error = self._dht_error
                self._dht_error = dht_error
            if dht_error and dht_error != previous_dht_error:
                log.warning(dht_error)
                print(f"[Arduino] DHT error: {dht_error}", flush=True)
            elif previous_dht_error and not dht_error:
                print("[Arduino] DHT sensor readings recovered.", flush=True)

            # Validate ranges
            errors = []
            if dht_valid:
                if temp is not None and (not isinstance(temp, (int, float)) or not -40 <= temp <= 80):
                    errors.append(f"Temperature out of range: {temp}")
                if humidity is not None and (not isinstance(humidity, (int, float)) or not 0 <= humidity <= 100):
                    errors.append(f"Humidity out of range: {humidity}")
            else:
                # DHT sensor failed, mark values as invalid
                temp = None
                humidity = None

            if soil_moisture is not None:
                if not isinstance(soil_moisture, (int, float)) or not 0 <= soil_moisture <= 100:
                    errors.append(f"Soil moisture out of range: {soil_moisture}")

            if errors:
                log.warning(f"Sensor validation error: {'; '.join(errors)}")
                return

            # Store reading if we have at least one valid sensor value
            if temp is not None or humidity is not None or soil_moisture is not None:
                self._record_reading(temp, humidity, soil_moisture)
        except json.JSONDecodeError as e:
            if not self._process_labeled_line(line):
                log.debug(f"Unrecognized serial output from Arduino: {line[:100]}... ({e})")
        except Exception as e:
            log.error(f"Error processing sensor line: {e}")

    def _process_labeled_line(self, line: str) -> bool:
        if re.search(r"\bDHT\s+Error\b", line, re.IGNORECASE):
            message = (
                "DHT Error reported by Arduino. Check DHT11 power, ground, "
                "data wire, and the sketch's configured data pin."
            )
            with self._lock:
                self._dht_error = message
                soil_moisture = self._pending_reading["soil_moisture"]
                self._pending_reading = {
                    "temperature": None,
                    "humidity": None,
                    "soil_moisture": None,
                }
            if message:
                log.warning(message)
                print(f"[Arduino] {message}", flush=True)
            if soil_moisture is not None:
                self._record_reading(None, None, soil_moisture)
            return True

        match = re.search(
            r"\b(temperature|humidity|soil\s+moisture)\s*:\s*(-?\d+(?:\.\d+)?)",
            line,
            re.IGNORECASE,
        )
        if not match:
            return False

        field = re.sub(r"\s+", "_", match.group(1).lower())
        value = float(match.group(2))
        limits = {
            "temperature": (-40, 80),
            "humidity": (0, 100),
            "soil_moisture": (0, 100),
        }
        minimum, maximum = limits[field]
        if not minimum <= value <= maximum:
            log.warning(f"Sensor validation error: {field} out of range: {value}")
            return True

        with self._lock:
            self._pending_reading[field] = value
            if not all(value is not None for value in self._pending_reading.values()):
                return True
            reading = self._pending_reading.copy()
            self._pending_reading = {
                "temperature": None,
                "humidity": None,
                "soil_moisture": None,
            }
            previous_dht_error = self._dht_error
            self._dht_error = None

        if previous_dht_error:
            print("[Arduino] DHT sensor readings recovered.", flush=True)

        self._record_reading(
            reading["temperature"],
            reading["humidity"],
            reading["soil_moisture"],
        )
        return True

    def _record_reading(self, temperature, humidity, soil_moisture):
        with self._lock:
            self._last_reading = {
                "temperature": float(temperature) if temperature is not None else None,
                "humidity": float(humidity) if humidity is not None else None,
                "soil_moisture": float(soil_moisture) if soil_moisture is not None else None,
            }
            self._last_reading_time = datetime.utcnow()
            self._state = ConnectionState.CONNECTED
            self._last_error = None
            reading = self._last_reading.copy()
            recorded_at = self._last_reading_time

        print(
            f"[Arduino Sensor] {recorded_at.isoformat(timespec='seconds')} | "
            f"temperature={reading['temperature']} C | "
            f"humidity={reading['humidity']}% | "
            f"soil_moisture={reading['soil_moisture']}%",
            flush=True,
        )
        log.info(f"Sensor reading: {reading}")
        if self._on_reading:
            try:
                self._on_reading(reading)
            except Exception:
                log.exception("Failed to persist Arduino sensor reading")


# Global Arduino instance
_arduino_instance = None
_arduino_lock = threading.Lock()


def get_arduino() -> ArduinoSensor:
    """Get or create the global Arduino sensor instance."""
    global _arduino_instance
    if _arduino_instance is None:
        with _arduino_lock:
            if _arduino_instance is None:
                port = os.environ.get("ARDUINO_PORT")
                baud = int(os.environ.get("ARDUINO_BAUD_RATE", "9600"))
                _arduino_instance = ArduinoSensor(port=port, baud_rate=baud)
    return _arduino_instance


def init_arduino(on_reading: Optional[Callable[[dict], None]] = None) -> bool:
    """Initialize Arduino connection."""
    arduino = get_arduino()
    if on_reading:
        arduino.set_reading_callback(on_reading)
    if not arduino.connect():
        message = arduino.get_status().get('last_error') or 'serial port unavailable'
        print(f"[Arduino] Not connected: {message}", flush=True)
        log.warning("Arduino connection failed on startup. Retrying in the background.")
        arduino._start_reader()
        return False
    return True


def shutdown_arduino():
    """Shutdown Arduino connection."""
    global _arduino_instance
    if _arduino_instance:
        _arduino_instance.disconnect()
        _arduino_instance = None
