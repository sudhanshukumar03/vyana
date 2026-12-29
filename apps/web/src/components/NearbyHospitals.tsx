import {useEffect, useRef, useState, type FormEvent, type Ref} from 'react';
import {Crosshair, ExternalLink, MapPin, Navigation, Phone, Search} from 'lucide-react';
import {fetchHospitalsWithGeoapify, geocodeSearchWithGeoapify, reverseGeocodeWithGeoapify} from '../services/geoapify';
import {fetchNinjasHospitals, type HospitalFacility} from '../services/ninjasHospitals';

const searchRadius=15000;
const quickCities=[
  {name:'New Delhi, IN',lat:28.6139,lon:77.209},
  {name:'London, UK',lat:51.5074,lon:-0.1278},
  {name:'New York, US',lat:40.7128,lon:-74.006,ninjas:{city:'New York',state:'NY'}},
  {name:'Chicago, US',lat:41.8781,lon:-87.6298,ninjas:{city:'Chicago',state:'IL'}},
  {name:'Tokyo, JP',lat:35.6769,lon:139.7639},
  {name:'Toronto, CA',lat:43.6532,lon:-79.3832},
  {name:'Sydney, AU',lat:-33.8688,lon:151.2093},
];
type Point={lat:number;lon:number};
type NinjaCity={city?:string;state?:string};
type CareFilter='all'|'hospital'|'clinic'|'24_7';
type View='split'|'list'|'map';
type SearchState='idle'|'locating'|'searching'|'done'|'error';
const filters:{id:CareFilter;label:string}[]=[
  {id:'all',label:'All facilities'},{id:'hospital',label:'Hospitals'},{id:'clinic',label:'Clinics'},{id:'24_7',label:'Listed 24 hours'},
];

const withTimeout=(signal:AbortSignal,ms:number)=>AbortSignal.any([signal,AbortSignal.timeout(ms)]);
const failure='Facility search could not be completed. Try again or search another area.';

function FacilityMap({facility,mapRef}:{facility:HospitalFacility;mapRef:Ref<HTMLDivElement>}) {
  const {lat,lon,name}=facility;
  const embed=new URL('https://www.openstreetmap.org/export/embed.html');
  embed.search=new URLSearchParams({
    bbox:`${Math.max(-180,lon-.026)},${Math.max(-90,lat-.018)},${Math.min(180,lon+.026)},${Math.min(90,lat+.018)}`,
    layer:'mapnik',marker:`${lat},${lon}`,
  }).toString();
  return <div className="hospital-map" ref={mapRef}>
    <div><strong>{name}</strong><a className="review-text-link" href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`} target="_blank" rel="noopener noreferrer">Open map<ExternalLink aria-hidden="true"/></a></div>
    <iframe title={`Interactive map centered on ${name}`} src={embed.href} loading="lazy"/>
  </div>;
}

export function NearbyHospitals() {
  const [facilities,setFacilities]=useState<HospitalFacility[]>([]);
  const [selectedId,setSelectedId]=useState('');
  const [area,setArea]=useState('Choose a location');
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState<CareFilter>('all');
  const [view,setView]=useState<View>('split');
  const [status,setStatus]=useState<SearchState>('idle');
  const [error,setError]=useState('');
  const [accuracy,setAccuracy]=useState<number|null>(null);
  const request=useRef<AbortController|null>(null);
  const mapRef=useRef<HTMLDivElement>(null);
  useEffect(()=>()=>request.current?.abort(),[]);

  function begin(name:string,state:'locating'|'searching') {
    request.current?.abort();
    const controller=new AbortController();
    request.current=controller;
    setArea(name);setStatus(state);setError('');setAccuracy(null);
    setFacilities([]);setSelectedId('');
    return controller.signal;
  }

  function fail(message:string) {
    setStatus('error');
    setError(message);
  }

  async function loadFacilities({lat,lon}:Point,signal:AbortSignal,ninjas?:NinjaCity) {
    try {
      const results=await fetchHospitalsWithGeoapify(lat,lon,searchRadius,withTimeout(signal,10000));
      if(signal.aborted)return;
      setFacilities(results);setSelectedId(results[0]?.id??'');setStatus('done');
      if(ninjas){
        try {
          const extras=await fetchNinjasHospitals(ninjas,lat,lon,withTimeout(signal,6000));
          if(signal.aborted)return;
          const seen=new Set(results.map(row=>row.name.toLowerCase()));
          const nearby=extras.filter(row=>row.distanceKm<=searchRadius/1000&&!seen.has(row.name.toLowerCase()));
          setFacilities([...results,...nearby].sort((a,b)=>a.distanceKm-b.distanceKm));
        } catch {
          // The primary result is already visible.
        }
      }
    } catch {
      if(!signal.aborted)fail(failure);
    }
  }

  function locate() {
    const signal=begin('Current location','locating');
    if(!window.isSecureContext){
      fail('Location access requires HTTPS or localhost. Search by city, postcode or address below.');
      return;
    }
    if(!navigator.geolocation){
      fail('This browser cannot share a location. Search by city, postcode or address below.');
      return;
    }
    navigator.geolocation.getCurrentPosition(position=>{
      if(signal.aborted)return;
      const {latitude:lat,longitude:lon,accuracy:accuracyMeters}=position.coords;
      setAccuracy(Number.isFinite(accuracyMeters)?accuracyMeters:null);setStatus('searching');
      void loadFacilities({lat,lon},signal);
      void reverseGeocodeWithGeoapify(lat,lon,withTimeout(signal,3500)).then(result=>{
        if(!signal.aborted&&result?.formatted)setArea(result.city||result.formatted);
      });
    },reason=>{
      if(signal.aborted)return;
      if(reason.code===1)fail('Location permission was denied. Allow it in your browser or search an area below.');
      else if(reason.code===3)fail('Your device took too long to find its location. Try again or search an area below.');
      else fail('Your device could not determine its location. Try again or search an area below.');
    },{enableHighAccuracy:false,timeout:10000,maximumAge:60000});
  }

  async function search(event:FormEvent) {
    event.preventDefault();
    const text=query.trim();
    if(!text)return;
    const signal=begin(text,'searching');
    try {
      const result=await geocodeSearchWithGeoapify(text,withTimeout(signal,9000));
      if(signal.aborted)return;
      if(!result){
        fail('Location lookup could not be completed. Check the city, postcode or address.');
        return;
      }
      setArea(result.formatted||text);
      await loadFacilities(result,signal,result.countryCode==='US'&&result.city?{city:result.city,state:result.state}:undefined);
    } catch {
      if(!signal.aborted)fail('Location lookup could not be completed. Check the location or try again.');
    }
  }

  const filtered=facilities.filter(facility=>filter==='all'||(filter==='hospital'&&facility.categoryLabel==='Hospital')||
    (filter==='clinic'&&facility.categoryLabel==='Clinic')||(filter==='24_7'&&facility.isOpen24Hours));
  const selected=filtered.find(facility=>facility.id===selectedId)??filtered[0];
  const busy=status==='locating'||status==='searching';

  return <section className="hospital-finder" aria-labelledby="nearby-hospitals-title">
    <header className="hospital-heading">
      <div><h2 id="nearby-hospitals-title">Nearby hospitals and clinics</h2><p>Find listed facilities, phone numbers, and directions for an area.</p></div>
      <button type="button" onClick={locate} disabled={status==='locating'} className="ui-button secondary">
        <Crosshair aria-hidden="true"/>{status==='locating'?'Finding location…':'Use current location'}
      </button>
    </header>
    <form className="hospital-search" onSubmit={search}>
      <div><label htmlFor="hospital-area">City, postcode or address</label><input id="hospital-area" className="ui-input" value={query} onChange={event=>setQuery(event.target.value)} maxLength={200} placeholder="e.g. New Delhi"/></div>
      <button type="submit" disabled={!query.trim()} className="ui-button"><Search aria-hidden="true"/>Find facilities</button>
    </form>
    <details className="hospital-quick"><summary>Search a common city</summary><div>
      {quickCities.map(city=><button type="button" key={city.name} onClick={()=>{
        const signal=begin(city.name,'searching');
        setQuery('');void loadFacilities(city,signal,city.ninjas);
      }}>{city.name}</button>)}
    </div></details>

    {busy&&<p className="hospital-feedback" role="status">{status==='locating'?'Waiting for your device location…':`Searching near ${area}…`}</p>}
    {error&&<p className="hospital-feedback hospital-error" role="alert">{error}</p>}
    {status==='done'&&<>
      <div className="hospital-results-heading">
        <div><h3>Results near {area}</h3><p>{facilities.length} listed within {searchRadius/1000} km{accuracy!==null?` · Location accuracy about ${accuracy>=1000?`${(accuracy/1000).toFixed(1)} km`:`${Math.round(accuracy)} m`}`:''}</p></div>
        {facilities.length>0&&<label>View <select className="ui-input" value={view} onChange={event=>setView(event.target.value as View)}>
          <option value="split">List and map</option><option value="list">List</option><option value="map">Map</option>
        </select></label>}
      </div>
      {facilities.length>0&&<div className="hospital-filters" role="group" aria-label="Filter facilities">
        {filters.map(({id,label})=><button type="button" key={id} aria-pressed={filter===id} onClick={()=>setFilter(id)}>{label}</button>)}
      </div>}
      {selected?<div className={`hospital-results ${view==='split'?'hospital-results-split':''}`}>
        {view==='map'&&<label className="hospital-map-select">Map location<select className="ui-input" value={selected.id} onChange={event=>setSelectedId(event.target.value)}>
          {filtered.map(facility=><option key={facility.id} value={facility.id}>{facility.name}</option>)}
        </select></label>}
        {view!=='map'&&<ul className="hospital-list">
          {filtered.map(facility=>{
            const phone=facility.erPhone.replace(/[^0-9+]/g,'');
            return <li key={facility.id} className={view==='split'&&selected.id===facility.id?'is-selected':undefined}>
              <h4>{facility.name}</h4>
              <p>{facility.categoryLabel} · {facility.distanceKm.toLocaleString()} km from search location</p>
              <p>{facility.address}</p>
              {facility.isOpen24Hours&&<p>Listed 24 hours</p>}
              {facility.type==='emergency'&&<p>Emergency service listed by provider</p>}
              <div className="hospital-facility-actions">
                {phone&&<a href={`tel:${phone}`} aria-label={`Call ${facility.name}`}><Phone aria-hidden="true"/>Call</a>}
                <a href={`https://www.google.com/maps/dir/?api=1&destination=${facility.lat},${facility.lon}`} target="_blank" rel="noopener noreferrer"><Navigation aria-hidden="true"/>Directions</a>
                <button type="button" aria-pressed={view==='split'&&selected.id===facility.id} onClick={()=>{
                  setSelectedId(facility.id);
                  if(view==='list')setView('map');
                  else mapRef.current?.scrollIntoView({block:'nearest'});
                }}><MapPin aria-hidden="true"/>Show on map</button>
              </div>
            </li>;
          })}
        </ul>}
        {view!=='list'&&<FacilityMap facility={selected} mapRef={mapRef}/>}
      </div>:<p className="hospital-feedback" role="status">{facilities.length?'No facilities match this filter.':'No facilities were listed within 15 km. Try another area.'}</p>}
      <p className="hospital-attribution">Listings from Geoapify and, where available, API Ninjas. Confirm hours and emergency services with the facility.</p>
    </>}
  </section>;
}
