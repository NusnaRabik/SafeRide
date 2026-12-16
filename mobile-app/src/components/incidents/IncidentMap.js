import React from 'react';
import MapView, { Marker } from 'react-native-maps';

export default function IncidentMap({ latitude, longitude }) {
  const point = { latitude, longitude };
  return (
    <MapView
      style={{ height: 188, width: '100%' }}
      region={{ ...point, latitudeDelta: 0.006, longitudeDelta: 0.006 }}
      scrollEnabled={false}
      zoomEnabled={false}
      rotateEnabled={false}
      pitchEnabled={false}
    >
      <Marker coordinate={point} title="Last reported location" />
    </MapView>
  );
}
