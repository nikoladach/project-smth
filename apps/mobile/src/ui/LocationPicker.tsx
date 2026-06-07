import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { api, type GeocodeResult } from '../api/client';

const THESSALONIKI = { lat: 40.6401, lng: 22.9444 };

interface Props {
  value: { lat: number; lng: number } | null;
  onPick: (lat: number, lng: number) => void;
  // called with a human-readable address from search or reverse-geocoding
  onAddress?: (label: string) => void;
}

function html(center: { lat: number; lng: number }, zoom: number): string {
  return `<!doctype html><html><head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<style>html,body,#map{margin:0;padding:0;height:100%;width:100%;background:#e2e8f0;}</style>
</head><body><div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
  const map = L.map('map',{zoomControl:true}).setView([${center.lat},${center.lng}], ${zoom});
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(map);
  const post = (d) => window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify(d));
  let pin = null;
  function place(lat,lng){
    if(pin){ pin.setLatLng([lat,lng]); }
    else {
      pin = L.marker([lat,lng],{draggable:true}).addTo(map);
      pin.on('dragend', () => { const p = pin.getLatLng(); post({kind:'pick', lat:p.lat, lng:p.lng}); });
    }
  }
  window.__setPin = function(lat,lng){ place(lat,lng); };
  window.__center = function(lat,lng,z){ map.setView([lat,lng], z||16); };
  map.on('click', (e) => { place(e.latlng.lat, e.latlng.lng); post({kind:'pick', lat:e.latlng.lat, lng:e.latlng.lng}); });
</script></body></html>`;
}

export function LocationPicker({ value, onPick, onAddress }: Props) {
  const ref = useRef<WebView | null>(null);
  const readyRef = useRef(false);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [searching, setSearching] = useState(false);

  const center = value ?? THESSALONIKI;
  const source = useMemo(() => html(center, value ? 16 : 13), []); // eslint-disable-line react-hooks/exhaustive-deps

  function syncPin() {
    if (!readyRef.current || !value) return;
    ref.current?.injectJavaScript(
      `window.__setPin && window.__setPin(${value.lat}, ${value.lng}); window.__center && window.__center(${value.lat}, ${value.lng}, 16); true;`,
    );
  }
  useEffect(syncPin, [value]);

  function onMessage(e: WebViewMessageEvent) {
    try {
      const d = JSON.parse(e.nativeEvent.data);
      if (d.kind === 'pick') {
        onPick(d.lat, d.lng);
        if (onAddress) {
          api
            .reverseGeocode(d.lat, d.lng)
            .then((r) => r.label && onAddress(r.label))
            .catch(() => undefined);
        }
      }
    } catch {
      /* ignore */
    }
  }

  const search = async () => {
    const term = q.trim();
    if (term.length < 3) return;
    setSearching(true);
    try {
      const r = await api.geocode(term);
      setResults(r.items);
    } catch {
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  function choose(item: GeocodeResult) {
    setResults([]);
    setQ(item.label);
    onPick(item.lat, item.lng);
    onAddress?.(item.label);
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.searchRow}>
        <TextInput
          value={q}
          onChangeText={setQ}
          onSubmitEditing={search}
          placeholder="Search an address…"
          placeholderTextColor="#a0aec0"
          autoCapitalize="none"
          style={styles.search}
          returnKeyType="search"
        />
        <Pressable onPress={search} style={styles.searchBtn}>
          {searching ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.searchBtnText}>Search</Text>}
        </Pressable>
      </View>

      {results.length > 0 ? (
        <View style={styles.results}>
          {results.map((r, i) => (
            <Pressable key={i} onPress={() => choose(r)} style={styles.resultRow}>
              <Text style={styles.resultText} numberOfLines={2}>
                {r.label}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={styles.mapBox}>
        <WebView
          ref={ref}
          originWhitelist={['*']}
          source={{ html: source }}
          onMessage={onMessage}
          onLoadEnd={() => {
            readyRef.current = true;
            syncPin();
          }}
          style={styles.web}
          javaScriptEnabled
          domStorageEnabled
        />
      </View>

      <Text style={styles.hint}>
        {value
          ? `${value.lat.toFixed(5)}, ${value.lng.toFixed(5)} — tap the map or drag the pin to adjust`
          : 'Search an address or tap the map to drop a pin.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  searchRow: { flexDirection: 'row', gap: 8 },
  search: {
    flex: 1,
    minHeight: 42,
    borderWidth: 1,
    borderColor: '#cbd5e0',
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 15,
    color: '#1a202c',
    backgroundColor: '#fff',
  },
  searchBtn: {
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#2b6cb0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBtnText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  results: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    backgroundColor: '#fff',
    overflow: 'hidden',
  },
  resultRow: { paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  resultText: { fontSize: 13, color: '#2d3748' },
  mapBox: { height: 280, borderRadius: 10, overflow: 'hidden', backgroundColor: '#e2e8f0' },
  web: { flex: 1, backgroundColor: '#e2e8f0' },
  hint: { fontSize: 12, color: '#718096' },
});
