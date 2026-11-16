import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import MapViewport from './MapViewport';
export default function StayMap({ hotel }) {
  const point = hotel.coordenadasGps;
  if (
    !point ||
    !Number.isFinite(point.latitud) ||
    !Number.isFinite(point.longitud) ||
    (point.latitud === 0 && point.longitud === 0)
  )
    return null;
  return (
    <section aria-label="Ubicación de referencia">
      <h3>Ubicación</h3>
      <p className="muted">
        {hotel.direccion}
      </p>
      <MapContainer
        center={[point.latitud, point.longitud]}
        zoom={13}
        scrollWheelZoom={false}
        dragging={false}
        className="stay-location-map"
      >
        <MapViewport />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <CircleMarker center={[point.latitud, point.longitud]} radius={10}>
          <Popup>{hotel.nombre}</Popup>
        </CircleMarker>
      </MapContainer>
    </section>
  );
}
