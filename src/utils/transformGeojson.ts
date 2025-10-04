import proj4 from 'proj4';

// Define Qatar National Grid projection (EPSG:2932)
proj4.defs('EPSG:2932', '+proj=tmerc +lat_0=24.45 +lon_0=51.21666666666667 +k=0.99999 +x_0=200000 +y_0=300000 +ellps=intl +towgs84=-119.425,-303.659,-11.0006,1.1643,0.174458,1.09626,3.65706 +units=m +no_defs');

// WGS84 is already defined in proj4 as 'EPSG:4326'

export function transformGeojsonToWGS84(geojson: any): any {
  if (!geojson || geojson.type !== 'FeatureCollection') {
    console.error('Invalid GeoJSON');
    return geojson;
  }

  const transformed = {
    ...geojson,
    crs: {
      type: 'name',
      properties: { name: 'urn:ogc:def:crs:EPSG::4326' }
    },
    features: geojson.features.map((feature: any) => {
      const transformedFeature = {
        ...feature,
        geometry: transformGeometry(feature.geometry)
      };
      return transformedFeature;
    })
  };

  return transformed;
}

function transformGeometry(geometry: any): any {
  if (!geometry) return geometry;

  switch (geometry.type) {
    case 'Point':
      return {
        ...geometry,
        coordinates: transformCoordinate(geometry.coordinates)
      };
    
    case 'MultiPoint':
    case 'LineString':
      return {
        ...geometry,
        coordinates: geometry.coordinates.map((coord: number[]) => 
          transformCoordinate(coord)
        )
      };
    
    case 'MultiLineString':
    case 'Polygon':
      return {
        ...geometry,
        coordinates: geometry.coordinates.map((ring: number[][]) =>
          ring.map((coord: number[]) => transformCoordinate(coord))
        )
      };
    
    case 'MultiPolygon':
      return {
        ...geometry,
        coordinates: geometry.coordinates.map((polygon: number[][][]) =>
          polygon.map((ring: number[][]) =>
            ring.map((coord: number[]) => transformCoordinate(coord))
          )
        )
      };
    
    default:
      return geometry;
  }
}

function transformCoordinate(coord: number[]): number[] {
  try {
    // Transform from EPSG:2932 to EPSG:4326 (WGS84)
    const [x, y] = coord;
    const [lon, lat] = proj4('EPSG:2932', 'EPSG:4326', [x, y]);
    return [lon, lat];
  } catch (error) {
    console.error('Error transforming coordinate:', coord, error);
    return coord;
  }
}
