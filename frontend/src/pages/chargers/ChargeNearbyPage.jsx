import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FaBolt, FaCar, FaCheckCircle, FaClock, FaCompass, FaCrosshairs, FaExclamationTriangle, FaExternalLinkAlt, FaMapMarkerAlt, FaRoute, FaStopCircle } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";

import { EmptyState, ErrorState, Field, LoadingState, PageHeader } from "../../components/ui/UI";
import LocationDropdown from "../../components/ui/LocationDropdown";
import TripRouteMap from "../../components/map/TripRouteMap";
import useResource from "../../hooks/useResource";
import evService, { toList } from "../../services/evService";
import routeService from "../../services/routeService";
import locationService from "../../services/locationService";
import { isConnectorCompatible } from "../../utils/connectorCompatibility";
import { calculateDistanceKm, isValidCoordinate } from "../../utils/geo";

function getDistanceMeters(lat1, lon1, lat2, lon2) {
  if (!isValidCoordinate(lat1, lon1) || !isValidCoordinate(lat2, lon2)) return Infinity;
  const R = 6371e3;
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

const DEFAULT_LAT = 23.0225; // Default Ahmedabad center if no GPS
const DEFAULT_LNG = 72.5714;

function ChargeNearbyPage() {
  const navigate = useNavigate();

  const loader = useCallback(async () => {
    const [vehiclesRes, stationsRes] = await Promise.all([
      evService.vehicles.list(),
      evService.stations.list(),
    ]);
    return {
      vehicles: toList(vehiclesRes),
      stations: toList(stationsRes),
    };
  }, []);

  const { data, loading, error, refresh } = useResource(loader);

  // State
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [userLocation, setUserLocation] = useState(null); // { lat, lng, displayName }
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [manualQuery, setManualQuery] = useState("");
  const [selectedRadius, setSelectedRadius] = useState(10); // km
  const [sortBy, setSortBy] = useState("nearest"); // nearest, available, rated, power, price
  const [showAllStations, setShowAllStations] = useState(false);

  // Selected Station & Route
  const [selectedStation, setSelectedStation] = useState(null);
  const [osrmRoute, setOsrmRoute] = useState(null);
  const [calculatingRoute, setCalculatingRoute] = useState(false);

  // Live Navigation State
  const [isNavigating, setIsNavigating] = useState(false);
  const [livePos, setLivePos] = useState(null);
  const [navGeoError, setNavGeoError] = useState("");
  const [reachedStation, setReachedStation] = useState(false);
  const lastNavRoutedPos = useRef(null);

  // Live GPS Tracking Watcher
  useEffect(() => {
    let watchId = null;

    if (isNavigating) {
      if (navigator.geolocation) {
        watchId = navigator.geolocation.watchPosition(
          (pos) => {
            const newPos = {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              name: "Current GPS Position",
            };
            setLivePos(newPos);
            setUserLocation(newPos);
            setNavGeoError("");
          },
          (err) => {
            let msg = "GPS location error during navigation.";
            if (err.code === err.PERMISSION_DENIED) msg = "Location permission denied.";
            else if (err.code === err.POSITION_UNAVAILABLE) msg = "Position unavailable.";
            else if (err.code === err.TIMEOUT) msg = "GPS timeout.";
            setNavGeoError(msg);
          },
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
        );
      } else {
        setNavGeoError("Browser does not support geolocation.");
      }
    }

    return () => {
      if (watchId !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  }, [isNavigating]);

  // Dynamic Live OSRM Re-Routing during Navigation
  useEffect(() => {
    if (!isNavigating || !livePos || !selectedStation) return;

    if (lastNavRoutedPos.current) {
      const movedM = getDistanceMeters(
        lastNavRoutedPos.current.lat,
        lastNavRoutedPos.current.lng,
        livePos.lat,
        livePos.lng
      );
      if (movedM < 30) return;
    }

    let isSubscribed = true;
    const fetchRoute = async () => {
      try {
        setCalculatingRoute(true);
        const res = await routeService.getDrivingRoute({
          originLatitude: livePos.lat,
          originLongitude: livePos.lng,
          destinationLatitude: selectedStation.lat,
          destinationLongitude: selectedStation.lng,
        });
        if (isSubscribed && res) {
          setOsrmRoute(res);
          lastNavRoutedPos.current = livePos;
        }
      } catch (err) {
        console.warn("OSRM Navigation error:", err);
      } finally {
        if (isSubscribed) setCalculatingRoute(false);
      }
    };

    fetchRoute();
    return () => {
      isSubscribed = false;
    };
  }, [isNavigating, livePos, selectedStation]);

  // Geofenced Arrival Check (within 200m)
  useEffect(() => {
    if (isNavigating && livePos && selectedStation) {
      const distM = getDistanceMeters(
        livePos.lat,
        livePos.lng,
        selectedStation.lat,
        selectedStation.lng
      );
      if (distM <= 200) {
        setReachedStation(true);
      } else {
        setReachedStation(false);
      }
    } else {
      setReachedStation(false);
    }
  }, [isNavigating, livePos, selectedStation]);

  const handleStartNavigation = (station) => {
    setSelectedStation(station);
    setIsNavigating(true);
    lastNavRoutedPos.current = null;
    toast.success(`Started live navigation to ${station.station_name}!`);
    handleViewRoute(station);
  };

  const handleStopNavigation = () => {
    setIsNavigating(false);
    setLivePos(null);
    setReachedStation(false);
    toast.info("Live navigation stopped.");
  };

  const googleMapsUrl = useMemo(() => {
    if (!userLocation || !selectedStation) return "#";
    return `https://www.google.com/maps/dir/?api=1&origin=${userLocation.lat},${userLocation.lng}&destination=${selectedStation.lat},${selectedStation.lng}&travelmode=driving`;
  }, [userLocation, selectedStation]);

  // Synchronize initial vehicle
  useEffect(() => {
    if (data?.vehicles?.length && !selectedVehicleId) {
      setSelectedVehicleId(String(data.vehicles[0].id));
    }
  }, [data?.vehicles, selectedVehicleId]);

  const selectedVehicle = useMemo(() => {
    if (!data?.vehicles?.length || !selectedVehicleId) return null;
    return data.vehicles.find((v) => String(v.id) === String(selectedVehicleId)) || data.vehicles[0];
  }, [data?.vehicles, selectedVehicleId]);

  // Request Browser Geolocation
  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocationError("Geolocation is not supported by your browser. Please search your area manually.");
      return;
    }

    setLocating(true);
    setLocationError("");

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;

        let name = "Current Location";
        try {
          const results = await locationService.searchLocations(`${lat}, ${lng}`);
          if (results && results.length) {
            name = results[0].displayName || results[0].name;
          }
        } catch {
          // Keep coordinates even if reverse geocoding fails
        }

        setUserLocation({ lat, lng, name });
        setLocating(false);
        toast.success("Current location updated!");
      },
      (err) => {
        setLocating(false);
        let msg = "Location access was denied or unavailable. Please search your area manually.";
        if (err.code === err.PERMISSION_DENIED) {
          msg = "Location access is needed to find nearby stations. You can search an area manually instead.";
        }
        setLocationError(msg);
        toast.error("Could not fetch location.");
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  // Default initial location if none set
  useEffect(() => {
    if (!userLocation && !locationError) {
      setUserLocation({ lat: DEFAULT_LAT, lng: DEFAULT_LNG, name: "Ahmedabad (Default Area)" });
    }
  }, [userLocation, locationError]);

  // Calculate Nearby Stations with Haversine Ranking & Filtering
  const filteredNearbyStations = useMemo(() => {
    if (!data?.stations?.length || !userLocation || !selectedVehicle) return [];

    return data.stations
      .map((st) => {
        const lat = Number(st.latitude);
        const lng = Number(st.longitude);

        if (isNaN(lat) || isNaN(lng)) return null;

        const distanceKm = calculateDistanceKm(
          userLocation.lat,
          userLocation.lng,
          lat,
          lng
        );

        const chargers = Array.isArray(st.chargers) ? st.chargers : [];
        const compatibleChargers = chargers.filter((c) =>
          isConnectorCompatible(selectedVehicle.connector_type, c.connector_type)
        );
        const availableCompatibleChargers = compatibleChargers.filter(
          (c) => c.status === "AVAILABLE"
        );

        const maxPower = compatibleChargers.reduce(
          (max, c) => Math.max(max, Number(c.power_output_kw) || 0),
          0
        );

        const minPrice = compatibleChargers.reduce(
          (min, c) => Math.min(min, Number(c.price_per_kwh) || 999),
          999
        );

        return {
          ...st,
          lat,
          lng,
          distanceKm: Number(distanceKm.toFixed(1)),
          compatibleChargersCount: compatibleChargers.length,
          availableCompatibleCount: availableCompatibleChargers.length,
          bestCharger: availableCompatibleChargers[0] || compatibleChargers[0] || null,
          maxPower,
          minPrice: minPrice === 999 ? 0 : minPrice,
        };
      })
      .filter((st) => {
        if (!st) return false;
        if (st.distanceKm > selectedRadius) return false;
        if (!showAllStations) {
          if (st.status !== "OPEN") return false;
          if (st.compatibleChargersCount === 0) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "nearest") return a.distanceKm - b.distanceKm;
        if (sortBy === "available") return b.availableCompatibleCount - a.availableCompatibleCount;
        if (sortBy === "rated") return (Number(b.rating) || 0) - (Number(a.rating) || 0);
        if (sortBy === "power") return b.maxPower - a.maxPower;
        if (sortBy === "price") return a.minPrice - b.minPrice;
        return a.distanceKm - b.distanceKm;
      });
  }, [data?.stations, userLocation, selectedVehicle, selectedRadius, showAllStations, sortBy]);

  // Request OSRM Driving Route to Selected Station
  const handleViewRoute = async (station) => {
    setSelectedStation(station);
    if (!userLocation) return;

    setCalculatingRoute(true);
    setOsrmRoute(null);

    try {
      const res = await routeService.getDrivingRoute({
        originLatitude: userLocation.lat,
        originLongitude: userLocation.lng,
        destinationLatitude: station.lat,
        destinationLongitude: station.lng,
      });
      if (res) {
        setOsrmRoute(res);
        toast.success(`Driving route: ${res.distance_km} km (${res.duration_minutes} min)`);
      }
    } catch (err) {
      toast.error("Could not calculate road route.");
    } finally {
      setCalculatingRoute(false);
    }
  };

  // Direct Booking Handler
  const handleBookCharger = (station, charger) => {
    if (!selectedVehicle) {
      toast.error("Please select a vehicle first.");
      return;
    }
    const chargerId = charger ? charger.id : station.bestCharger?.id || "";
    navigate(`/bookings?station=${station.id}&charger=${chargerId}&vehicle=${selectedVehicle.id}&mode=nearby`);
  };

  if (loading) return <LoadingState label="Finding nearby charging stations..." />;
  if (error) return <ErrorState message={error} onRetry={refresh} />;

  return (
    <section className="charge-nearby-page">
      <PageHeader
        eyebrow="Direct Charging Discovery"
        title="Charge Nearby"
        description="Find an available compatible charger near your current location without planning a road trip."
      />

      {/* 1. Search & Filter Panel */}
      <div className="charge-nearby-filter-panel">
        
        {/* Vehicle Selector Panel */}
        <div className="vehicle-selector-panel">
          <div className="vehicle-selector-header">
            <FaCar style={{ color: "var(--primary, #ff5722)" }} /> Selected Vehicle (Connector Matching)
          </div>

          <Field full>
            <select
              value={selectedVehicleId}
              onChange={(e) => setSelectedVehicleId(e.target.value)}
              style={{ width: "100%", padding: "10px 14px", borderRadius: "10px", background: "rgba(14, 23, 36, 0.9)", color: "#f8fafc", border: "1px solid rgba(148, 163, 184, 0.2)" }}
            >
              {(data?.vehicles || []).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.brand} {v.model} ({v.registration_number}) — Connector: {v.connector_type} ({v.current_battery_percentage}%)
                </option>
              ))}
            </select>
          </Field>

          {selectedVehicle && (
            <div className="vehicle-chip-bar">
              <div className="vehicle-chip-item">
                <span>Vehicle:</span> <strong>{selectedVehicle.brand} {selectedVehicle.model}</strong>
              </div>
              <div className="vehicle-chip-item">
                <span>Reg:</span> <strong>{selectedVehicle.registration_number}</strong>
              </div>
              <div className="vehicle-chip-badge">
                Connector: {selectedVehicle.connector_type}
              </div>
              <div className="vehicle-chip-item">
                <span>Battery:</span> <strong>{selectedVehicle.current_battery_percentage}%</strong>
              </div>
            </div>
          )}
        </div>

        {/* Filter Controls Row Grid */}
        <div className="charge-nearby-filters">
          
          {/* Location Controls */}
          <Field label="Location Source">
            <div className="location-control-group">
              <button
                className="secondary-button"
                onClick={handleUseCurrentLocation}
                disabled={locating}
                type="button"
              >
                <FaCrosshairs /> {locating ? "Locating..." : "Use My Location"}
              </button>

              <div style={{ flexGrow: 1, minWidth: "160px" }}>
                <LocationDropdown
                  placeholder="Search city or area..."
                  value={manualQuery}
                  onChange={setManualQuery}
                  onSelectLocation={(loc) => {
                    setUserLocation({ lat: loc.lat, lng: loc.lng, name: loc.displayName || loc.name });
                    setLocationError("");
                    setOsrmRoute(null);
                    setSelectedStation(null);
                  }}
                  selectedLocation={userLocation}
                />
              </div>
            </div>
          </Field>

          {/* Radius Selector */}
          <Field label="Search Radius">
            <select value={selectedRadius} onChange={(e) => setSelectedRadius(Number(e.target.value))}>
              <option value={5}>5 km</option>
              <option value={10}>10 km (Default)</option>
              <option value={25}>25 km</option>
              <option value={50}>50 km</option>
            </select>
          </Field>

          {/* Sort Selector */}
          <Field label="Sort By">
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="nearest">Nearest First</option>
              <option value="available">Most Available</option>
              <option value="rated">Highest Rated</option>
              <option value="power">Fastest kW</option>
              <option value="price">Lowest Price</option>
            </select>
          </Field>
        </div>

        {/* Active Location Card */}
        {locationError ? (
          <div className="inline-alert error" style={{ padding: "10px 14px", borderRadius: "10px", background: "rgba(239, 68, 68, 0.15)", color: "#fca5a5", border: "1px solid rgba(239, 68, 68, 0.3)", fontSize: "13px" }}>
            {locationError}
          </div>
        ) : userLocation ? (
          <div className="active-location-card">
            <FaMapMarkerAlt />
            <div>
              <span>Active location: </span>
              <strong>{userLocation.name}</strong>{" "}
              <small>({userLocation.lat.toFixed(4)}, {userLocation.lng.toFixed(4)})</small>
            </div>
          </div>
        ) : null}

      </div>

      {/* Live Navigation Banner */}
      {isNavigating && selectedStation && (
        <div style={{ background: "rgba(2, 132, 199, 0.15)", border: "1px solid rgba(2, 132, 199, 0.4)", color: "#7dd3fc", padding: "16px 20px", borderRadius: "14px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "12px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <FaCompass style={{ fontSize: "1.8rem", color: "#38bdf8" }} />
            <div>
              <strong style={{ fontSize: "1.05rem", color: "#f0f9ff", display: "block" }}>
                Live Navigation Active ➜ {selectedStation.station_name}
              </strong>
              <span style={{ fontSize: "0.85rem", color: "#bae6fd" }}>
                {osrmRoute ? (
                  <>Remaining Distance: <strong>{osrmRoute.distance_km} km</strong> · Est. Driving Time: <strong>{osrmRoute.duration_minutes} min</strong></>
                ) : (
                  "Acquiring live OSRM route..."
                )}
              </span>
            </div>
          </div>
          <div style={{ display: "flex", gap: "10px" }}>
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="secondary-button btn-sm"
              style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
            >
              <FaExternalLinkAlt aria-hidden="true" /> Open Google Maps
            </a>
            <button
              className="danger-button btn-sm"
              onClick={handleStopNavigation}
              type="button"
              style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
            >
              <FaStopCircle aria-hidden="true" /> Stop Navigation
            </button>
          </div>
        </div>
      )}

      {/* Geofenced Arrival Check */}
      {reachedStation && selectedStation && (
        <div style={{ background: "rgba(34, 197, 94, 0.2)", border: "1px solid rgba(34, 197, 94, 0.5)", color: "#86efac", padding: "16px 20px", borderRadius: "14px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "12px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <FaCheckCircle style={{ fontSize: "1.8rem", color: "#4ade80" }} />
            <div>
              <strong style={{ fontSize: "1.1rem", color: "#f0fdf4", display: "block" }}>You have arrived at {selectedStation.station_name}!</strong>
              <span style={{ fontSize: "0.85rem", color: "#bbf7d0" }}>{selectedStation.address}, {selectedStation.city}</span>
            </div>
          </div>
          <button
            className="primary-button"
            onClick={() => handleBookCharger(selectedStation)}
            type="button"
            style={{ background: "#16a34a" }}
          >
            Book Charger Now ⚡
          </button>
        </div>
      )}

      {/* 2. Results Header */}
      <div className="charge-nearby-results-header">
        <div>
          <h2 className="results-header-title">Nearby Compatible Stations</h2>
          <p className="results-header-sub">{filteredNearbyStations.length} stations found within {selectedRadius} km</p>
        </div>

        <label style={{ fontSize: "0.85rem", cursor: "pointer", display: "flex", alignItems: "center", gap: "8px", color: "#cbd5e1" }}>
          <input
            type="checkbox"
            checked={showAllStations}
            onChange={(e) => setShowAllStations(e.target.checked)}
          />
          Show all stations (including occupied/closed)
        </label>
      </div>

      {/* 3. Main Content Grid: Results List (Left) + Sticky Map (Right) */}
      <div className="charge-nearby-content">
        
        {/* Left Column: Station Cards List */}
        <div className="station-results-list">
          {filteredNearbyStations.length ? (
            filteredNearbyStations.map((station) => {
              const isSelected = selectedStation?.id === station.id;
              const hasAvailableCharger = station.availableCompatibleCount > 0;

              return (
                <article
                  key={station.id}
                  className={`station-result-card ${isSelected ? "station-result-card--selected" : ""}`}
                  onClick={() => setSelectedStation(station)}
                >
                  {/* Header: Name, Address, Distance Badge */}
                  <div className="station-result-header">
                    <div>
                      <h3 className="station-result-title">{station.station_name}</h3>
                      <p className="station-result-address">{station.address}, {station.city}</p>
                    </div>
                    <span className="station-distance-badge">
                      {station.distanceKm} km away
                    </span>
                  </div>

                  {/* Metric Chips */}
                  <div className="station-metrics">
                    <span className={`station-metric-chip ${hasAvailableCharger ? "available-green" : "available-red"}`}>
                      <FaBolt /> {hasAvailableCharger ? `${station.availableCompatibleCount} / ${station.compatibleChargersCount} Available` : "No Charger Available"}
                    </span>
                    <span className="station-metric-chip">
                      <FaCar /> {selectedVehicle?.connector_type}
                    </span>
                    <span className="station-metric-chip">
                      Power: <strong>{station.maxPower} kW</strong>
                    </span>
                    <span className="station-metric-chip">
                      Price: <strong>₹{station.minPrice}/kWh</strong>
                    </span>
                    {station.rating && (
                      <span className="station-metric-chip" style={{ color: "#f59e0b" }}>
                        ★ <strong>{station.rating}</strong>
                      </span>
                    )}
                  </div>

                  {/* Queue Wait Warning */}
                  {station.predicted_wait_time > 0 && (
                    <div className="station-queue-alert">
                      <FaClock /> Estimated queue wait: <strong>{station.predicted_wait_time} minutes</strong>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="station-actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      className="secondary-button btn-sm"
                      onClick={() => handleViewRoute(station)}
                      disabled={calculatingRoute && isSelected}
                      type="button"
                    >
                      <FaRoute aria-hidden="true" /> {calculatingRoute && isSelected ? "Calculating..." : "View Route"}
                    </button>

                    <button
                      className="primary-button btn-sm btn-nav-blue"
                      onClick={() => handleStartNavigation(station)}
                      type="button"
                    >
                      <FaCompass aria-hidden="true" /> {isNavigating && isSelected ? "Navigating Live..." : "Live Navigation"}
                    </button>

                    <button
                      className="primary-button btn-sm"
                      onClick={() => handleBookCharger(station)}
                      type="button"
                      disabled={!hasAvailableCharger}
                      title={!hasAvailableCharger ? "All compatible chargers are currently occupied." : "Book charger now"}
                    >
                      {hasAvailableCharger ? "Book Charger" : "No Charger Available"}
                    </button>
                  </div>

                  {/* OSRM Driving Route Summary */}
                  {isSelected && osrmRoute && (
                    <div style={{ marginTop: "10px", padding: "10px 14px", background: "rgba(14, 23, 36, 0.7)", borderRadius: "10px", fontSize: "12px", border: "1px solid rgba(59, 130, 246, 0.2)", color: "#cbd5e1" }}>
                      🚗 <strong>Road Route Summary:</strong> {osrmRoute.distance_km} km · Est. driving time {osrmRoute.duration_minutes} min
                    </div>
                  )}
                </article>
              );
            })
          ) : (
            <EmptyState
              title="No compatible charging stations nearby"
              message={`No OPEN stations with available ${selectedVehicle?.connector_type || ""} chargers were found within ${selectedRadius} km.`}
              action={
                <button className="secondary-button" onClick={() => setSelectedRadius(selectedRadius * 2)} type="button">
                  Expand Radius to {selectedRadius * 2} km
                </button>
              }
            />
          )}
        </div>

        {/* Right Column: Sticky Map Panel */}
        <div className="charge-nearby-map-panel">
          <TripRouteMap
            origin={userLocation ? { lat: userLocation.lat, lng: userLocation.lng, name: userLocation.name } : null}
            destination={selectedStation ? { lat: selectedStation.lat, lng: selectedStation.lng, name: selectedStation.station_name } : null}
            candidateStations={filteredNearbyStations}
            selectedStationId={selectedStation?.id}
            onSelectStation={(station) => handleViewRoute(station)}
            routeGeometry={osrmRoute?.geometry}
          />
        </div>

      </div>
    </section>
  );
}

export default ChargeNearbyPage;
