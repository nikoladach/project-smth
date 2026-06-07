import { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View, type ViewStyle, type StyleProp } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

export interface LeafletMarker {
  id: string;
  lat: number;
  lng: number;
  color: string;
  title: string;
  subtitle?: string;
}

export interface LeafletRegion {
  lat: number;
  lng: number;
  zoom: number;
}

interface Props {
  initialRegion: LeafletRegion;
  markers: LeafletMarker[];
  onMarkerPress?: (id: string) => void;
  onRegionChange?: (bounds: { south: number; west: number; north: number; east: number }) => void;
  // recenter the map when this changes (e.g. to focus a searched venue)
  focus?: { lat: number; lng: number; zoom?: number } | null;
  style?: StyleProp<ViewStyle>;
}

function htmlFor(initial: LeafletRegion): string {
  return `<!doctype html>
<html><head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<style>
  html, body, #map { margin: 0; padding: 0; height: 100%; width: 100%; background: #e2e8f0; }
  .pin { width: 22px; height: 22px; border-radius: 50%; border: 3px solid white; box-shadow: 0 1px 3px rgba(0,0,0,0.4); }
</style>
</head><body>
<div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
  const map = L.map('map', { zoomControl: true }).setView([${initial.lat}, ${initial.lng}], ${initial.zoom});
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© OpenStreetMap',
  }).addTo(map);

  const post = (data) => window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify(data));

  let boundsTimer = null;
  function emitBoundsDebounced() {
    clearTimeout(boundsTimer);
    boundsTimer = setTimeout(() => {
      const b = map.getBounds();
      post({ kind: 'bounds', south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() });
    }, 300);
  }
  map.on('moveend', emitBoundsDebounced);
  map.whenReady(() => {
    const b = map.getBounds();
    post({ kind: 'bounds', south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() });
  });

  const markerLayer = L.layerGroup().addTo(map);
  window.__setMarkers = function(items) {
    markerLayer.clearLayers();
    items.forEach((m) => {
      const icon = L.divIcon({
        className: '',
        html: '<div class="pin" style="background:' + m.color + '"></div>',
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      });
      const marker = L.marker([m.lat, m.lng], { icon }).addTo(markerLayer);
      // Tooltip shows the name on hover; click opens the venue.
      marker.bindTooltip('<b>' + m.title + '</b>' + (m.subtitle ? '<br/>' + m.subtitle : ''), {
        direction: 'top',
        offset: [0, -10],
      });
      marker.on('click', () => post({ kind: 'marker', id: m.id }));
    });
  };

  window.__focus = function(lat, lng, z) { map.setView([lat, lng], z || 15); };
</script>
</body></html>`;
}

export function LeafletMap({ initialRegion, markers, onMarkerPress, onRegionChange, focus, style }: Props) {
  const ref = useRef<WebView | null>(null);
  const readyRef = useRef(false);

  // generate the HTML once, marker updates flow via injectJavaScript, NOT via a new source cuz re-rendering the source forces a full WebView reload
  const html = useMemo(
    () => htmlFor(initialRegion),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    if (!readyRef.current) return;
    pushMarkers(markers);
  }, [markers]);

  useEffect(() => {
    if (!readyRef.current || !focus) return;
    ref.current?.injectJavaScript(
      `window.__focus && window.__focus(${focus.lat}, ${focus.lng}, ${focus.zoom ?? 15}); true;`,
    );
  }, [focus]);

  function pushMarkers(items: LeafletMarker[]) {
    const js = `window.__setMarkers && window.__setMarkers(${JSON.stringify(items)}); true;`;
    ref.current?.injectJavaScript(js);
  }

  function onMessage(e: WebViewMessageEvent) {
    try {
      const data = JSON.parse(e.nativeEvent.data);
      if (data.kind === 'marker' && onMarkerPress) onMarkerPress(data.id as string);
      if (data.kind === 'bounds' && onRegionChange) {
        onRegionChange({
          south: data.south,
          west: data.west,
          north: data.north,
          east: data.east,
        });
      }
    } catch {
      /* ignore */
    }
  }

  return (
    <View style={[styles.container, style]}>
      <WebView
        ref={ref}
        originWhitelist={['*']}
        source={{ html }}
        onMessage={onMessage}
        onLoadEnd={() => {
          readyRef.current = true;
          pushMarkers(markers);
        }}
        style={styles.web}
        javaScriptEnabled
        domStorageEnabled
        startInLoadingState
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  web: { flex: 1, backgroundColor: '#e2e8f0' },
});
