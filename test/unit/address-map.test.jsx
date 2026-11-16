// @vitest-environment jsdom
import {it,expect,vi,afterEach} from 'vitest';
import {render,screen,fireEvent,cleanup,act} from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
const mocks=vi.hoisted(()=>({api:vi.fn(),events:null}));
vi.mock('../../frontend/src/api',()=>({api:mocks.api}));
vi.mock('../../frontend/src/MapViewport',()=>({default:()=>null}));
vi.mock('react-leaflet',()=>({MapContainer:({children})=><div>{children}</div>,TileLayer:()=>null,Marker:()=>null,useMap:()=>({setView:vi.fn()}),useMapEvents:events=>{mocks.events=events;}}));
import AddressMap from '../../frontend/src/AddressMap';
afterEach(()=>{cleanup();vi.useRealTimers();});
it('seleccionar resultado completa dirección y coordenadas sin otra consulta',async()=>{
 const onAddress=vi.fn();mocks.api.mockResolvedValue([{nombre:'Dirección pública extensa',direccion:'Calle Espejo, Quito',latitud:-.22,longitud:-78.51}]);
 const {container}=render(<form><input name="direccion" defaultValue="Calle Espejo"/><input name="cityId" defaultValue="Quito"/><AddressMap onAddress={onAddress}/></form>);
 fireEvent.click(screen.getByRole('button',{name:'Buscar dirección en el mapa'}));
 fireEvent.click(await screen.findByRole('button',{name:'Dirección pública extensa'}));
 expect(onAddress).toHaveBeenCalledWith('Calle Espejo, Quito');expect(container.querySelector('[name=latitud]').value).toBe('-0.22');expect(mocks.api).toHaveBeenCalledTimes(1);
});
it('clics rápidos solo consultan el último punto y no permiten que una respuesta anterior reemplace la dirección',async()=>{
 vi.useFakeTimers();const onAddress=vi.fn();let resolveFirst;
 mocks.api.mockImplementationOnce(()=>new Promise(resolve=>{resolveFirst=resolve;})).mockResolvedValueOnce([{direccion:'Segunda calle, Quito',calle:'Segunda calle'}]);
 render(<AddressMap onAddress={onAddress}/>);
 act(()=>{mocks.events.click({latlng:{lat:-.1,lng:-78.1}});mocks.events.click({latlng:{lat:-.2,lng:-78.2}});});
 await act(async()=>{await vi.advanceTimersByTimeAsync(1200);});expect(mocks.api).toHaveBeenCalledTimes(1);expect(mocks.api).toHaveBeenLastCalledWith('admin/geocode',{latitud:-.2,longitud:-78.2});
 act(()=>mocks.events.click({latlng:{lat:-.3,lng:-78.3}}));await act(async()=>{await vi.advanceTimersByTimeAsync(1200);});
 expect(onAddress).toHaveBeenLastCalledWith('Segunda calle, Quito');await act(async()=>resolveFirst([{direccion:'Calle anterior',calle:'Calle anterior'}]));expect(onAddress).not.toHaveBeenCalledWith('Calle anterior');
});
