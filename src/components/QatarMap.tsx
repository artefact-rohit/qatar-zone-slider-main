import { useEffect, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Info, Eye, EyeOff } from 'lucide-react';
import { transformGeojsonToWGS84 } from '@/utils/transformGeojson';
import { toast } from 'sonner';

const QatarMap = () => {
  const leftMapRef = useRef<HTMLDivElement>(null);
  const rightMapRef = useRef<HTMLDivElement>(null);
  const leftMapInstance = useRef<mapboxgl.Map | null>(null);
  const rightMapInstance = useRef<mapboxgl.Map | null>(null);
  const MAPBOX_TOKEN = 'pk.eyJ1IjoiYW1pcmJhenppIiwiYSI6ImNremIydG9ocTBocmwyd3M2NWY4amR5N2MifQ._mUJN0M6kAAzEYhAuLAwmQ';
  const [isMapReady, setIsMapReady] = useState(false);
  const [sliderPosition, setSliderPosition] = useState(50);
  const [selectedZone, setSelectedZone] = useState<string>('all');
  const [zones, setZones] = useState<any[]>([]);
  const [buildingsData, setBuildingsData] = useState<any>(null);
  const [visibleBuildingsCount, setVisibleBuildingsCount] = useState(0);
  const [groundTruthData, setGroundTruthData] = useState<any>(null);
  const [visibleGroundTruthCount, setVisibleGroundTruthCount] = useState(0);
  const [accuracy, setAccuracy] = useState<number>(0);
  const [showPredictedBuildings, setShowPredictedBuildings] = useState(true);
  const [showGroundTruth, setShowGroundTruth] = useState(true);
  const isDraggingRef = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!leftMapRef.current || !rightMapRef.current) return;

    mapboxgl.accessToken = MAPBOX_TOKEN;

    // Left map - WITH buildings
    const leftMap = new mapboxgl.Map({
      container: leftMapRef.current,
      style: 'mapbox://styles/mapbox/satellite-streets-v12',
      center: [51.535, 25.285],
      zoom: 14,
      pitch: 45,
    });

    leftMapInstance.current = leftMap;

    // Right map - WITHOUT buildings (same base)
    const rightMap = new mapboxgl.Map({
      container: rightMapRef.current,
      style: 'mapbox://styles/mapbox/satellite-streets-v12',
      center: [51.535, 25.285],
      zoom: 14,
      pitch: 45,
      interactive: false, // Right map is not interactive
    });

    rightMapInstance.current = rightMap;

    // Add controls only to left map
    leftMap.addControl(
      new mapboxgl.NavigationControl({
        visualizePitch: true,
      }),
      'top-right'
    );

    // Sync maps function
    const syncMaps = () => {
      const center = leftMap.getCenter();
      const zoom = leftMap.getZoom();
      const bearing = leftMap.getBearing();
      const pitch = leftMap.getPitch();

      rightMap.jumpTo({
        center: center,
        zoom: zoom,
        bearing: bearing,
        pitch: pitch,
      });
    };

    // Sync right map with left map movements
    leftMap.on('move', syncMaps);
    leftMap.on('zoom', syncMaps);
    leftMap.on('rotate', syncMaps);
    leftMap.on('pitch', syncMaps);

    let mapsLoaded = 0;
    const checkBothLoaded = () => {
      mapsLoaded++;
      if (mapsLoaded === 2) {
        setIsMapReady(true);
        console.log('Both maps loaded successfully');
      }
    };

    // Load left map with buildings and zones
    leftMap.on('load', async () => {
      try {
        toast.info('Loading GeoJSON data...');
        
        // Load and transform zones
        const zonesResponse = await fetch('/data/zones.geojson');
        const zonesData = await zonesResponse.json();
        const transformedZones = transformGeojsonToWGS84(zonesData);
        
        // Extract zone list for filter
        const zoneList = transformedZones.features.map((feature: any) => ({
          id: feature.properties.ID || feature.properties.id || feature.properties.name,
          name: feature.properties.name || feature.properties.NAME || `Zone ${feature.properties.ID || feature.properties.id}`,
        }));
        setZones(zoneList);
        
        leftMap.addSource('zones', {
          type: 'geojson',
          data: transformedZones,
        });

        // Unselected zones (subtle)
        leftMap.addLayer({
          id: 'zones-fill',
          type: 'fill',
          source: 'zones',
          paint: {
            'fill-color': 'hsl(173, 80%, 40%)',
            'fill-opacity': 0.1,
          },
        });

        leftMap.addLayer({
          id: 'zones-outline',
          type: 'line',
          source: 'zones',
          paint: {
            'line-color': 'hsl(173, 80%, 50%)',
            'line-width': 1,
            'line-opacity': 0.3,
          },
        });

        // Selected zone (highlighted)
        leftMap.addLayer({
          id: 'zones-outline-selected',
          type: 'line',
          source: 'zones',
          paint: {
            'line-color': 'hsl(173, 90%, 60%)',
            'line-width': 4,
            'line-opacity': 1,
          },
          filter: ['==', ['get', 'ID'], ''],
        });

        // Load and transform buildings
        const buildingsResponse = await fetch('/data/buildings.geojson');
        const buildingsData = await buildingsResponse.json();
        console.log('Original buildings data CRS:', buildingsData.crs);
        
        const transformedBuildings = transformGeojsonToWGS84(buildingsData);
        console.log('Transformed buildings:', transformedBuildings.features.length, 'features');
        console.log('Sample transformed coordinate:', transformedBuildings.features[0]?.geometry.coordinates[0]?.[0]?.[0]);

        // Store buildings data for counting
        setBuildingsData(transformedBuildings);

        leftMap.addSource('buildings', {
          type: 'geojson',
          data: transformedBuildings,
        });

        leftMap.addLayer({
          id: 'buildings-fill',
          type: 'fill',
          source: 'buildings',
          paint: {
            'fill-color': 'hsl(210, 100%, 50%)',
            'fill-opacity': 0.8,
          },
        });

        leftMap.addLayer({
          id: 'buildings-outline',
          type: 'line',
          source: 'buildings',
          paint: {
            'line-color': 'hsl(210, 100%, 40%)',
            'line-width': 1.5,
            'line-opacity': 0.9,
          },
        });

        // Load and transform ground truth buildings
        try {
          const groundTruthResponse = await fetch('/data/groundtruth.geojson');
          const groundTruthData = await groundTruthResponse.json();
          const transformedGroundTruth = transformGeojsonToWGS84(groundTruthData);
          
          // Store ground truth data for counting
          setGroundTruthData(transformedGroundTruth);

          leftMap.addSource('groundtruth', {
            type: 'geojson',
            data: transformedGroundTruth,
          });

          leftMap.addLayer({
            id: 'groundtruth-fill',
            type: 'fill',
            source: 'groundtruth',
            paint: {
              'fill-color': 'hsl(120, 80%, 45%)',
              'fill-opacity': 0.4,
            },
          });

          leftMap.addLayer({
            id: 'groundtruth-outline',
            type: 'line',
            source: 'groundtruth',
            paint: {
              'line-color': 'hsl(120, 90%, 40%)',
              'line-width': 1.5,
              'line-opacity': 0.6,
            },
          });

          console.log('Ground truth loaded:', transformedGroundTruth.features.length, 'features');
        } catch (error) {
          console.error('Ground truth file not found or error loading:', error);
        }


        // Fit map to buildings bounds
        const bounds = new mapboxgl.LngLatBounds();
        transformedBuildings.features.forEach((feature: any) => {
          const coords = feature.geometry.coordinates;
          if (feature.geometry.type === 'MultiPolygon') {
            coords.forEach((polygon: any) => {
              polygon.forEach((ring: any) => {
                ring.forEach((coord: number[]) => {
                  bounds.extend(coord as [number, number]);
                });
              });
            });
          } else if (feature.geometry.type === 'Polygon') {
            coords.forEach((ring: any) => {
              ring.forEach((coord: number[]) => {
                bounds.extend(coord as [number, number]);
              });
            });
          }
        });
        
        leftMap.fitBounds(bounds, { padding: 50, duration: 1000 });

        toast.success('Building footprints loaded!');
        console.log('Left map (with buildings) loaded');
        checkBothLoaded();
      } catch (error) {
        console.error('Error loading data:', error);
        toast.error('Failed to load building data');
      }
    });

    // Load right map with only zones (no buildings)
    rightMap.on('load', async () => {
      try {
        // Load and transform zones
        const zonesResponse = await fetch('/data/zones.geojson');
        const zonesData = await zonesResponse.json();
        const transformedZones = transformGeojsonToWGS84(zonesData);
        
        rightMap.addSource('zones', {
          type: 'geojson',
          data: transformedZones,
        });

        // Unselected zones (subtle)
        rightMap.addLayer({
          id: 'zones-fill',
          type: 'fill',
          source: 'zones',
          paint: {
            'fill-color': 'hsl(173, 80%, 40%)',
            'fill-opacity': 0.1,
          },
        });

        rightMap.addLayer({
          id: 'zones-outline',
          type: 'line',
          source: 'zones',
          paint: {
            'line-color': 'hsl(173, 80%, 50%)',
            'line-width': 1,
            'line-opacity': 0.3,
          },
        });

        // Selected zone (highlighted)
        rightMap.addLayer({
          id: 'zones-outline-selected',
          type: 'line',
          source: 'zones',
          paint: {
            'line-color': 'hsl(173, 90%, 60%)',
            'line-width': 4,
            'line-opacity': 1,
          },
          filter: ['==', ['get', 'ID'], ''],
        });

        console.log('Right map (without buildings) loaded');
        checkBothLoaded();
      } catch (error) {
        console.error('Error loading zones on right map:', error);
      }
    });

    leftMap.on('error', (e) => {
      console.error('Left map error:', e);
    });

    rightMap.on('error', (e) => {
      console.error('Right map error:', e);
    });

    return () => {
      leftMap.remove();
      rightMap.remove();
    };
  }, []);

  const handleMouseDown = () => {
    isDraggingRef.current = true;
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current || !containerRef.current) return;

    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const percentage = (x / rect.width) * 100;
    setSliderPosition(Math.max(0, Math.min(100, percentage)));
  };

  useEffect(() => {
    const handleGlobalMouseUp = () => {
      isDraggingRef.current = false;
    };

    window.addEventListener('mouseup', handleGlobalMouseUp);
    return () => window.removeEventListener('mouseup', handleGlobalMouseUp);
  }, []);

  // Calculate visible buildings count based on slider position
  useEffect(() => {
    if (!buildingsData || !leftMapInstance.current) return;

    const map = leftMapInstance.current;
    const bounds = map.getBounds();
    const west = bounds.getWest();
    const east = bounds.getEast();
    
    // Calculate the longitude at slider position
    const sliderLng = west + ((east - west) * sliderPosition) / 100;

    // Count buildings to the left of slider
    let count = 0;
    buildingsData.features.forEach((feature: any) => {
      const coords = feature.geometry.coordinates;
      let buildingLng = 0;

      // Get center longitude of the building
      if (feature.geometry.type === 'MultiPolygon') {
        const allCoords: number[] = [];
        coords.forEach((polygon: any) => {
          polygon.forEach((ring: any) => {
            ring.forEach((coord: number[]) => {
              allCoords.push(coord[0]);
            });
          });
        });
        buildingLng = allCoords.reduce((a, b) => a + b, 0) / allCoords.length;
      } else if (feature.geometry.type === 'Polygon') {
        const allCoords: number[] = [];
        coords.forEach((ring: any) => {
          ring.forEach((coord: number[]) => {
            allCoords.push(coord[0]);
          });
        });
        buildingLng = allCoords.reduce((a, b) => a + b, 0) / allCoords.length;
      }

      // Check if building center is to the left of slider
      if (buildingLng <= sliderLng) {
        count++;
      }
    });

    setVisibleBuildingsCount(count);
  }, [sliderPosition, buildingsData, leftMapInstance.current]);

  // Calculate visible ground truth count based on slider position
  useEffect(() => {
    if (!groundTruthData || !leftMapInstance.current) return;

    const map = leftMapInstance.current;
    const bounds = map.getBounds();
    const west = bounds.getWest();
    const east = bounds.getEast();
    
    // Calculate the longitude at slider position
    const sliderLng = west + ((east - west) * sliderPosition) / 100;

    // Count ground truth polygons to the left of slider
    let count = 0;
    groundTruthData.features.forEach((feature: any) => {
      const coords = feature.geometry.coordinates;
      let buildingLng = 0;

      // Get center longitude of the building
      if (feature.geometry.type === 'MultiPolygon') {
        const allCoords: number[] = [];
        coords.forEach((polygon: any) => {
          polygon.forEach((ring: any) => {
            ring.forEach((coord: number[]) => {
              allCoords.push(coord[0]);
            });
          });
        });
        buildingLng = allCoords.reduce((a, b) => a + b, 0) / allCoords.length;
      } else if (feature.geometry.type === 'Polygon') {
        const allCoords: number[] = [];
        coords.forEach((ring: any) => {
          ring.forEach((coord: number[]) => {
            allCoords.push(coord[0]);
          });
        });
        buildingLng = allCoords.reduce((a, b) => a + b, 0) / allCoords.length;
      }

      // Check if building center is to the left of slider
      if (buildingLng <= sliderLng) {
        count++;
      }
    });

    setVisibleGroundTruthCount(count);
  }, [sliderPosition, groundTruthData, leftMapInstance.current]);

  // Calculate accuracy
  useEffect(() => {
    if (!visibleBuildingsCount || !visibleGroundTruthCount) {
      setAccuracy(0);
      return;
    }
    
    const accuracyValue = (visibleBuildingsCount / visibleGroundTruthCount) * 100;
    setAccuracy(accuracyValue);
  }, [visibleBuildingsCount, visibleGroundTruthCount]);

  // Update zone highlighting when selection changes
  useEffect(() => {
    if (!isMapReady || !leftMapInstance.current || !rightMapInstance.current) return;

    const filter = selectedZone === 'all' 
      ? ['==', ['get', 'ID'], ''] 
      : ['==', ['get', 'ID'], selectedZone];

    leftMapInstance.current.setFilter('zones-outline-selected', filter);
    rightMapInstance.current.setFilter('zones-outline-selected', filter);
  }, [selectedZone, isMapReady]);

  // Toggle predicted buildings visibility
  useEffect(() => {
    if (!isMapReady || !leftMapInstance.current) return;

    const visibility = showPredictedBuildings ? 'visible' : 'none';
    leftMapInstance.current.setLayoutProperty('buildings-fill', 'visibility', visibility);
    leftMapInstance.current.setLayoutProperty('buildings-outline', 'visibility', visibility);
  }, [showPredictedBuildings, isMapReady]);

  // Toggle ground truth visibility
  useEffect(() => {
    if (!isMapReady || !leftMapInstance.current || !groundTruthData) return;

    const visibility = showGroundTruth ? 'visible' : 'none';
    leftMapInstance.current.setLayoutProperty('groundtruth-fill', 'visibility', visibility);
    leftMapInstance.current.setLayoutProperty('groundtruth-outline', 'visibility', visibility);
  }, [showGroundTruth, isMapReady, groundTruthData]);


  return (
    <div className="relative h-screen w-full overflow-hidden bg-background">
      {/* Header with Zone Filter */}
      <div className="absolute left-4 top-4 z-10 space-y-3">
        <Card className="border-border/50 bg-card/95 px-6 py-3 backdrop-blur-sm">
          <div className="flex items-center justify-between gap-6">
            <div>
              <h1 className="text-xl font-bold text-foreground">Qatar Building Footprints</h1>
              <p className="text-xs text-muted-foreground">Zone 47 - Building Analysis</p>
            </div>
            {isMapReady && buildingsData && (
              <div className="flex items-center gap-4 border-l border-border/50 pl-6">
                <div className="text-right space-y-2">
                  <div>
                    <p className="text-xs text-muted-foreground">Predicted Buildings (Visible)</p>
                    <p className="text-3xl font-bold" style={{ color: 'hsl(210, 100%, 50%)' }}>
                      {visibleBuildingsCount}
                    </p>
                  </div>
                   {groundTruthData && (
                    <div>
                      <p className="text-xs text-muted-foreground">Ground Truth Buildings (Visible)</p>
                      <p className="text-3xl font-bold" style={{ color: 'hsl(120, 80%, 45%)' }}>
                        {visibleGroundTruthCount}
                      </p>
                    </div>
                  )}
                </div>
                {groundTruthData && (
                  <div className="text-right border-l border-border/50 pl-4">
                    <p className="text-xs text-muted-foreground">Count Accuracy</p>
                    <p className="text-3xl font-bold text-foreground">
                      {accuracy.toFixed(1)}%
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </Card>
        
        {/* Zone filter hidden for now */}
      </div>

      {/* Layer Controls and Metrics - Upper Right */}
      {isMapReady && (
        <div className="absolute right-4 top-4 z-10 space-y-3">
          <Card className="border-border/50 bg-card/95 px-4 py-3 backdrop-blur-sm">
            <h2 className="text-sm font-semibold text-foreground mb-2">Layer Controls</h2>
            <div className="space-y-2">
              <Button
                variant={showPredictedBuildings ? "default" : "outline"}
                size="sm"
                onClick={() => setShowPredictedBuildings(!showPredictedBuildings)}
                className="w-full justify-start gap-2"
              >
                {showPredictedBuildings ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                <span className="flex-1 text-left">Predicted Buildings</span>
                <div className="h-3 w-3 rounded-full" style={{ backgroundColor: 'hsl(210, 100%, 50%)' }} />
              </Button>
              
              {groundTruthData && (
                <Button
                  variant={showGroundTruth ? "default" : "outline"}
                  size="sm"
                  onClick={() => setShowGroundTruth(!showGroundTruth)}
                  className="w-full justify-start gap-2"
                >
                  {showGroundTruth ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                  <span className="flex-1 text-left">Ground Truth</span>
                  <div className="h-3 w-3 rounded-full" style={{ backgroundColor: 'hsl(120, 80%, 45%)' }} />
                </Button>
              )}
            </div>
          </Card>

          {/* Zone 47 Metrics from Report */}
          {groundTruthData && (
            <Card className="border-border/50 bg-card/95 px-6 py-4 backdrop-blur-sm">
              <h2 className="text-sm font-semibold text-foreground mb-3">Zone 47 Metrics</h2>
              <TooltipProvider>
                <div className="grid grid-cols-2 gap-6">
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <p className="text-xs text-muted-foreground">GT cov. (%)</p>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Info className="h-3 w-3 text-muted-foreground cursor-help" />
                        </TooltipTrigger>
                        <TooltipContent className="max-w-xs">
                          <p className="text-xs">For every 100.00m² of true building footprint, the prediction correctly covers about 90.26m², leaving 9.74m² uncovered.</p>
                        </TooltipContent>
                      </Tooltip>
                    </div>
                    <p className="text-2xl font-bold text-foreground">90.26%</p>
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <p className="text-xs text-muted-foreground">Pred/GT</p>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Info className="h-3 w-3 text-muted-foreground cursor-help" />
                        </TooltipTrigger>
                        <TooltipContent className="max-w-xs">
                          <p className="text-xs">Area ratio showing modest positive area bias. A value of 1.07 means predictions are slightly larger than ground truth by 7%.</p>
                        </TooltipContent>
                      </Tooltip>
                    </div>
                    <p className="text-2xl font-bold text-foreground">1.07</p>
                  </div>
                </div>
              </TooltipProvider>
            </Card>
          )}
        </div>
      )}

      {/* Map Container */}
      <div
        ref={containerRef}
        className="relative h-full w-full"
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
      >
        {/* Left Map - WITH Buildings */}
        <div className="absolute inset-0 overflow-hidden">
          <div 
            ref={leftMapRef} 
            className="absolute inset-0"
            style={{
              clipPath: `polygon(0 0, ${sliderPosition}% 0, ${sliderPosition}% 100%, 0 100%)`,
            }}
          />
        </div>

        {/* Right Map - WITHOUT Buildings */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div 
            ref={rightMapRef}
            className="absolute inset-0"
            style={{
              clipPath: `polygon(${sliderPosition}% 0, 100% 0, 100% 100%, ${sliderPosition}% 100%)`,
            }}
          />
        </div>

        {/* Slider */}
        {isMapReady && (
          <>
            <div
              className="absolute top-0 bottom-0 z-20 cursor-ew-resize pointer-events-auto"
              style={{ left: `${sliderPosition}%`, width: '4px', marginLeft: '-2px' }}
              onMouseDown={handleMouseDown}
            >
              <div className="h-full w-full bg-foreground shadow-2xl" />
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-20 w-20 rounded-full bg-foreground shadow-2xl flex items-center justify-center hover:scale-110 transition-transform">
                <div className="flex gap-1.5">
                  <div className="w-1 h-10 bg-background rounded-full"></div>
                  <div className="w-1 h-10 bg-background rounded-full"></div>
                  <div className="w-1 h-10 bg-background rounded-full"></div>
                </div>
              </div>
            </div>

            {/* Labels */}
            <div className="absolute bottom-6 left-6 z-10">
              <Card className="border-primary/50 bg-primary/95 px-5 py-2.5 backdrop-blur-sm shadow-lg">
                <p className="text-sm font-bold text-primary-foreground">Buildings Visible</p>
              </Card>
            </div>
            <div className="absolute bottom-6 right-6 z-10">
              <Card className="border-border/50 bg-card/95 px-5 py-2.5 backdrop-blur-sm shadow-lg">
                <p className="text-sm font-bold text-foreground">Buildings Hidden</p>
              </Card>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default QatarMap;
