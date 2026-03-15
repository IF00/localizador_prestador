import React, { useState, useEffect, useRef } from "react";
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from "react-leaflet";
import L from "leaflet";
import { Search, MapPin, FileText, Navigation, Loader2, Plus, X, CheckCircle2, AlertCircle, Pencil, Upload, FileJson, FileSpreadsheet } from "lucide-react";
import * as XLSX from "xlsx";

console.log("App rendering...");

// Fix for Leaflet default icon issues using CDN URLs
// --- CUSTOMIZAÇÃO DE ÍCONES ---
// Se quiser mudar o ícone do marcador no mapa, altere as URLs abaixo.
const DefaultIcon = L.icon({
    iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
    shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
    iconSize: [25, 41],
    iconAnchor: [12, 41]
});

L.Marker.prototype.options.icon = DefaultIcon;

interface Provider {
  id: number;
  name: string;
  type: string;
  document: string;
  contact: string;
  service: string;
  address: string;
  latitude: number;
  longitude: number;
  radius: number;
  status: string;
}

// Component to update map view
function ChangeView({ center, zoom }: { center: [number, number]; zoom: number }) {
  const map = useMap();
  map.setView(center, zoom);
  return null;
}

export default function App() {
  console.log("App component rendering...");
  const [searchQuery, setSearchQuery] = useState("");
  const [providers, setProviders] = useState<Provider[]>([]);
  const [allProviders, setAllProviders] = useState<Provider[]>([]);
  const [mapCenter, setMapCenter] = useState<[number, number]>([-23.5505, -46.6333]); // São Paulo default
  const [zoom, setZoom] = useState(13);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Registration/Edit Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProviderId, setEditingProviderId] = useState<number | null>(null);
  const [newProvider, setNewProvider] = useState({
    name: "",
    type: "F",
    document: "",
    contact: "",
    service: "",
    address: "",
    latitude: 0,
    longitude: 0,
    radius: 10,
    status: "Ativo"
  });
  const [isRegistering, setIsRegistering] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isElectron, setIsElectron] = useState(false);

  useEffect(() => {
    // Detect if running in Electron
    const userAgent = navigator.userAgent.toLowerCase();
    if (userAgent.indexOf(' electron/') > -1) {
      setIsElectron(true);
    }
  }, []);

  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371; // Raio da Terra em km
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * (Math.PI / 180)) *
        Math.cos(lat2 * (Math.PI / 180)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const fetchProviders = (lat: number, lng: number) => {
    const activeProviders = allProviders.filter(p => p.status === 'Ativo');
    const filtered = activeProviders.filter(p => {
      const distance = calculateDistance(lat, lng, p.latitude, p.longitude);
      return distance <= p.radius;
    });
    setProviders(filtered);
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setLoading(true);
    setError(null);

    try {
      // Nominatim Geocoding API
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery)}`
      );
      const data = await response.json();

      if (data && data.length > 0) {
        const { lat, lon } = data[0];
        const newLat = parseFloat(lat);
        const newLng = parseFloat(lon);
        
        setMapCenter([newLat, newLng]);
        setZoom(12);
        fetchProviders(newLat, newLng);
      } else {
        setError("Localização não encontrada.");
      }
    } catch (err) {
      console.error(err);
      setError("Erro ao realizar a busca.");
    } finally {
      setLoading(false);
    }
  };

  const openEditModal = (provider: Provider) => {
    setEditingProviderId(provider.id);
    setNewProvider({
      name: provider.name,
      type: provider.type || "F",
      document: provider.document || "",
      contact: provider.contact || "",
      service: provider.service,
      address: provider.address,
      latitude: provider.latitude,
      longitude: provider.longitude,
      radius: provider.radius,
      status: provider.status
    });
    setIsModalOpen(true);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsRegistering(true);
    
    try {
      let latitude = newProvider.latitude;
      let longitude = newProvider.longitude;

      // Se as coordenadas forem 0, tentamos geocodificar pelo endereço
      if (latitude === 0 && longitude === 0) {
        const geoResponse = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(newProvider.address)}`
        );
        const geoData = await geoResponse.json();

        if (geoData && geoData.length > 0) {
          latitude = parseFloat(geoData[0].lat);
          longitude = parseFloat(geoData[0].lon);
        } else {
          alert("Endereço não encontrado e coordenadas não informadas.");
          setIsRegistering(false);
          return;
        }
      }

      let updatedAllProviders: Provider[];

      if (editingProviderId) {
        updatedAllProviders = allProviders.map(p => 
          p.id === editingProviderId 
            ? { ...newProvider, id: editingProviderId, latitude, longitude } 
            : p
        );
      } else {
        const newId = allProviders.length > 0 ? Math.max(...allProviders.map(p => p.id)) + 1 : 1;
        const providerToAdd = { ...newProvider, id: newId, latitude, longitude };
        updatedAllProviders = [...allProviders, providerToAdd];
      }

      setAllProviders(updatedAllProviders);
      localStorage.setItem("geoservice_providers", JSON.stringify(updatedAllProviders));

      setIsModalOpen(false);
      setEditingProviderId(null);
      setNewProvider({ 
        name: "", 
        type: "F", 
        document: "",
        contact: "", 
        service: "", 
        address: "", 
        latitude: 0, 
        longitude: 0, 
        radius: 10, 
        status: "Ativo" 
      });

      // Refresh filtered list based on current map center
      const activeProviders = updatedAllProviders.filter(p => p.status === 'Ativo');
      const filtered = activeProviders.filter(p => {
        const distance = calculateDistance(mapCenter[0], mapCenter[1], p.latitude, p.longitude);
        return distance <= p.radius;
      });
      setProviders(filtered);

    } catch (err) {
      console.error(err);
      alert("Erro ao salvar dados localmente.");
    } finally {
      setIsRegistering(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsImporting(true);
    setError(null);

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target?.result;
        let data: any[] = [];

        if (file.name.endsWith(".json")) {
          data = JSON.parse(bstr as string);
        } else {
          const wb = XLSX.read(bstr, { type: "binary" });
          const wsname = wb.SheetNames[0];
          const ws = wb.Sheets[wsname];
          data = XLSX.utils.sheet_to_json(ws);
        }

        if (!Array.isArray(data)) {
          throw new Error("Formato de arquivo inválido. Deve ser um array de objetos.");
        }

        // Process data and geocode if necessary
        const processedData = [];
        for (const item of data) {
          const provider = {
            name: item.name || item.Nome || "Sem nome",
            type: item.type || item.Tipo || "F",
            document: item.document || item["CPF/CNPJ"] || "",
            contact: item.contact || item.Contato || item.CONTATO || "",
            service: item.service || item.Descrição || item.DESCRIÇÃO || item.Observação || item.Serviço || "",
            address: item.address || item.Endereço || item.ENDERECO || "",
            radius: parseFloat(item.radius || item.Raio || 10),
            status: item.status || item.Status || "Ativo",
            latitude: parseFloat(item.latitude || item.Latitude || 0),
            longitude: parseFloat(item.longitude || item.Longitude || 0),
          };

          // If coordinates are missing, try to geocode (limit to avoid rate limits)
          if (provider.latitude === 0 && provider.address) {
            try {
              const geoRes = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(provider.address)}`);
              const geoData = await geoRes.json();
              if (geoData && geoData.length > 0) {
                provider.latitude = parseFloat(geoData[0].lat);
                provider.longitude = parseFloat(geoData[0].lon);
              }
              // Wait a bit to respect Nominatim rate limits (1 request per second recommended)
              await new Promise(r => setTimeout(r, 1000));
            } catch (err) {
              console.warn(`Erro ao geocodificar: ${provider.address}`);
            }
          }
          processedData.push(provider);
        }

        let currentMaxId = allProviders.length > 0 ? Math.max(...allProviders.map(p => p.id)) : 0;
        const providersWithIds = processedData.map(p => ({
          ...p,
          id: ++currentMaxId
        })) as Provider[];

        const updatedAllProviders = [...allProviders, ...providersWithIds];
        setAllProviders(updatedAllProviders);
        localStorage.setItem("geoservice_providers", JSON.stringify(updatedAllProviders));

        alert(`${processedData.length} prestadores importados com sucesso!`);
        
        // Refresh filtered list
        const activeProviders = updatedAllProviders.filter(p => p.status === 'Ativo');
        const filtered = activeProviders.filter(p => {
          const distance = calculateDistance(mapCenter[0], mapCenter[1], p.latitude, p.longitude);
          return distance <= p.radius;
        });
        setProviders(filtered);

      } catch (err: any) {
        console.error(err);
        setError(`Erro na importação: ${err.message}`);
      } finally {
        setIsImporting(false);
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    };

    if (file.name.endsWith(".json")) {
      reader.readAsText(file);
    } else {
      reader.readAsBinaryString(file);
    }
  };

  const downloadTemplate = () => {
    const templateData = [
      {
        NOME: "Exemplo Colaborador",
        DESCRIÇÃO: "Atendimento em domicílio",
        TIPO: "F",
        "CPF/CNPJ": "123.456.789-00",
        ENDERECO: "Av. Paulista, 1000, São Paulo, SP",
        Latitude: -23.5615,
        Longitude: -46.6560,
        Raio: 15,
        Status: "Ativo",
        CONTATO: "Valentin - prosegseguros@sercomtel.com.br;valetinseguros@sercomtel.com.br - (43) 9995-1905 / (43) 3336-9803"
      }
    ];

    const ws = XLSX.utils.json_to_sheet(templateData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Template");
    XLSX.writeFile(wb, "modelo_importacao_geoservice.xlsx");
  };

  // Initial load
  useEffect(() => {
    const saved = localStorage.getItem("geoservice_providers");
    if (saved) {
      const parsed = JSON.parse(saved);
      setAllProviders(parsed);
      
      // Filter for initial view
      const activeProviders = parsed.filter((p: Provider) => p.status === 'Ativo');
      const filtered = activeProviders.filter((p: Provider) => {
        const distance = calculateDistance(mapCenter[0], mapCenter[1], p.latitude, p.longitude);
        return distance <= p.radius;
      });
      setProviders(filtered);
    } else {
      // Seed data if empty
      const seedData: Provider[] = [
        { id: 1, name: "João Encanador", type: "F", document: "123.456.789-00", contact: "(11) 98888-7777", service: "Hidráulica", address: "Av. Paulista, 1000, São Paulo, SP", latitude: -23.5615, longitude: -46.6560, radius: 10, status: "Ativo" },
        { id: 2, name: "Maria Eletricista", type: "F", document: "987.654.321-11", contact: "(11) 97777-6666", service: "Elétrica", address: "Rua Augusta, 500, São Paulo, SP", latitude: -23.5505, longitude: -46.6333, radius: 5, status: "Ativo" },
        { id: 3, name: "Carlos Pintor", type: "J", document: "12.345.678/0001-99", contact: "(11) 96666-5555", service: "Pintura", address: "Pinheiros, São Paulo, SP", latitude: -23.5617, longitude: -46.7016, radius: 300, status: "Ativo" },
        { id: 4, name: "Ana Jardineira", type: "F", document: "111.222.333-44", contact: "(11) 95555-4444", service: "Jardinagem", address: "Ibirapuera, São Paulo, SP", latitude: -23.5874, longitude: -46.6576, radius: 100, status: "Inativo" }
      ];
      setAllProviders(seedData);
      localStorage.setItem("geoservice_providers", JSON.stringify(seedData));
      
      // Filter for initial view
      const activeProviders = seedData.filter(p => p.status === 'Ativo');
      const filtered = activeProviders.filter(p => {
        const distance = calculateDistance(mapCenter[0], mapCenter[1], p.latitude, p.longitude);
        return distance <= p.radius;
      });
      setProviders(filtered);
    }
  }, []);

  return (
    <div className="flex flex-col h-screen bg-stone-50 font-sans text-stone-900">
      {/* 
        HEADER / BARRA DE BUSCA
        - bg-white: Cor de fundo do cabeçalho
        - border-stone-200: Cor da linha de divisão
      */}
      <header className="bg-white border-b border-stone-200 p-4 shadow-sm z-50">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          
          {/* LOGO E NOME DA APLICAÇÃO */}
          <div className="flex items-center gap-2">
            {/* Ícone do Logo - Mude bg-emerald-600 para trocar a cor do quadrado */}
            <div className="bg-emerald-600 p-2 rounded-lg text-white">
              <Navigation size={24} />
            </div>
            {/* Texto do Logo - Mude text-emerald-600 para trocar a cor da segunda palavra */}
            <h1 className="text-xl font-bold tracking-tight text-stone-800">
              GeoService <span className="text-emerald-600">Locator</span>
            </h1>
            {isElectron && (
              <span className="bg-stone-200 text-stone-600 text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">
                Desktop
              </span>
            )}
            {/* DICA: Para adicionar uma imagem de logo, use: <img src="/logo.png" className="h-8" alt="Logo" /> */}
          </div>

          <div className="flex flex-1 max-w-2xl gap-2">
            <form onSubmit={handleSearch} className="relative flex-1">
              {/* Campo de Busca - bg-stone-100 é o fundo cinza claro */}
              <input
                type="text"
                placeholder="Ex: São Paulo, SP ou Rua Augusta, 500"
                className="w-full pl-10 pr-4 py-2 bg-stone-100 border border-stone-200 rounded-full focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition-all"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" size={18} />
              
              {/* Botão de Busca - bg-emerald-600 é a cor verde */}
              <button 
                type="submit" 
                disabled={loading}
                className="absolute right-1 top-1/2 -translate-y-1/2 bg-emerald-600 text-white px-4 py-1 rounded-full text-sm font-medium hover:bg-emerald-700 disabled:opacity-50 transition-colors"
              >
                {loading ? <Loader2 className="animate-spin" size={16} /> : "Buscar"}
              </button>
            </form>

            <div className="flex gap-2">
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileUpload} 
                accept=".xlsx,.xls,.json" 
                className="hidden" 
              />
              {/* Botão de Download Modelo */}
              <button
                onClick={downloadTemplate}
                title="Baixar Modelo de Tabela (Excel)"
                className="flex items-center justify-center bg-stone-100 text-stone-600 w-10 h-10 rounded-full hover:bg-stone-200 transition-colors shrink-0"
              >
                <FileSpreadsheet size={18} />
              </button>

              {/* Botão de Importar */}
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={isImporting}
                title="Importar Excel ou JSON"
                className="flex items-center justify-center bg-stone-100 text-stone-600 w-10 h-10 rounded-full hover:bg-stone-200 transition-colors shrink-0"
              >
                {isImporting ? <Loader2 className="animate-spin" size={18} /> : <Upload size={18} />}
              </button>

              {/* Botão de Cadastrar - bg-stone-800 é a cor preta/cinza escuro */}
              <button
                onClick={() => {
                  setEditingProviderId(null);
                  setNewProvider({ 
                    name: "", 
                    type: "F", 
                    document: "",
                    contact: "", 
                    service: "", 
                    address: "", 
                    latitude: 0, 
                    longitude: 0, 
                    radius: 10, 
                    status: "Ativo" 
                  });
                  setIsModalOpen(true);
                }}
                className="flex items-center gap-2 bg-stone-800 text-white px-4 py-2 rounded-full text-sm font-medium hover:bg-stone-900 transition-colors shrink-0"
              >
                <Plus size={18} />
                <span className="hidden sm:inline">Cadastrar</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {/* Sidebar */}
        <aside className="w-full md:w-80 lg:w-96 bg-white border-r border-stone-200 overflow-y-auto flex flex-col">
          <div className="p-4 border-b border-stone-100 bg-stone-50/50">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-stone-500">
              {providers.length} Prestadores Encontrados
            </h2>
          </div>

          <div className="flex-1">
              {providers.length > 0 ? (
                providers.map((p) => (
                  <div
                    key={p.id}
                    className="p-4 border-b border-stone-100 hover:bg-emerald-50/30 cursor-pointer transition-colors group relative"
                    onClick={() => {
                      setMapCenter([p.latitude, p.longitude]);
                      setZoom(15);
                    }}
                  >
                    {/* CARD DO PRESTADOR NA LISTA */}
                    <div className="flex justify-between items-start mb-1">
                      <div className="flex flex-col gap-1">
                        <h3 className="font-bold text-stone-800 group-hover:text-emerald-700 transition-colors pr-8">{p.name}</h3>
                        <div className="flex gap-2">
                          <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded w-fit">
                            {p.type === 'J' ? 'PJ' : 'PF'}
                          </span>
                          {p.document && (
                            <span className="text-[10px] font-medium text-stone-500 bg-stone-100 px-1.5 py-0.5 rounded w-fit">
                              {p.document}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        {/* Tag de Raio - bg-emerald-100 é o fundo verde claro */}
                        <span className="text-[10px] bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full font-medium">
                          {p.radius}km raio
                        </span>
                        {/* Tag de Status - bg-blue-100 (Ativo) ou bg-stone-200 (Inativo) */}
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${p.status === 'Ativo' ? 'bg-blue-100 text-blue-700' : 'bg-stone-200 text-stone-600'}`}>
                          {p.status}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 text-sm text-stone-600 mb-1">
                      <FileText size={14} className="text-stone-400" />
                      <span>{p.service}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-stone-500 mb-1">
                      <MapPin size={14} className="text-stone-400" />
                      <span className="truncate">{p.address}</span>
                    </div>
                    {p.contact && (
                      <div className="flex items-start gap-1.5 text-[11px] text-emerald-600 bg-emerald-50/50 p-1.5 rounded-lg border border-emerald-100/50">
                        <Navigation size={12} className="shrink-0 mt-0.5" />
                        <span className="whitespace-pre-wrap line-clamp-2">{p.contact}</span>
                      </div>
                    )}

                    {/* Edit Button */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditModal(p);
                      }}
                      className="absolute top-4 right-2 p-1.5 text-stone-400 hover:text-emerald-600 hover:bg-white rounded-full transition-all opacity-0 group-hover:opacity-100"
                    >
                      <Pencil size={14} />
                    </button>
                  </div>
                ))
              ) : (
                <div className="p-8 text-center text-stone-400">
                  <p>Nenhum prestador encontrado nesta região.</p>
                  <p className="text-sm mt-2">Tente buscar por outra cidade ou endereço.</p>
                </div>
              )}
          </div>

          {error && (
            <div className="p-4 m-4 bg-red-50 text-red-600 rounded-lg text-sm border border-red-100">
              {error}
            </div>
          )}
        </aside>

        {/* Map Container */}
        <div className="flex-1 relative z-0">
          <MapContainer 
            center={mapCenter} 
            zoom={zoom} 
            style={{ height: "100%", width: "100%" }}
            zoomControl={false}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <ChangeView center={mapCenter} zoom={zoom} />
            
            {providers.map((p) => (
              <React.Fragment key={p.id}>
                <Marker position={[p.latitude, p.longitude]}>
                  <Popup>
                    <div className="p-1 min-w-[150px]">
                      <div className="flex justify-between items-center mb-1">
                        <h4 className="font-bold text-stone-800">{p.name}</h4>
                        <div className="flex gap-1">
                          <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
                            {p.type === 'J' ? 'PJ' : 'PF'}
                          </span>
                        </div>
                      </div>
                      {p.document && (
                        <p className="text-[10px] text-stone-500 mb-1 font-mono">{p.document}</p>
                      )}
                      <p className="text-xs text-stone-600 flex items-center gap-1">
                        <FileText size={12} /> {p.service}
                      </p>
                      {p.contact && (
                        <p className="text-xs text-stone-600 mt-1 flex items-start gap-1">
                          <Navigation size={12} className="shrink-0 mt-0.5" /> 
                          <span className="whitespace-pre-wrap">{p.contact}</span>
                        </p>
                      )}
                      <p className="text-xs text-stone-400 mt-1 flex items-start gap-1">
                        <MapPin size={12} className="shrink-0 mt-0.5" /> {p.address}
                      </p>
                      <button 
                        onClick={() => openEditModal(p)}
                        className="mt-2 w-full text-[10px] text-emerald-600 font-bold uppercase tracking-wider hover:underline"
                      >
                        Editar Cadastro
                      </button>
                    </div>
                  </Popup>
                </Marker>
                {/* CÍRCULO DE COBERTURA NO MAPA */}
                <Circle
                  center={[p.latitude, p.longitude]}
                  radius={p.radius * 1000} // Converte km para metros
                  pathOptions={{
                    fillColor: "#10b981", // Cor de preenchimento do círculo (Emerald 500)
                    color: "#059669",     // Cor da borda do círculo (Emerald 600)
                    weight: 1,
                    fillOpacity: 0.1,
                  }}
                />
              </React.Fragment>
            ))}
          </MapContainer>

          {/* Map Controls Floating */}
          <div className="absolute top-4 right-4 flex flex-col gap-2 z-[1000]">
            <button 
              onClick={() => setZoom(z => Math.min(z + 1, 18))}
              className="bg-white w-10 h-10 rounded-lg shadow-md border border-stone-200 flex items-center justify-center text-stone-600 hover:bg-stone-50 font-bold text-xl"
            >
              +
            </button>
            <button 
              onClick={() => setZoom(z => Math.max(z - 1, 3))}
              className="bg-white w-10 h-10 rounded-lg shadow-md border border-stone-200 flex items-center justify-center text-stone-600 hover:bg-stone-50 font-bold text-xl"
            >
              -
            </button>
          </div>
        </div>
      </main>

      {/* Registration/Edit Modal */}
        {isModalOpen && (
          <div className="fixed inset-0 z-[1001] flex items-center justify-center p-4">
            <div 
              onClick={() => setIsModalOpen(false)}
              className="absolute inset-0 bg-stone-900/60 backdrop-blur-sm"
            />
            <div
              className="relative bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden"
            >
              <div className="p-6 border-b border-stone-100 flex justify-between items-center bg-stone-50">
                <h2 className="text-xl font-bold text-stone-800">
                  {editingProviderId ? "Editar Colaborador" : "Novo Colaborador"}
                </h2>
                <button onClick={() => setIsModalOpen(false)} className="text-stone-400 hover:text-stone-600 transition-colors">
                  <X size={24} />
                </button>
              </div>

              <form onSubmit={handleRegister} className="p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-stone-500 uppercase">Nome</label>
                    <input
                      required
                      type="text"
                      className="w-full px-4 py-2 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      value={newProvider.name}
                      onChange={(e) => setNewProvider({ ...newProvider, name: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-stone-500 uppercase">Tipo</label>
                    <select
                      className="w-full px-4 py-2 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      value={newProvider.type}
                      onChange={(e) => setNewProvider({ ...newProvider, type: e.target.value })}
                    >
                      <option value="F">Pessoa Física (F)</option>
                      <option value="J">Pessoa Jurídica (J)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-stone-500 uppercase">CPF/CNPJ</label>
                    <input
                      type="text"
                      className="w-full px-4 py-2 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      value={newProvider.document}
                      onChange={(e) => setNewProvider({ ...newProvider, document: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-stone-500 uppercase">Descrição</label>
                    <input
                      required
                      type="text"
                      className="w-full px-4 py-2 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      value={newProvider.service}
                      onChange={(e) => setNewProvider({ ...newProvider, service: e.target.value })}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-stone-500 uppercase">Contato</label>
                  <textarea
                    rows={3}
                    placeholder="Ex: Nome - email@exemplo.com - (00) 0000-0000"
                    className="w-full px-4 py-2 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none resize-none"
                    value={newProvider.contact}
                    onChange={(e) => setNewProvider({ ...newProvider, contact: e.target.value })}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-stone-500 uppercase">Status</label>
                    <select
                      className="w-full px-4 py-2 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      value={newProvider.status}
                      onChange={(e) => setNewProvider({ ...newProvider, status: e.target.value })}
                    >
                      <option value="Ativo">Ativo</option>
                      <option value="Inativo">Inativo</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-stone-500 uppercase">Endereço</label>
                  <input
                    required
                    type="text"
                    placeholder="Rua, Número, Cidade, Estado"
                    className="w-full px-4 py-2 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    value={newProvider.address}
                    onChange={(e) => setNewProvider({ ...newProvider, address: e.target.value })}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-stone-500 uppercase">Latitude</label>
                    <input
                      required
                      type="number"
                      step="any"
                      className="w-full px-4 py-2 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      value={newProvider.latitude}
                      onChange={(e) => setNewProvider({ ...newProvider, latitude: parseFloat(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-stone-500 uppercase">Longitude</label>
                    <input
                      required
                      type="number"
                      step="any"
                      className="w-full px-4 py-2 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      value={newProvider.longitude}
                      onChange={(e) => setNewProvider({ ...newProvider, longitude: parseFloat(e.target.value) })}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-stone-500 uppercase">Raio (km)</label>
                    <input
                      required
                      type="number"
                      min="1"
                      className="w-full px-4 py-2 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      value={newProvider.radius}
                      onChange={(e) => setNewProvider({ ...newProvider, radius: parseInt(e.target.value) })}
                    />
                  </div>
                </div>

                <div className="pt-4">
                  {/* Botão de Salvar no Modal - bg-emerald-600 */}
                  <button
                    type="submit"
                    disabled={isRegistering}
                    className="w-full bg-emerald-600 text-white py-3 rounded-xl font-bold hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-200 disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {isRegistering ? (
                      <>
                        <Loader2 className="animate-spin" size={20} />
                        Processando...
                      </>
                    ) : (
                      editingProviderId ? "Atualizar Cadastro" : "Salvar Colaborador"
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
    </div>
  );
}
