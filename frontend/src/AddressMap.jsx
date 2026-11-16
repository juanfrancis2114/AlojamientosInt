import { useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from 'react-leaflet';
import { divIcon } from 'leaflet';
import { api } from './api';
import MapViewport from './MapViewport';
import 'leaflet/dist/leaflet.css';

const pin = divIcon({className:'address-map-pin',html:'<span style="display:block;width:22px;height:22px;border:3px solid white;border-radius:50%;background:#235d47;box-shadow:0 1px 5px #333"></span>',iconSize:[22,22],iconAnchor:[11,11]});
function Location({ point, select }) {
  const map = useMap();
  useMapEvents({ click: (e) => select({latitud:e.latlng.lat,longitud:e.latlng.lng}) });
  return point ? <Marker icon={pin} draggable position={[point.latitud,point.longitud]} eventHandlers={{add:()=>map.setView([point.latitud,point.longitud],16),dragend:(event)=>{const p=event.target.getLatLng();select({latitud:p.lat,longitud:p.lng});}}} /> : null;
}
export default function AddressMap({ initial, onAddress, onBusy }) {
  const [point,setPoint]=useState(initial||null),[results,setResults]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const timer=useRef(),request=useRef(0);
  useEffect(()=>()=>{clearTimeout(timer.current);request.current++;},[]);
  useEffect(()=>{onBusy?.(busy);},[busy,onBusy]);
  async function search(e){
    clearTimeout(timer.current);const id=++request.current;
    const form=e.currentTarget.form;
    const query=[form.elements.direccion.value,form.elements.cityId.value,'Ecuador'].join(', ');
    setBusy(true);setError('');
    try{const rows=await api('admin/geocode',{query});if(id===request.current){setResults(rows);if(!rows.length)setError('No se encontraron direcciones. Selecciona el punto en el mapa.');}}catch(err){if(id===request.current)setError(err.message);}finally{if(id===request.current)setBusy(false);}
  }
  function choose(p){
    clearTimeout(timer.current);const id=++request.current;
    setPoint(p);setResults([]);setError('');
    if(p.direccion||p.nombre){onAddress?.((p.direccion||p.nombre).slice(0,200));setBusy(false);return;}
    setBusy(true);
    timer.current=setTimeout(async()=>{
      try{
        const rows=await api('admin/geocode',{latitud:p.latitud,longitud:p.longitud});
        if(id!==request.current)return;
        if(rows[0]?.direccion){onAddress?.(rows[0].direccion);if(!rows[0].calle)setError('La zona no tiene una calle registrada. Revisa y completa la dirección sugerida.');}
        else setError('No hay una dirección registrada en este punto. Escríbela en el campo Dirección.');
      }catch(err){if(id===request.current)setError(err.message);}
      finally{if(id===request.current)setBusy(false);}
    },1200);
  }
  return <div className="wide address-map-field">
    <button type="button" className="btn" disabled={busy} onClick={search}>{busy?'Buscando…':'Buscar dirección en el mapa'}</button>
    <p>Pulsa el mapa, mueve el marcador o selecciona un resultado para completar la dirección. Verifica las calles sugeridas antes de guardar.</p>
    {busy&&<p role="status">Consultando dirección…</p>}
    {error&&<p role="alert">{error}</p>}
    {!!results.length&&<ul>{results.map(p=><li key={`${p.latitud},${p.longitud}`}><button type="button" onClick={()=>choose(p)}>{p.nombre}</button></li>)}</ul>}
    <MapContainer className="address-location-map" center={point?[point.latitud,point.longitud]:[-1.8312,-78.1834]} zoom={point?15:6} style={{height:300,width:'100%'}} scrollWheelZoom={false}>
      <MapViewport />
      <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>' />
      <Location key={point?`${point.latitud},${point.longitud}`:'empty'} point={point} select={choose}/>
    </MapContainer>
    <input type="hidden" name="latitud" value={point?.latitud??''}/><input type="hidden" name="longitud" value={point?.longitud??''}/>
    {point&&<p>Ubicación seleccionada: {point.latitud.toFixed(6)}, {point.longitud.toFixed(6)}</p>}
  </div>;
}
